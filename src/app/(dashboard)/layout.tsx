import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DashboardHeader } from "@/frontend/components/dashboard-header";
import { getCurrentUser } from "@/backend/lib/session";

/* -------------------------------------------------------------------------- */
/*  Metadata — title template shared by every dashboard route                */
/* -------------------------------------------------------------------------- */

export const metadata: Metadata = {
  title: {
    default: "Writer's desk",
    template: "%s · Writer's desk"
  },
  robots: { index: false, follow: false, nocache: true }
};

/* Auth lives here, so nothing in this subtree can be statically cached. */
export const dynamic = "force-dynamic";

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Best-effort reconstruction of the URL the user was on. Preserves
 * `?tab=drafts` and similar, so they land back where they started after
 * logging in.
 *
 * `x-pathname` / `x-search` are populated by middleware — see notes below.
 * Without middleware, this degrades to `/dashboard`, which is still correct
 * for the common case.
 */
async function getReturnPath(): Promise<string> {
  const h = await headers();
  const pathname = h.get("x-pathname") ?? "/dashboard";
  const search = h.get("x-search") ?? "";
  if (!pathname.startsWith("/dashboard")) return "/dashboard";
  return `${pathname}${search}` || "/dashboard";
}

/* -------------------------------------------------------------------------- */
/*  Layout                                                                    */
/* -------------------------------------------------------------------------- */

export default async function DashboardLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();

  if (!user) {
    const target = await getReturnPath();
    redirect(`/login?callbackUrl=${encodeURIComponent(target)}`);
  }

  return (
    /* `min-h-dvh` — not `min-h-screen` — respects mobile browser chrome
       (Safari and Chrome URL bars) and avoids a dead scroll strip below the
       footer on iOS. */
    <div className="flex min-h-dvh flex-col bg-paper">
      {/* Skip link: first focusable element, hidden until focused.
          Lets keyboard users jump past `DashboardHeader` on every route. */}
      <a
        href="#main-content"
        className="sr-only rounded-md focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-paper focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-paper"
      >
        Skip to main content
      </a>

      <DashboardHeader user={user} />

      <main
        id="main-content"
        /* tabIndex="-1" lets the skip link move focus here. */
        tabIndex={-1}
        /* scroll-mt so a sticky header doesn't hide the target on anchor jumps. */
        className="flex-1 scroll-mt-20 focus:outline-none"
      >
        {children}
      </main>
    </div>
  );
}
