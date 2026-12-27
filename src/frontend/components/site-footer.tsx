import Link from "next/link";
import { Logo } from "@/frontend/components/logo";

const footerLinks = [
  { href: "/#latest", label: "Stories" },
  { href: "/#about", label: "About" },
  { href: "/dashboard/new", label: "Start writing" },
  { href: "/feed.xml", label: "RSS feed" },
];

export function SiteFooter() {
  return (
    <footer className="bg-ink text-paper">
      <div className="shell">
        <div className="grid gap-10 py-14 md:grid-cols-[1.6fr_1fr] md:py-16">
          <div className="max-w-md">
            <Link
              href="/"
              aria-label="InkSpace home"
              className="inline-block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper/50 focus-visible:ring-offset-4 focus-visible:ring-offset-ink"
            >
              <Logo theme="light" />
            </Link>
            <p className="mt-5 text-sm leading-relaxed text-paper/60">
              An independent editorial space for considered writing on design,
              technology, culture, and the craft of making things.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 md:justify-items-end">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-paper/40">
                Explore
              </p>
              <ul className="mt-4 space-y-2.5">
                {footerLinks.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-sm text-paper/70 transition-colors hover:text-paper"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-paper/40">
                The idea
              </p>
              <p className="mt-4 max-w-44 text-sm leading-relaxed text-paper/60">
                Fewer stories, told with more care. Writing worth keeping.
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-white/10 py-5 text-xs text-paper/40 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} InkSpace. All rights reserved.</p>
          <p className="font-serif italic text-paper/50">Made for slow reading.</p>
        </div>
      </div>
    </footer>
  );
}
