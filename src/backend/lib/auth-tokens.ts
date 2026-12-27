import { createHash, randomBytes } from "node:crypto";

/**
 * Pure token cryptography for password reset + email verification.
 *
 * Security model (storage/consumption lives in `auth-token-store.ts`):
 * - The raw token is 32 random bytes (base64url, 43 chars). It exists only
 *   in the emailed link — the database stores just its SHA-256 hash, so a
 *   database leak does not leak usable tokens.
 * - Tokens are single-use and expiring; consumption is atomic there.
 * - Raw tokens are never logged anywhere in this codebase.
 *
 * Kept free of Prisma imports so the cryptography is unit-testable in
 * isolation (no database or generated client required).
 */

/** Password-reset links live for one hour. */
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

/** Email-verification links live for 24 hours (registration-day UX). */
export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

/** Cryptographically secure random token (the value emailed to the user). */
export function generateAuthToken(): string {
  return randomBytes(32).toString("base64url");
}

/** SHA-256 hex digest — the only form in which tokens are stored. */
export function hashAuthToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function isAuthTokenExpired(
  expiresAt: Date,
  now: Date = new Date(),
): boolean {
  return expiresAt.getTime() <= now.getTime();
}
