import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/backend/lib/session";
import { resolveDashboardPath } from "@/backend/lib/request-path";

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
 * Reconstruct the URL the user was on so login returns them to the exact
 * editor — same article, same query string — not `/dashboard/new` blindly.
 *
 * `x-pathname` / `x-search` are set by `middleware.ts`. Validation lives in
 * `backend/lib/request-path.ts` so every route applies the same rules.
 */
async function resolveCallback(): Promise<string> {
  const h = await headers();
  return resolveDashboardPath(
    h.get("x-pathname"),
    h.get("x-search"),
    "/dashboard/new",
  );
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
