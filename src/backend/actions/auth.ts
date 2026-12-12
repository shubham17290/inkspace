"use server";

import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "@/backend/lib/prisma";
import { authRateLimiter, getClientIp } from "@/backend/lib/rate-limit";
import { registerSchema } from "@/backend/lib/validations/auth";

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
    const attempt = authRateLimiter.hit(
      `register:${parsed.data.email}:${getClientIp(requestHeaders)}`,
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

  try {
    await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        success: false,
        message: "An account with this email already exists.",
        fieldErrors: {
          email: ["An account with this email already exists. Try signing in."],
        },
      };
    }

    console.error("Failed to register user", error);
    return {
      success: false,
      message: "We could not create your account. Please try again.",
    };
  }

  return { success: true };
}
