/**
 * Production environment validation.
 * Pure function (no process access) so it is unit-testable.
 * Never logs or returns secret values — only variable names and guidance.
 */

import { logError } from "@/backend/lib/log";

const MIN_SECRET_LENGTH = 32;

/**
 * Exact placeholder values shipped in `.env.example` / docs. The example
 * secret is 33 characters, so a length-only check would happily accept
 * the publicly known value in production — sessions would then be signed
 * with a secret from the repository. Reject known placeholders outright,
 * plus generic "replace-me" / "change-me" style values.
 */
const PLACEHOLDER_SECRETS = new Set([
  "replace-with-a-long-random-secret",
  "replace-with-a-random-secret",
  "replace-me",
  "change-me",
  "change-me-for-local-dev-only",
  "your-secret-here",
  "your-auth-secret",
  "example-secret",
  "secret",
]);

function isPlaceholderSecret(value: string): boolean {
  const normalized = value.trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (PLACEHOLDER_SECRETS.has(normalized)) {
    return true;
  }
  if (
    normalized.startsWith("replace-") ||
    normalized.startsWith("change-me") ||
    normalized.startsWith("your-") ||
    normalized.includes("change-me") ||
    normalized.includes("placeholder")
  ) {
    return true;
  }
  // All-same-character fillers such as "xxxx…" or "1111…".
  const compact = normalized.replace(/-/g, "");
  return compact.length > 0 && [...compact].every((c) => c === compact[0]);
}

function parseHttpUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/**
 * Email verification gate for publishing / preview links.
 * Required by default. Set REQUIRE_EMAIL_VERIFICATION=false only as a
 * temporary measure while no sending domain is verified (e.g. Resend's
 * onboarding@resend.dev sender, which can only mail the account owner) —
 * otherwise new users can never verify and publishing stays locked.
 * Remove the variable once a domain is verified to restore the gate.
 */
export function isEmailVerificationRequired(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (env.REQUIRE_EMAIL_VERIFICATION ?? "").trim().toLowerCase() !== "false";
}

export function getProductionEnvIssues(
  processEnv: NodeJS.ProcessEnv,
  loaded: Record<string, string | undefined>,
): string[] {
  if (processEnv.NODE_ENV !== "production") return [];

  const issues: string[] = [];

  const databaseUrl = loaded.DATABASE_URL ?? "";
  if (!databaseUrl.trim()) {
    issues.push("DATABASE_URL is required in production (PostgreSQL connection string).");
  } else {
    const url = parseHttpUrl(databaseUrl);
    if (!url || (url.protocol !== "postgresql:" && url.protocol !== "postgres:")) {
      issues.push("DATABASE_URL must be a valid postgresql:// connection string.");
    }
  }

  const authSecret = loaded.AUTH_SECRET ?? "";
  if (!authSecret.trim()) {
    issues.push(
      "AUTH_SECRET is required in production. Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\"",
    );
  } else if (isPlaceholderSecret(authSecret)) {
    issues.push(
      "AUTH_SECRET looks like a placeholder/example value (e.g. from .env.example). Generate a real random secret with: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\"",
    );
  } else if (authSecret.length < MIN_SECRET_LENGTH) {
    issues.push(`AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters long.`);
  }

  // Either env-var name works — code prefers NEXT_PUBLIC_SITE_URL and
  // falls back to NEXT_PUBLIC_APP_URL (see getSiteUrl in constants.ts),
  // so the validator must check them in that same order. (It previously
  // checked APP_URL first, which let an insecure http:// SITE_URL sail
  // through validation whenever a valid APP_URL was also present.)
  const appUrl = (
    loaded.NEXT_PUBLIC_SITE_URL || loaded.NEXT_PUBLIC_APP_URL || ""
  ).trim();
  if (!appUrl) {
    issues.push("NEXT_PUBLIC_APP_URL (or NEXT_PUBLIC_SITE_URL) is required in production (public https:// URL of the app).");
  } else {
    const url = parseHttpUrl(appUrl);
    if (!url || url.protocol !== "https:") {
      issues.push("NEXT_PUBLIC_APP_URL/NEXT_PUBLIC_SITE_URL should be an https:// URL in production.");
    }
  }

  const cloudinary = [
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET",
  ];
  const provided = cloudinary.filter((k) => (loaded[k] ?? "").trim());
  if (provided.length > 0 && provided.length < cloudinary.length) {
    const missing = cloudinary.filter((k) => !(loaded[k] ?? "").trim());
    issues.push(`Cloudinary is partially configured. Missing: ${missing.join(", ")} (set all three or remove all three).`);
  }

  // Phase 06: Resend (account-recovery email) and Upstash (shared rate
  // limiting) are required in production. Both are security features —
  // boot fails fast instead of silently degrading to no-email/no-limits.
  if (!(loaded.RESEND_API_KEY ?? "").trim()) {
    issues.push("RESEND_API_KEY is required in production (password reset / email verification delivery).");
  }

  const emailFrom = (loaded.EMAIL_FROM ?? "").trim();
  if (!emailFrom) {
    issues.push('EMAIL_FROM is required in production (sender for account emails, e.g. "InkSpace <no-reply@yourdomain.com>").');
  } else if (!emailFrom.includes("@")) {
    issues.push('EMAIL_FROM should be an email address (optionally "Name <address@example.com>").');
  }

  const upstashUrl = (loaded.UPSTASH_REDIS_REST_URL ?? "").trim();
  if (!upstashUrl) {
    issues.push("UPSTASH_REDIS_REST_URL is required in production (shared rate limiting across serverless instances).");
  } else {
    const url = parseHttpUrl(upstashUrl);
    if (!url || url.protocol !== "https:") {
      issues.push("UPSTASH_REDIS_REST_URL should be an https:// URL (from the Upstash console).");
    }
  }

  if (!(loaded.UPSTASH_REDIS_REST_TOKEN ?? "").trim()) {
    issues.push("UPSTASH_REDIS_REST_TOKEN is required in production (shared rate limiting).");
  }

  const requireEmailVerification = (loaded.REQUIRE_EMAIL_VERIFICATION ?? "")
    .trim()
    .toLowerCase();
  if (
    requireEmailVerification &&
    requireEmailVerification !== "true" &&
    requireEmailVerification !== "false"
  ) {
    issues.push(
      "REQUIRE_EMAIL_VERIFICATION must be \"true\" or \"false\" when set (omit it to require verification).",
    );
  }

  if ((processEnv.AUTH_TRUST_HOST ?? "").toLowerCase() === "true") {
    issues.push(
      "AUTH_TRUST_HOST=true trusts X-Forwarded-Host headers. Keep it false in production behind a proxy that sets Host correctly (only set true if the host cannot be determined otherwise).",
    );
  }

  return issues;
}

export function assertProductionEnv(): void {
  const issues = getProductionEnvIssues(process.env, {
    DATABASE_URL: process.env.DATABASE_URL,
    AUTH_SECRET: process.env.AUTH_SECRET,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    REQUIRE_EMAIL_VERIFICATION: process.env.REQUIRE_EMAIL_VERIFICATION,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
  });
  for (const issue of issues) {
    logError("env", issue);
  }
  if (issues.length > 0) {
    throw new Error(
      `Missing or invalid required environment variables: ${issues.map((i) => i.split(" is ")[0]).join(", ")}. See docs/production-deployment.md.`,
    );
  }
}
