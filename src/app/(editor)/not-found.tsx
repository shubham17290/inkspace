import Link from "next/link";
import { FileSearch } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";

/**
 * Unknown / not-yours article IDs in the editor land here (the edit page
 * deliberately 404s instead of 403 so draft existence never leaks).
 * Rendered inside the editor layout, so the auth guard still applies.
 */
export default function EditorNotFound() {
  return (
    <section className="mx-auto flex min-h-[60vh] max-w-[760px] flex-col items-center justify-center px-4 py-20 text-center">
      <span className="grid size-12 place-items-center rounded-full border border-line bg-surface text-muted">
        <FileSearch className="size-5" aria-hidden="true" />
      </span>
      <p className="eyebrow mt-6">404</p>
      <h1 className="mt-3 font-serif text-[clamp(2rem,5vw,3.2rem)] font-semibold leading-[1.05] tracking-[-0.04em] text-ink">
        That article isn&apos;t here.
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
        It may have been deleted, or the link may be from another account.
        Your other stories are waiting at your desk.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/dashboard">Writer&apos;s desk</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard/new">Start a new story</Link>
        </Button>
      </div>
    </section>
  );
}
