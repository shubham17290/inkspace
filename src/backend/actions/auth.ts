"use server";

import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "@/backend/lib/prisma";
import { logError } from "@/backend/lib/log";
import {
  authRateLimiter,
  createLazyRateLimiter,
  getClientIp,
  hashRateLimitKeyPart,
} from "@/backend/lib/rate-limit";
import { registerSchema } from "@/backend/lib/validations/auth";
import { issueEmailVerificationToken } from "@/backend/lib/auth-token-store";
import {
  generateUniqueUsername,
  usernameBaseFrom,
} from "@/backend/lib/username";
import { sendVerificationEmail } from "@/backend/lib/email";

// Same shared bucket the resend action uses (getSharedRateLimiter caches
// by name): registration kickstarts the 5-minute resend cooldown.
const verifyResendLimiter = createLazyRateLimiter("verify-resend", {
  max: 1,
  windowMs: 5 * 60_000,
});

type AuthField = "name" | "email" | "password";

export type AuthActionResult =
  | { success: true }
  | {
      success: false;
      message: string;
      fieldErrors?: Partial<Record<AuthField, string[]>>;
    };

export async function registerUser(input: unknown): Promise<AuthActionResult> {
  const parsed = registerSchema.safeParse(input);

  // Server-side abuse protection for account creation (checked after pure
  // request validation so invalid payloads stay cheap to reject).
  if (parsed.success) {
    // Rate limit per email *and* client IP: one address cannot spray many
    // accounts, and many addresses cannot hammer one account.
    const requestHeaders = await headers();
    const attempt = await authRateLimiter.hit(
      `register:${hashRateLimitKeyPart(parsed.data.email)}:${getClientIp(requestHeaders)}`,
    );
    if (!attempt.allowed) {
      return {
        success: false,
        message: "Too many recent attempts. Please try again later.",
      };
    }
  }

  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;
    const fieldErrors: Partial<Record<AuthField, string[]>> = {};

    for (const field of ["name", "email", "password"] as const) {
      if (flattened[field]?.length) {
        fieldErrors[field] = flattened[field];
      }
    }

    return {
      success: false,
      message: "Please check the highlighted fields.",
      fieldErrors,
    };
  }

  const { name, email, password } = parsed.data;

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    return {
      success: false,
      message: "An account with this email already exists.",
      fieldErrors: {
        email: ["An account with this email already exists. Try signing in."],
      },
    };
  }

  const passwordHash = await bcrypt.hash(password, 12);

  // Phase 07.3: every account gets a unique public username at signup.
  // Generation probes for a free handle; the bounded retry loop covers
  // the race where two registrations pick the same candidate (P2002 on
  // either unique column — the email re-check disambiguates).
  const usernameBase = usernameBaseFrom(name, email);
  let createdUser: { id: string; email: string; name: string } | null = null;
  for (let attempt = 0; attempt < 3 && !createdUser; attempt += 1) {
    const username = await generateUniqueUsername(usernameBase);
    try {
      createdUser = await prisma.user.create({
        data: {
          name,
          email,
          username,
          passwordHash,
        },
        select: { id: true, email: true, name: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const emailOwner = await prisma.user.findUnique({
          where: { email },
          select: { id: true },
        });
        if (emailOwner) {
          return {
            success: false,
            message: "An account with this email already exists.",
            fieldErrors: {
              email: [
                "An account with this email already exists. Try signing in.",
              ],
            },
          };
        }
        continue; // username collision race — regenerate and retry
      }

      logError("auth", "Failed to register user", error);
      return {
        success: false,
        message: "We could not create your account. Please try again.",
      };
    }
  }
  if (!createdUser) {
    logError("auth", "Failed to register user: username generation exhausted");
    return {
      success: false,
      message: "We could not create your account. Please try again.",
    };
  }

  // Phase 06: issue + email a verification token. A delivery failure
  // never fails registration — the account exists (unverified) and the
  // dashboard banner can resend. On success, start the resend cooldown.
  if (createdUser) {
    try {
      const rawToken = await issueEmailVerificationToken(createdUser.id);
      const sent = await sendVerificationEmail(createdUser, rawToken);
      if (!sent.ok) {
        logError("auth", "verification email failed", {
          userId: createdUser.id,
          error: sent.error,
        });
      } else {
        await verifyResendLimiter.hit(createdUser.id);
      }
    } catch (error) {
      logError("auth", "verification email failed", {
        userId: createdUser.id,
        error: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  return { success: true };
}
