import { generateSlug } from "@/backend/lib/slug";

/**
 * Public author usernames (Phase 07.3): unique, URL-safe handles used at
 * `/author/[username]`. Rules: 3–30 chars, lowercase letters/digits/
 * single hyphens, never a reserved route word. Pure helpers here are
 * unit-tested; `generateUniqueUsername` is the only DB-touching part.
 */

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;

export const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "root",
  "system",
  "staff",
  "official",
  "team",
  "support",
  "help",
  "about",
  "contact",
  "login",
  "logout",
  "register",
  "signup",
  "signin",
  "dashboard",
  "settings",
  "account",
  "profile",
  "api",
  "blog",
  "author",
  "authors",
  "feed",
  "preview",
  "new",
  "edit",
  "assets",
  "static",
  "public",
  "favicon",
  "robots",
  "sitemap",
  "inkspace",
  "me",
  "you",
  "null",
  "undefined",
]);

const USERNAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isReservedUsername(username: string): boolean {
  return RESERVED_USERNAMES.has(username.toLowerCase());
}

export function isValidUsernameFormat(username: string): boolean {
  return (
    username.length >= USERNAME_MIN_LENGTH &&
    username.length <= USERNAME_MAX_LENGTH &&
    USERNAME_PATTERN.test(username)
  );
}

/** Normalize free-form profile input to a comparable lowercase handle. */
export function normalizeUsernameInput(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@+/, "");
}

export type UsernameValidation =
  | { ok: true; username: string }
  | { ok: false; message: string };

export function validateUsername(raw: string): UsernameValidation {
  const username = normalizeUsernameInput(raw);
  if (!isValidUsernameFormat(username)) {
    return {
      ok: false,
      message:
        "Use 3–30 lowercase letters, numbers, and single hyphens (no leading/trailing hyphen).",
    };
  }
  if (isReservedUsername(username)) {
    return { ok: false, message: "That username is reserved. Try another." };
  }
  return { ok: true, username };
}

/**
 * Derive a username base from a display name (preferred) or the email
 * local-part. Falls back to "writer" when nothing usable remains.
 * Truncation mirrors the migration backfill so regenerated handles match.
 */
export function usernameBaseFrom(name: string, email: string): string {
  const fromName = generateSlug(name.trim(), USERNAME_MAX_LENGTH);
  let base = fromName === "untitled" ? "" : fromName;
  if (base.length < USERNAME_MIN_LENGTH) {
    const localPart = email.split("@")[0] ?? "";
    const fromEmail = generateSlug(localPart, USERNAME_MAX_LENGTH);
    base = fromEmail === "untitled" ? "" : fromEmail;
  }
  base = base.replace(/-+$/, "").slice(0, USERNAME_MAX_LENGTH);
  if (base.length < USERNAME_MIN_LENGTH) {
    base = "writer";
  }
  return base;
}

async function usernameTaken(
  candidate: string,
  excludeUserId?: string,
): Promise<boolean> {
  const { prisma } = await import("@/backend/lib/prisma");
  const existing = await prisma.user.findUnique({
    where: { username: candidate },
    select: { id: true },
  });
  return Boolean(existing && existing.id !== excludeUserId);
}

/**
 * Find a free username derived from `base`: bare base first, then
 * `-2`, `-3`, … (bounded), then a numeric suffix. Reserved names are
 * skipped. The caller still handles the insert race (unique constraint
 * P2002 → regenerate), because two concurrent registrations can both
 * observe the same candidate as free.
 */
export async function generateUniqueUsername(
  base: string,
  excludeUserId?: string,
): Promise<string> {
  const cleanBase = base.replace(/-+$/, "").slice(0, USERNAME_MAX_LENGTH);
  for (let n = 1; n <= 50; n += 1) {
    const candidate =
      n === 1
        ? cleanBase
        : `${cleanBase.slice(0, USERNAME_MAX_LENGTH - String(n).length - 1)}-${n}`;
    if (isReservedUsername(candidate)) continue;
    if (!(await usernameTaken(candidate, excludeUserId))) {
      return candidate;
    }
  }
  // Extremely defensive fallback (50 collisions on one base): randomize.
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    const candidate = `${cleanBase.slice(0, USERNAME_MAX_LENGTH - 5)}-${suffix}`;
    if (isReservedUsername(candidate)) continue;
    if (!(await usernameTaken(candidate, excludeUserId))) {
      return candidate;
    }
  }
  throw new Error("Could not generate a unique username.");
}
