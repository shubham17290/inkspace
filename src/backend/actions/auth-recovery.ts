"use server";

import { headers } from "next/headers";
import bcrypt from "bcryptjs";
import { prisma } from "@/backend/lib/prisma";
import { logError } from "@/backend/lib/log";
import { getCurrentUser } from "@/backend/lib/session";
import {
  issueEmailVerificationToken,
  issuePasswordResetToken,
  markEmailVerifiedWithToken,
  resetPasswordWithToken,
} from "@/backend/lib/auth-token-store";
import {
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "@/backend/lib/email";
import {
  createLazyRateLimiter,
  getClientIp,
  hashRateLimitKeyPart,
} from "@/backend/lib/rate-limit";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "@/backend/lib/validations/auth";

type RecoveryField = "email" | "token" | "password" | "confirmPassword";

export type RecoveryActionResult =
  | { success: true; message: string }
  | {
      success: false;
      message: string;
      fieldErrors?: Partial<Record<RecoveryField, string>>;
    };

/* -------------------------------------------------------------------------- */
/*  Rate limiters (shared via Upstash in production — see lib/rate-limit.ts)  */
/* -------------------------------------------------------------------------- */

const resetRequestEmailLimiter = createLazyRateLimiter("pwreset-req-email", {
  max: 5,
  windowMs: 15 * 60_000,
});
const resetRequestIpLimiter = createLazyRateLimiter("pwreset-req-ip", {
  max: 20,
  windowMs: 15 * 60_000,
});
const resetVerifyLimiter = createLazyRateLimiter("pwreset-verify", {
  max: 10,
  windowMs: 15 * 60_000,
});
const verifyTokenLimiter = createLazyRateLimiter("verify-token", {
  max: 10,
  windowMs: 15 * 60_000,
});
const verifyResendLimiter = createLazyRateLimiter("verify-resend", {
  max: 1,
  windowMs: 5 * 60_000,
});

function firstFieldErrors(
  error: {
    flatten(): {
      fieldErrors: Partial<Record<RecoveryField, string[] | undefined>>;
    };
  },
  fields: readonly RecoveryField[],
): Partial<Record<RecoveryField, string>> {
  const flat = error.flatten().fieldErrors;
  const fieldErrors: Partial<Record<RecoveryField, string>> = {};
  for (const field of fields) {
    if (flat[field]?.length) fieldErrors[field] = flat[field][0];
  }
  return fieldErrors;
}

const INVALID_LINK_MESSAGE =
  "This link is invalid or has expired. Please request a new one.";

/* -------------------------------------------------------------------------- */
/*  Password reset request — enumeration-safe: the response is identical      */
/*  whether or not the email belongs to an account (and when rate-limited).   */
/* -------------------------------------------------------------------------- */

export async function requestPasswordReset(
  input: unknown,
): Promise<RecoveryActionResult> {
  const generic: RecoveryActionResult = {
    success: true,
    message:
      "If an account exists for that email, a password reset link is on its way.",
  };

  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return generic;
  }
  const { email } = parsed.data;

  const ip = getClientIp(await headers());
  const emailKey = `${hashRateLimitKeyPart(email)}:${ip}`;
  const [emailPeek, ipPeek] = await Promise.all([
    resetRequestEmailLimiter.peek(emailKey),
    resetRequestIpLimiter.peek(ip),
  ]);
  if (!emailPeek.allowed || !ipPeek.allowed) {
    return generic;
  }
  await resetRequestEmailLimiter.hit(emailKey);
  await resetRequestIpLimiter.hit(ip);

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true },
    });
    if (user) {
      const rawToken = await issuePasswordResetToken(user.id);
      const sent = await sendPasswordResetEmail(user, rawToken);
      if (!sent.ok) {
        // Never log the address or token — user id + provider error only.
        logError("auth-recovery", "password reset email failed", {
          userId: user.id,
          error: sent.error,
        });
      }
    }
  } catch (error) {
    logError("auth-recovery", "password reset request failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
  }

  return generic;
}

/* -------------------------------------------------------------------------- */
/*  Password reset completion — consume + rehash + session stamp in one       */
/*  transaction (see resetPasswordWithToken in auth-token-store.ts).          */
/* -------------------------------------------------------------------------- */

export async function resetPassword(
  input: unknown,
): Promise<RecoveryActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Please check the highlighted fields.",
      fieldErrors: firstFieldErrors(parsed.error, [
        "token",
        "password",
        "confirmPassword",
      ]),
    };
  }

  const ip = getClientIp(await headers());
  if (!(await resetVerifyLimiter.peek(ip)).allowed) {
    return { success: false, message: INVALID_LINK_MESSAGE };
  }

  // Hash before the transaction so no DB connection is held during bcrypt.
  const newPasswordHash = await bcrypt.hash(parsed.data.password, 12);

  let userId: string | null = null;
  try {
    userId = await resetPasswordWithToken(
      parsed.data.token,
      newPasswordHash,
    );
  } catch (error) {
    logError("auth-recovery", "password reset failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
  }

  if (!userId) {
    await resetVerifyLimiter.hit(ip);
    return { success: false, message: INVALID_LINK_MESSAGE };
  }

  return {
    success: true,
    message: "Your password has been updated. Sign in with your new password.",
  };
}

/* -------------------------------------------------------------------------- */
/*  Email verification (token from the emailed link)                          */
/* -------------------------------------------------------------------------- */

export async function verifyEmail(
  input: unknown,
): Promise<RecoveryActionResult> {
  const parsed = verifyEmailSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: INVALID_LINK_MESSAGE,
      fieldErrors: firstFieldErrors(parsed.error, ["token"]),
    };
  }

  const ip = getClientIp(await headers());
  if (!(await verifyTokenLimiter.peek(ip)).allowed) {
    return { success: false, message: INVALID_LINK_MESSAGE };
  }

  let userId: string | null = null;
  try {
    userId = await markEmailVerifiedWithToken(parsed.data.token);
  } catch (error) {
    logError("auth-recovery", "email verification failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
  }

  if (!userId) {
    await verifyTokenLimiter.hit(ip);
    return { success: false, message: INVALID_LINK_MESSAGE };
  }

  return {
    success: true,
    message: "Your email has been verified. You can now publish stories.",
  };
}

/* -------------------------------------------------------------------------- */
/*  Resend verification email (signed-in users; 1 per 5 minutes per account)  */
/* -------------------------------------------------------------------------- */

export async function resendVerificationEmail(): Promise<RecoveryActionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      success: false,
      message: "You need to sign in to resend a verification email.",
    };
  }

  if (user.emailVerifiedAt) {
    return { success: true, message: "Your email is already verified." };
  }

  const key = user.id;
  const peek = await verifyResendLimiter.peek(key);
  if (!peek.allowed) {
    const minutes = Math.max(1, Math.ceil(peek.retryAfterMs / 60_000));
    return {
      success: false,
      message: `Please wait ${minutes} more minute${minutes === 1 ? "" : "s"} before requesting another verification email.`,
    };
  }
  await verifyResendLimiter.hit(key);

  try {
    const rawToken = await issueEmailVerificationToken(user.id);
    const sent = await sendVerificationEmail(
      { email: user.email, name: user.name },
      rawToken,
    );
    if (!sent.ok) {
      // Let them retry immediately instead of burning the cooldown.
      await verifyResendLimiter.reset(key);
      logError("auth-recovery", "verification resend failed", {
        userId: user.id,
        error: sent.error,
      });
      return {
        success: false,
        message:
          "We couldn't send the verification email. Please try again shortly.",
      };
    }
  } catch (error) {
    await verifyResendLimiter.reset(key);
    logError("auth-recovery", "verification resend failed", {
      userId: user.id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return {
      success: false,
      message:
        "We couldn't send the verification email. Please try again shortly.",
    };
  }

  return { success: true, message: "Verification email sent — check your inbox." };
}
