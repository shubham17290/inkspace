"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { Menu, PenLine } from "lucide-react";
import { Logo } from "@/frontend/components/logo";
import { ThemeToggle } from "@/frontend/components/theme-toggle";
import { UserMenu, type SessionUser } from "@/frontend/components/user-menu";
import { Button } from "@/frontend/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/frontend/components/ui/dialog";
import { cn } from "@/backend/lib/utils";

type SiteHeaderProps = {
  user: SessionUser | null;
};

const navItems = [
  { href: "/#latest", label: "Stories" },
  { href: "/#about", label: "About" },
];

export function SiteHeader({ user }: SiteHeaderProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Subtle elevation once the page scrolls under the sticky header.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setScrolled(window.scrollY > 8);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b bg-paper/92 backdrop-blur-md transition-shadow duration-300",
        scrolled
          ? "border-line-strong shadow-[0_8px_30px_-18px_rgba(27,26,23,0.45)]"
          : "border-line",
      )}
    >
      <div className="shell flex h-[72px] items-center justify-between gap-6">
        <Link
          href="/"
          aria-label="InkSpace home"
          className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-4 focus-visible:ring-offset-paper"
        >
          <Logo />
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-8 md:flex"
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="relative text-[13px] font-medium tracking-[0.01em] text-ink-soft transition-colors after:absolute after:-bottom-1.5 after:left-0 after:h-px after:w-full after:origin-left after:scale-x-0 after:bg-accent after:transition-transform after:duration-300 hover:text-accent hover:after:scale-x-100"
            >
              {item.label}
            </Link>
          ))}
          {user ? (
            <Link
              href="/dashboard"
              className={cn(
                "text-[13px] font-medium tracking-[0.01em] transition-colors hover:text-accent",
                pathname.startsWith("/dashboard")
                  ? "text-accent"
                  : "text-ink-soft",
              )}
            >
              Dashboard
            </Link>
          ) : null}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <ThemeToggle />
          {user ? (
            <>
              <Button asChild size="sm" className="h-9 px-4">
                <Link href="/dashboard/new">
                  <PenLine className="size-3.5" />
                  Write
                </Link>
              </Button>
              <UserMenu user={user} />
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild size="sm" className="h-9 px-4">
                <Link href="/register">Start writing</Link>
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          className="inline-flex size-10 items-center justify-center rounded-full border border-line bg-surface/80 text-ink md:hidden"
          aria-label="Open menu"
          onClick={() => setMenuOpen(true)}
        >
          <Menu className="size-5" />
        </button>
      </div>

      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent className="top-[88px] max-h-[calc(100dvh-108px)] max-w-[calc(100%-2rem)] translate-y-0 overflow-y-auto p-5 sm:max-w-[calc(100%-2.5rem)] md:hidden">
          <DialogTitle className="sr-only">Menu</DialogTitle>
          <DialogDescription className="sr-only">
            Browse InkSpace and manage your account.
          </DialogDescription>
          <nav aria-label="Mobile" className="flex flex-col">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeMenu}
                className="border-b border-line py-3.5 font-serif text-xl text-ink transition-colors hover:text-accent"
              >
                {item.label}
              </Link>
            ))}
            {user ? (
              <>
                <Link
                  href="/dashboard"
                  onClick={closeMenu}
                  className="border-b border-line py-3.5 font-serif text-xl text-ink transition-colors hover:text-accent"
                >
                  Dashboard
                </Link>
                <Link
                  href="/dashboard/new"
                  onClick={closeMenu}
                  className="border-b border-line py-3.5 font-serif text-xl text-ink transition-colors hover:text-accent"
                >
                  Write a story
                </Link>
                <Link
                  href="/dashboard/media"
                  onClick={closeMenu}
                  className="border-b border-line py-3.5 font-serif text-xl text-ink transition-colors hover:text-accent"
                >
                  Media library
                </Link>
                <Link
                  href="/dashboard/settings"
                  onClick={closeMenu}
                  className="border-b border-line py-3.5 font-serif text-xl text-ink transition-colors hover:text-accent"
                >
                  Profile settings
                </Link>
                <div className="mt-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">
                      {user.name}
                    </p>
                    <p className="truncate text-xs text-muted">{user.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <ThemeToggle />
                    <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      closeMenu();
                      void signOut({ callbackUrl: "/" });
                    }}
                  >
                    Sign out
                  </Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="mt-5 flex flex-col gap-2.5">
                <Button asChild size="lg">
                  <Link href="/login" onClick={closeMenu}>
                    Sign in
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href="/register" onClick={closeMenu}>
                    Start writing
                  </Link>
                </Button>
              </div>
            )}
          </nav>
        </DialogContent>
      </Dialog>
    </header>
  );
}
