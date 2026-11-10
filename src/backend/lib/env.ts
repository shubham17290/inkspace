/**
 * Production environment validation.
 * Pure function (no process access) so it is unit-testable.
 * Never logs or returns secret values — only variable names and guidance.
 */

const MIN_SECRET_LENGTH = 32;

function parseHttpUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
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
  } else if (authSecret.length < MIN_SECRET_LENGTH) {
    issues.push(`AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters long.`);
  }

  const appUrl = loaded.NEXT_PUBLIC_APP_URL ?? "";
  if (!appUrl.trim()) {
    issues.push("NEXT_PUBLIC_APP_URL is required in production (public https:// URL of the app).");
  } else {
    const url = parseHttpUrl(appUrl);
    if (!url || url.protocol !== "https:") {
      issues.push("NEXT_PUBLIC_APP_URL should be an https:// URL in production.");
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
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
  });
  for (const issue of issues) {
    console.error(`[env] ${issue}`);
  }
  if (issues.length > 0) {
    throw new Error(
      `Missing or invalid required environment variables: ${issues.map((i) => i.split(" is ")[0]).join(", ")}. See docs/production-deployment.md.`,
    );
  }
}
