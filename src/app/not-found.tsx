import Link from "next/link";
import { Logo } from "@/frontend/components/logo";
import { NotFoundMessage } from "@/frontend/components/not-found-message";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <header className="border-b border-line">
        <div className="shell flex h-[72px] items-center">
          <Link
            href="/"
            aria-label="InkSpace home"
            /* Explicit focus ring: the global `:focus-visible` outline wraps
               the SVG's own bounding box, which sits slightly outside the
               link's padding box on some browsers — this keeps the ring
               visually tight to the logo. */
            className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
          >
            <Logo />
          </Link>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        <NotFoundMessage />
      </main>

      <footer className="border-t border-line">
        {/* Stacks vertically under `sm`; the original `h-16` fixed height
            clipped when the tagline wrapped on narrow viewports. */}
        <div className="shell flex flex-col gap-1.5 py-4 text-[11px] text-muted sm:h-16 sm:flex-row sm:items-center sm:justify-between sm:gap-0 sm:py-0">
          <span>© {new Date().getFullYear()} InkSpace</span>
          <span className="font-serif italic">Stories worth keeping.</span>
        </div>
      </footer>
    </div>
  );
}
