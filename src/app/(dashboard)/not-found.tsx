import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";

/** Unknown desk sub-routes (media/settings typos, stale bookmarks). */
export default function DashboardNotFound() {
  return (
    <section className="shell flex min-h-[55vh] flex-col items-center justify-center py-20 text-center">
      <span className="grid size-12 place-items-center rounded-full border border-line bg-surface text-muted">
        <Compass className="size-5" aria-hidden="true" />
      </span>
      <p className="eyebrow mt-6">404</p>
      <h1 className="mt-3 max-w-lg font-serif text-[clamp(2.1rem,4vw,3.2rem)] font-semibold leading-[1.04] tracking-[-0.04em] text-ink">
        Nothing on your desk here.
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
        This corner of the writer&apos;s desk doesn&apos;t exist — the address
        may have moved. Your stories are right where you left them.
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
