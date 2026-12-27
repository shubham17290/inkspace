import { prisma } from "@/backend/lib/prisma";
import {
  EMAIL_VERIFICATION_TTL_MS,
  PASSWORD_RESET_TTL_MS,
  generateAuthToken,
  hashAuthToken,
} from "@/backend/lib/auth-tokens";

/**
 * Database side of auth tokens (password reset + email verification).
 * See `auth-tokens.ts` for the security model.
 *
 * - Issuing supersedes (marks consumed) every outstanding token for that
 *   user+purpose in the same transaction, so at most one link is live.
 * - Consumption is atomic: one conditional `updateMany` flips
 *   `consumedAt` only while the token is unconsumed and unexpired. Two
 *   concurrent requests race on that update; exactly one sees count=1.
 *   Replay is therefore impossible, not just unlikely.
 */

/**
 * Issue a new password-reset token for `userId`. Returns the RAW token —
 * the caller emails it and must never persist or log it.
 */
export async function issuePasswordResetToken(userId: string): Promise<string> {
  const rawToken = generateAuthToken();
  const now = new Date();
  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({
      where: { userId, consumedAt: null },
      data: { consumedAt: now },
    }),
    prisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash: hashAuthToken(rawToken),
        expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
      },
    }),
  ]);
  return rawToken;
}

/**
 * Atomically consume a password-reset token. Returns the owning user id
 * on success, or null when the token is unknown, expired, or already used.
 */
export async function consumePasswordResetToken(
  rawToken: string,
): Promise<string | null> {
  const tokenHash = hashAuthToken(rawToken);
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const consumed = await tx.passwordResetToken.updateMany({
      where: { tokenHash, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) {
      return null;
    }
    const row = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { userId: true },
    });
    return row?.userId ?? null;
  });
}

/** Same contract as {@link issuePasswordResetToken}, for email verification. */
export async function issueEmailVerificationToken(
  userId: string,
): Promise<string> {
  const rawToken = generateAuthToken();
  const now = new Date();
  await prisma.$transaction([
    prisma.emailVerificationToken.updateMany({
      where: { userId, consumedAt: null },
      data: { consumedAt: now },
    }),
    prisma.emailVerificationToken.create({
      data: {
        userId,
        tokenHash: hashAuthToken(rawToken),
        expiresAt: new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS),
      },
    }),
  ]);
  return rawToken;
}

/** Same atomic-consume contract as {@link consumePasswordResetToken}. */
export async function consumeEmailVerificationToken(
  rawToken: string,
): Promise<string | null> {
  const tokenHash = hashAuthToken(rawToken);
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const consumed = await tx.emailVerificationToken.updateMany({
      where: { tokenHash, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) {
      return null;
    }
    const row = await tx.emailVerificationToken.findUnique({
      where: { tokenHash },
      select: { userId: true },
    });
    return row?.userId ?? null;
  });
}

/**
 * Atomically: consume the reset token + set the new password hash + stamp
 * `tokensValidAfter` (kills every JWT issued up to now) + supersede any
 * other outstanding reset tokens for the user. All-or-nothing — an
 * invalid/expired/used token changes nothing. Returns the user id.
 * The caller bcrypt-hashes the new password BEFORE calling (no DB
 * connection is held open during hashing).
 */
export async function resetPasswordWithToken(
  rawToken: string,
  newPasswordHash: string,
): Promise<string | null> {
  const tokenHash = hashAuthToken(rawToken);
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const consumed = await tx.passwordResetToken.updateMany({
      where: { tokenHash, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) {
      return null;
    }
    const row = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { userId: true },
    });
    if (!row) {
      return null;
    }
    // Truncated to whole seconds to align with JWT `issuedAt` (seconds):
    // sessions issued before the change stay invalid even within the same
    // second; a login in the very same second as the reset may need one
    // retry a second later — the safe direction to err on.
    const tokensValidAfter = new Date(Math.floor(now.getTime() / 1000) * 1000);
    await tx.user.update({
      where: { id: row.userId },
      data: { passwordHash: newPasswordHash, tokensValidAfter },
    });
    await tx.passwordResetToken.updateMany({
      where: { userId: row.userId, consumedAt: null },
      data: { consumedAt: now },
    });
    return row.userId;
  });
}

/**
 * Atomically consume a verification token + stamp `emailVerifiedAt`
 * (+ supersede sibling tokens). Idempotent: when the token's owner is
 * already verified, succeeds again so double-clicks/remounts never show
 * a spurious failure. Returns the user id, or null for bad tokens.
 */
export async function markEmailVerifiedWithToken(
  rawToken: string,
): Promise<string | null> {
  const tokenHash = hashAuthToken(rawToken);
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const consumed = await tx.emailVerificationToken.updateMany({
      where: { tokenHash, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    const row = await tx.emailVerificationToken.findUnique({
      where: { tokenHash },
      select: { userId: true },
    });
    if (!row) {
      return null;
    }
    if (consumed.count !== 1) {
      const user = await tx.user.findUnique({
        where: { id: row.userId },
        select: { emailVerifiedAt: true },
      });
      return user?.emailVerifiedAt ? row.userId : null;
    }
    await tx.user.update({
      where: { id: row.userId },
      data: { emailVerifiedAt: now },
    });
    await tx.emailVerificationToken.updateMany({
      where: { userId: row.userId, consumedAt: null },
      data: { consumedAt: now },
    });
    return row.userId;
  });
}
