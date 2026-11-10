import Link from "next/link";
import { Logo } from "@/frontend/components/logo";
import { NotFoundMessage } from "@/frontend/components/not-found-message";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <header className="border-b border-line">
        <div className="shell flex h-[72px] items-center">
          <Link href="/" aria-label="InkSpace home">
            <Logo />
          </Link>
        </div>
      </header>
      <main id="main-content" className="flex-1">
        <NotFoundMessage />
      </main>
      <footer className="border-t border-line">
        <div className="shell flex h-16 items-center justify-between text-[11px] text-muted">
          <span>© {new Date().getFullYear()} InkSpace</span>
          <span className="font-serif italic">Stories worth keeping.</span>
        </div>
      </footer>
    </div>
  );
}
