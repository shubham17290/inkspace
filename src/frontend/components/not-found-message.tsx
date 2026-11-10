import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";

export function NotFoundMessage() {
  return (
    <div className="shell flex min-h-[62vh] flex-col items-center justify-center py-20 text-center">
      <span className="grid size-12 place-items-center rounded-full border border-line bg-surface text-muted">
        <Compass className="size-5" />
      </span>
      <p className="eyebrow mt-6">404</p>
      <h1 className="mt-3 max-w-xl font-serif text-[clamp(2.5rem,5vw,4rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-ink">
        This page has gone quiet.
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
        The story may still be a draft, may have moved, or may never have
        existed. Either way, the shelf is just over here.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/">Return home</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/#latest">
            <ArrowLeft className="size-4" />
            Browse stories
          </Link>
        </Button>
      </div>
    </div>
  );
}
