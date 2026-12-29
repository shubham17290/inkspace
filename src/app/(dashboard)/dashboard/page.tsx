import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  CalendarDays,
  FileText,
  Globe2,
  Images,
  PenLine,
  Plus,
  Settings,
} from "lucide-react";
import { AuthorAvatar } from "@/frontend/components/author-avatar";
import { BlogRow } from "@/frontend/components/dashboard/blog-row";
import { EmptyState } from "@/frontend/components/empty-state";
import { EmailVerificationBanner } from "@/frontend/components/email-verification-banner";
import { Button } from "@/frontend/components/ui/button";
import { getDashboardData } from "@/backend/lib/dashboard";
import { isEmailVerificationRequired } from "@/backend/lib/env";
import { parsePageParam } from "@/backend/lib/pagination";
import { formatDate, pluralize } from "@/backend/lib/format";
import { signOut } from "@/backend/auth";
import { getCurrentUser } from "@/backend/lib/session";
import { resolveDashboardPath } from "@/backend/lib/request-path";
import { cn } from "@/backend/lib/utils";

export const metadata: Metadata = {
  title: "Writer's desk",
  description:
    "Your drafts, published stories, and writer profile — all in one quiet place.",
  robots: { index: false, follow: false, nocache: true }
};

export const dynamic = "force-dynamic";

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

type Tab = "published" | "drafts";

const isTab = (value: unknown): value is Tab =>
  value === "published" || value === "drafts";

type DashboardPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/* -------------------------------------------------------------------------- */
/*  Presentational subcomponents                                              */
/* -------------------------------------------------------------------------- */

function StatCard({
  icon: Icon,
  label,
  value,
  valueClassName,
  className
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  valueClassName?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-line bg-surface px-4 py-3.5 sm:px-5",
        className
      )}
    >
      <div className="flex items-center gap-2 text-muted">
        <Icon className="size-3.5" aria-hidden="true" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">
          {label}
        </span>
      </div>
      <p
        className={cn(
          "mt-2 font-serif text-3xl font-semibold leading-none text-ink tabular-nums",
          valueClassName
        )}
      >
        {value}
      </p>
    </div>
  );
}

/**
 * A URL-driven tab, so this is navigation (`<a>` with `aria-current="page"`),
 * NOT a WAI-ARIA tablist. Using `role="tablist"` here would be invalid because
 * its children would be `role="link"`, not `role="tab"`.
 */
function TabLink({
  tab,
  active,
  count
}: {
  tab: Tab;
  active: boolean;
  count: number;
}) {
  const label = tab === "drafts" ? "Drafts" : "Published";
  return (
    <Link
      href={`/dashboard?tab=${tab}`}
      aria-current={active ? "page" : undefined}
      className={cn(
        "-mb-px inline-flex items-center gap-2 border-b-2 py-3 text-[13px] font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        "focus-visible:ring-offset-2 focus-visible:ring-offset-paper",
        active
          ? "border-ink text-ink"
          : "border-transparent text-muted hover:border-line-strong hover:text-ink"
      )}
    >
      {label}
      <span
        className={cn(
          "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
          active ? "bg-ink text-paper" : "bg-secondary text-muted-foreground"
        )}
      >
        {count}
      </span>
    </Link>
  );
}

function emptyCopy(tab: Tab, totalCount: number, draftCount: number) {
  if (tab === "drafts") {
    return totalCount > 0
      ? "No drafts in progress. Start one whenever an idea arrives — it stays private until you publish."
      : "A draft is a thought with somewhere to go. Start one and keep it private for as long as you need.";
  }
  return draftCount > 0
    ? `You have ${pluralize(draftCount, "draft", "drafts")} in progress. Open one when it feels ready, and share it with the world.`
    : "Your published work will live here. When a story is ready, share it with the world.";
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                      */
/* -------------------------------------------------------------------------- */

export default async function DashboardPage({
  searchParams
}: DashboardPageProps) {
  const user = await getCurrentUser();
  if (!user) {
    const h = await headers();
    const target = resolveDashboardPath(
      h.get("x-pathname"),
      h.get("x-search"),
      "/dashboard",
    );
    redirect(`/login?callbackUrl=${encodeURIComponent(target)}`);
  }

  const params = await searchParams;
  const activeTab: Tab = isTab(params.tab) ? params.tab : "published";
  const requestedPage = parsePageParam(params.page);

  const { profile, blogs, publishedCount, draftsCount, page, totalPages } =
    await getDashboardData(user.id, { tab: activeTab, page: requestedPage });
  if (!profile) {
    // User vanished from the DB mid-session. Clear the stale JWT cookie
    // before redirecting — plain redirect("/login") looped forever
    // because /login used to bounce any JWT holder back to /dashboard.
    await signOut({ redirectTo: "/login" });
    redirect("/login");
  }

  const activeBlogs = blogs;
  /* Trim + drop empty segments so a whitespace-only name doesn't yield "". */
  const firstName =
    user.name.trim().split(/\s+/).filter(Boolean)[0] ?? "writer";
  const totalCount = publishedCount + draftsCount;

  return (
    <>
      {/* --------------------------- Hero --------------------------- */}
      <section
        aria-labelledby="welcome-heading"
        className="border-b border-line"
      >
        <div className="shell py-10 md:py-14">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
            <div>
              <p className="eyebrow">Writer&apos;s desk</p>
              <h1
                id="welcome-heading"
                className="mt-3 break-words font-serif text-[clamp(1.9rem,6vw,3.5rem)] font-semibold leading-[1.04] tracking-[-0.045em] text-ink"
              >
                Welcome back, {firstName}.
              </h1>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted">
                Everything you have started, finished, and still mean to say —
                in one quiet place.
              </p>
            </div>
            <Button asChild size="lg" className="w-full sm:w-fit">
              <Link href="/dashboard/new">
                <Plus className="size-4" aria-hidden="true" />
                New article
              </Link>
            </Button>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:grid-cols-3">
            <StatCard
              icon={Globe2}
              label="Published"
              value={publishedCount}
            />
            <StatCard icon={FileText} label="Drafts" value={draftsCount} />
            <StatCard
              icon={CalendarDays}
              label="Writing since"
              value={formatDate(profile.createdAt, "MMMM yyyy")}
              valueClassName="text-xl"
              className="col-span-2 sm:col-span-1"
            />
          </div>
        </div>
      </section>

      {isEmailVerificationRequired() && !profile.emailVerifiedAt ? (
        <section aria-label="Email verification" className="shell pt-8">
          <EmailVerificationBanner />
        </section>
      ) : null}

      {/* --------------------------- Content ------------------------ */}
      <div className="shell py-9 md:py-12">
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_292px] lg:gap-14">
          <div className="min-w-0">
            <nav
              aria-label="Filter articles by status"
              className="flex items-center gap-6 overflow-x-auto border-b border-line"
            >
              <TabLink
                tab="published"
                active={activeTab === "published"}
                count={publishedCount}
              />
              <TabLink
                tab="drafts"
                active={activeTab === "drafts"}
                count={draftsCount}
              />
            </nav>

            {activeBlogs.length > 0 ? (
              <ul
                aria-label={
                  activeTab === "drafts" ? "Drafts" : "Published articles"
                }
                className="divide-y divide-line"
              >
                {activeBlogs.map((blog) => (
                  <li key={blog.id}>
                    <BlogRow blog={blog} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={activeTab === "drafts" ? FileText : PenLine}
                title={
                  activeTab === "drafts"
                    ? "No drafts waiting."
                    : "No published stories yet."
                }
                description={emptyCopy(activeTab, totalCount, draftsCount)}
                action={
                  activeTab === "published" && draftsCount > 0 ? (
                    /* If drafts exist, guide the user to them — that's the
                       immediate next step, not "write yet another article". */
                    <Button asChild>
                      <Link href="/dashboard?tab=drafts">
                        <FileText className="size-4" aria-hidden="true" />
                        View your {pluralize(draftsCount, "draft", "drafts")}
                      </Link>
                    </Button>
                  ) : (
                    <Button asChild>
                      <Link href="/dashboard/new">
                        <PenLine className="size-4" aria-hidden="true" />
                        {activeTab === "drafts"
                          ? "Start a draft"
                          : "Write your first story"}
                      </Link>
                    </Button>
                  )
                }
                className="mt-8"
              />
            )}

            {totalPages > 1 ? (
              <nav
                aria-label="Pagination"
                className="mt-8 flex items-center justify-between gap-3"
              >
                {page > 1 ? (
                  <Button asChild variant="outline">
                    <Link href={`/dashboard?tab=${activeTab}&page=${page - 1}`}>
                      Previous
                    </Link>
                  </Button>
                ) : (
                  <span
                    aria-disabled="true"
                    className="inline-flex h-10 items-center rounded-md border border-line px-4 text-sm text-muted opacity-50"
                  >
                    Previous
                  </span>
                )}
                <span className="text-sm text-muted" role="status">
                  Page {page} of {totalPages}
                </span>
                {page < totalPages ? (
                  <Button asChild variant="outline">
                    <Link href={`/dashboard?tab=${activeTab}&page=${page + 1}`}>
                      Next
                    </Link>
                  </Button>
                ) : (
                  <span
                    aria-disabled="true"
                    className="inline-flex h-10 items-center rounded-md border border-line px-4 text-sm text-muted opacity-50"
                  >
                    Next
                  </span>
                )}
              </nav>
            ) : null}
          </div>

          <aside aria-label="Profile and shortcuts" className="space-y-4">
            <div className="surface-card p-5">
              <p className="eyebrow">Your profile</p>
              <div className="mt-4 flex items-center gap-3">
                <AuthorAvatar name={profile.name} size="lg" />
                <div className="min-w-0">
                  <p className="truncate font-serif text-lg font-semibold tracking-[-0.02em] text-ink">
                    {profile.name}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-muted">
                    {profile.email}
                  </p>
                </div>
              </div>
              <dl className="mt-5 space-y-2.5 border-t border-line pt-4 text-[12px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Member since</dt>
                  <dd className="font-medium text-ink tabular-nums">
                    {formatDate(profile.createdAt, "MMM d, yyyy")}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Stories written</dt>
                  <dd className="font-medium text-ink tabular-nums">
                    {totalCount}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Live now</dt>
                  <dd className="font-medium text-ink tabular-nums">
                    {publishedCount}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="surface-card p-5">
              <p className="eyebrow">Studio</p>
              <div className="mt-4 space-y-2">
                <Button asChild variant="outline" className="w-full justify-start">
                  <Link href="/dashboard/media">
                    <Images className="size-4" aria-hidden="true" />
                    Media library
                  </Link>
                </Button>
                <Button asChild variant="outline" className="w-full justify-start">
                  <Link href="/dashboard/settings">
                    <Settings className="size-4" aria-hidden="true" />
                    Profile settings
                  </Link>
                </Button>
                {profile.username ? (
                  <Button asChild variant="ghost" className="w-full justify-start">
                    <Link href={`/author/${profile.username}`}>
                      <Globe2 className="size-4" aria-hidden="true" />
                      View public profile
                    </Link>
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="rounded-xl border border-dashed border-line-strong bg-surface/50 p-5">
              <p className="font-serif text-lg font-semibold tracking-[-0.02em] text-ink">
                A fresh page is waiting.
              </p>
              <p className="mt-2 text-[12px] leading-relaxed text-muted">
                You do not have to finish today. Begin with a title and let the
                rest arrive when it is ready.
              </p>
              <Button asChild variant="outline" className="mt-4 w-full">
                <Link href="/dashboard/new">
                  <PenLine className="size-4" aria-hidden="true" />
                  Start a story
                </Link>
              </Button>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
