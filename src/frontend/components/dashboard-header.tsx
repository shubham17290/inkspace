import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Logo } from "@/frontend/components/logo";
import { UserMenu, type SessionUser } from "@/frontend/components/user-menu";

type DashboardHeaderProps = {
  user: SessionUser;
};

export function DashboardHeader({ user }: DashboardHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/92 backdrop-blur-md">
      <div className="shell flex h-[68px] items-center justify-between gap-5">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href="/"
            aria-label="InkSpace home"
            className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-4 focus-visible:ring-offset-paper"
          >
            <Logo />
          </Link>
          <span className="hidden h-4 w-px bg-line sm:block" />
          <span className="hidden text-[11px] font-semibold uppercase tracking-[0.16em] text-muted sm:block">
            Writer&apos;s desk
          </span>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <Link
            href="/"
            aria-label="View site"
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] font-medium text-muted transition-colors hover:bg-secondary hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:px-3"
          >
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">View site</span>
            <span className="sr-only sm:hidden">View site</span>
          </Link>
          <UserMenu user={user} />
        </div>
      </div>
    </header>
  );
}
