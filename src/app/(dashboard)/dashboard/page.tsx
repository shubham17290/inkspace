import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CalendarDays,
  FileText,
  Globe2,
  PenLine,
  Plus,
} from "lucide-react";
import { AuthorAvatar } from "@/frontend/components/author-avatar";
import { BlogRow } from "@/frontend/components/dashboard/blog-row";
import { EmptyState } from "@/frontend/components/empty-state";
import { Button } from "@/frontend/components/ui/button";
import { getDashboardData } from "@/backend/lib/dashboard";
import { formatDate } from "@/backend/lib/format";
import { getCurrentUser } from "@/backend/lib/session";
import { cn } from "@/backend/lib/utils";

export const metadata: Metadata = {
  title: "Writer's desk",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type DashboardPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function DashboardPage({
  searchParams,
}: DashboardPageProps) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?callbackUrl=/dashboard");
  }

  const params = await searchParams;
  const activeTab = params.tab === "drafts" ? "drafts" : "published";

  const { profile, published, drafts } = await getDashboardData(user.id);
  if (!profile) {
    redirect("/login");
  }

  const activeBlogs = activeTab === "drafts" ? drafts : published;
  const firstName = user.name.split(/\s+/)[0] ?? user.name;

  return (
    <>
      <section className="border-b border-line">
        <div className="shell py-10 md:py-14">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
            <div>
              <p className="eyebrow">Writer&apos;s desk</p>
              <h1 className="mt-3 break-words font-serif text-[clamp(1.9rem,6vw,3.5rem)] font-semibold leading-[1.04] tracking-[-0.045em] text-ink">
                Welcome back, {firstName}.
              </h1>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted">
                Everything you have started, finished, and still mean to say —
                in one quiet place.
              </p>
            </div>
            <Button asChild size="lg" className="w-full shrink-0 sm:w-fit">
              <Link href="/dashboard/new">
                <Plus className="size-4" aria-hidden="true" />
                New article
              </Link>
            </Button>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:grid-cols-3">
            <div className="rounded-xl border border-line bg-surface px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-2 text-muted">
                <Globe2 className="size-3.5" />
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">
                  Published
                </span>
              </div>
              <p className="mt-2 font-serif text-3xl font-semibold leading-none text-ink">
                {published.length}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-2 text-muted">
                <FileText className="size-3.5" />
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">
                  Drafts
                </span>
              </div>
              <p className="mt-2 font-serif text-3xl font-semibold leading-none text-ink">
                {drafts.length}
              </p>
            </div>
            <div className="col-span-2 rounded-xl border border-line bg-surface px-4 py-3.5 sm:col-span-1 sm:px-5">
              <div className="flex items-center gap-2 text-muted">
                <CalendarDays className="size-3.5" />
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">
                  Writing since
                </span>
              </div>
              <p className="mt-2 font-serif text-xl font-semibold leading-none text-ink">
                {formatDate(profile.createdAt, "MMMM yyyy")}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="shell py-9 md:py-12">
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_292px] lg:gap-14">
          <div>
            <div className="flex items-center gap-6 overflow-x-auto border-b border-line" role="tablist" aria-label="Blog status">
              {(
                [
                  { key: "published", label: "Published", count: published.length },
                  { key: "drafts", label: "Drafts", count: drafts.length },
                ] as const
              ).map((tab) => (
                <Link
                  key={tab.key}
                  href={`/dashboard?tab=${tab.key}`}
                  className={cn(
                    "-mb-px inline-flex items-center gap-2 border-b-2 py-3 text-[13px] font-medium transition-colors",
                    activeTab === tab.key
                      ? "border-ink text-ink"
                      : "border-transparent text-muted hover:border-line-strong hover:text-ink",
                  )}
                  aria-current={activeTab === tab.key ? "page" : undefined}
                >
                  {tab.label}
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                      activeTab === tab.key
                        ? "bg-ink text-paper"
                        : "bg-secondary text-muted",
                    )}
                  >
                    {tab.count}
                  </span>
                </Link>
              ))}
            </div>

            {activeBlogs.length > 0 ? (
              <div className="divide-y divide-line">
                {activeBlogs.map((blog) => (
                  <BlogRow key={blog.id} blog={blog} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={activeTab === "drafts" ? FileText : PenLine}
                title={
                  activeTab === "drafts"
                    ? "No drafts waiting."
                    : "No published stories yet."
                }
                description={
                  activeTab === "drafts"
                    ? "A draft is a thought with somewhere to go. Start one and keep it private for as long as you need."
                    : "Your published work will live here. When a story is ready, share it with the world."
                }
                action={
                  <Button asChild variant={activeTab === "drafts" ? "outline" : "default"}>
                    <Link href="/dashboard/new">
                      <PenLine className="size-4" />
                      {activeTab === "drafts"
                        ? "Start a draft"
                        : "Write your first story"}
                    </Link>
                  </Button>
                }
                className="mt-8"
              />
            )}
          </div>

          <aside className="space-y-4">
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
                  <dd className="font-medium text-ink">
                    {formatDate(profile.createdAt, "MMM d, yyyy")}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Stories written</dt>
                  <dd className="font-medium text-ink">
                    {published.length + drafts.length}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Live now</dt>
                  <dd className="font-medium text-ink">{published.length}</dd>
                </div>
              </dl>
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
                  <PenLine className="size-4" />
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
