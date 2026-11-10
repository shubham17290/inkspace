import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/backend/lib/session";

/**
 * Layout for the article editor route group
 * (e.g. `dashboard/(editor)/` covering `/dashboard/new` and
 * `/dashboard/blog/[id]/edit`).
 *
 * Scope: the auth guard. The parent `dashboard/layout.tsx` already checks
 * the session, so this is defense-in-depth — kept so the editor subtree
 * stays self-contained if it's ever hoisted out of `/dashboard` or if the
 * route group is refactored.
 *
 * ⚠ If you audit this file and confirm the parent guard is sufficient,
 * deleting the whole layout is safe — EXCEPT the callback preservation
 * below. That behavior (returning users to the article they were editing,
 * not to a blank new article) must live somewhere; keeping it here is the
 * single-point-of-failure-free option.
 */

/* Session read → never statically cache. */
export const dynamic = "force-dynamic";
export const revalidate = 0;

/* Inherited by both editor pages; overrides in individual pages still win. */
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true }
};

/* -------------------------------------------------------------------------- */
/*  Callback URL — safe reconstruction + validation                          */
/* -------------------------------------------------------------------------- */

/**
 * Only same-origin paths under `/dashboard` are valid post-login targets.
 * Blocks open-redirect via a forged `x-pathname` header (e.g. if middleware
 * is misconfigured to trust `x-forwarded-*`) and stays within the
 * authenticated area.
 */
function isSafeCallbackPath(path: string): boolean {
  if (!path.startsWith("/dashboard")) return false;
  /* Strip any accidental newline or control char before comparison. */
  return !/[\r\n]/.test(path);
}

/**
 * Reconstruct the URL the user was on so login returns them to the exact
 * editor — same article, same query string — not `/dashboard/new` blindly.
 *
 * Depends on `x-pathname` / `x-search` set by middleware. Without middleware
 * this falls back to `/dashboard/new`, which is the pre-existing behavior —
 * no regression for projects that haven't wired the headers yet.
 *
 * If this helper appears in a third file, lift it to
 * `@/backend/lib/request-path.ts`.
 */
async function resolveCallback(): Promise<string> {
  const h = await headers();
  const pathname = h.get("x-pathname");
  const search = h.get("x-search") ?? "";
  const candidate = pathname ? `${pathname}${search}` : "";
  return isSafeCallbackPath(candidate) ? candidate : "/dashboard/new";
}

/* -------------------------------------------------------------------------- */
/*  Layout                                                                   */
/* -------------------------------------------------------------------------- */

export default async function EditorLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();

  if (!user) {
    const target = await resolveCallback();
    redirect(`/login?callbackUrl=${encodeURIComponent(target)}`);
  }

  return <>{children}</>;
}
