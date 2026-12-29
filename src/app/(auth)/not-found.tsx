import Link from "next/link";
import { Button } from "@/frontend/components/ui/button";

/** Unknown auth sub-paths render inside the auth layout instead of the bare root 404. */
export default function AuthNotFound() {
  return (
    <div className="text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-3 font-serif text-[clamp(1.9rem,8vw,2.6rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-ink">
        This page has gone quiet.
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        The page you were looking for doesn&apos;t exist. Head back to the
        stories, or pick up where you left off.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/">Return home</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    </div>
  );
}
