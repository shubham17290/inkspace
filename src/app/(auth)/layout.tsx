import Link from "next/link";
import { Logo } from "@/frontend/components/logo";
import { ThemeToggle } from "@/frontend/components/theme-toggle";

export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="grid min-h-screen bg-paper lg:grid-cols-[0.92fr_1.08fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink px-12 py-10 text-paper lg:flex xl:px-16">
        <Link
          href="/"
          aria-label="InkSpace home"
          className="relative z-10 inline-flex w-fit rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper/50 focus-visible:ring-offset-4 focus-visible:ring-offset-ink"
        >
          <Logo theme="light" />
        </Link>

        <div className="relative z-10 max-w-lg py-16">
          <div className="mb-8 flex items-center gap-3">
            <span className="h-px w-10 bg-paper/25" />
            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-paper/45">
              Independent publishing
            </span>
          </div>
          <blockquote className="font-serif text-[clamp(2.8rem,4vw,4.5rem)] font-medium leading-[1.02] tracking-[-0.045em]">
            A quiet place for <span className="italic">loud ideas.</span>
          </blockquote>
          <p className="mt-8 max-w-sm text-[15px] leading-relaxed text-paper/55">
            InkSpace is a home for essays, observations, and stories that
            deserve more than a passing scroll.
          </p>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-6 text-[10px] font-medium uppercase tracking-[0.18em] text-paper/35">
          <span>Est. 2026</span>
          <span className="font-serif text-xs italic normal-case tracking-normal text-paper/45">
            Stories worth keeping.
          </span>
        </div>
      </aside>

      <main
        id="main-content"
        className="flex min-h-screen flex-col px-5 py-7 sm:px-10 lg:px-16"
      >
        <div className="lg:hidden">
          <Link href="/" aria-label="InkSpace home">
            <Logo />
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-[400px]">{children}</div>
        </div>

        <div className="flex items-center justify-between border-t border-line pt-5 text-[11px] text-muted">
          <span>© {new Date().getFullYear()} InkSpace</span>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link href="/" className="transition-colors hover:text-ink">
              Back to stories
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
