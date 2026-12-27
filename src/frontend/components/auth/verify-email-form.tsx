"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, CircleCheck, Loader2 } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";
import { verifyEmail } from "@/backend/actions/auth-recovery";

type VerifyEmailFormProps = {
  /** Raw token from the emailed link; null when absent from the URL. */
  token: string | null;
};

type VerifyState = "verifying" | "success" | "failure";

export function VerifyEmailForm({ token }: VerifyEmailFormProps) {
  const [state, setState] = useState<VerifyState>(
    token ? "verifying" : "failure",
  );
  const startedRef = useRef(false);

  useEffect(() => {
    if (!token || startedRef.current) return;
    startedRef.current = true;
    verifyEmail({ token })
      .then((result) => setState(result.success ? "success" : "failure"))
      .catch(() => setState("failure"));
  }, [token]);

  if (state === "verifying") {
    return (
      <div>
        <div className="mb-8">
          <p className="eyebrow">Email verification</p>
          <h1 className="mt-3 break-words font-serif text-[clamp(1.9rem,8vw,2.6rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-ink">
            Verifying your email…
          </h1>
          <p className="mt-3 flex items-center gap-2 text-[15px] leading-relaxed text-muted">
            <Loader2 className="size-4 animate-spin" />
            One moment while we confirm this link.
          </p>
        </div>
      </div>
    );
  }

  if (state === "success") {
    return (
      <div>
        <div className="mb-8">
          <p className="eyebrow">Email verification</p>
          <h1 className="mt-3 break-words font-serif text-[clamp(1.9rem,8vw,2.6rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-ink">
            You&apos;re verified.
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            Your email is confirmed — publishing is unlocked. Welcome to
            InkSpace.
          </p>
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-line bg-secondary/40 px-5 py-4">
          <CircleCheck className="mt-0.5 size-5 shrink-0 text-accent" />
          <p className="text-sm leading-relaxed text-muted">
            If you&apos;re signed in, head straight to your desk. Otherwise,
            sign in with the password you just chose.
          </p>
        </div>

        <Button asChild size="lg" className="mt-6 w-full">
          <Link href="/dashboard">Go to your dashboard</Link>
        </Button>
        <p className="mt-4 text-center text-sm text-muted">
          Not signed in?{" "}
          <Link
            href="/login"
            className="font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
          >
            Sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <p className="eyebrow">Email verification</p>
        <h1 className="mt-3 break-words font-serif text-[clamp(1.9rem,8vw,2.6rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-ink">
          This link won&apos;t work.
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          It may have expired (links last 24 hours) or already been used.
          Sign in and resend a fresh verification email from your dashboard.
        </p>
      </div>

      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-lg border border-destructive/20 bg-destructive/[0.045] px-3.5 py-3 text-[13px] leading-snug text-destructive"
      >
        <AlertCircle className="mt-0.5 size-4 shrink-0" />
        <span>
          If you signed up less than a day ago, check your inbox for the
          newest link — requesting a resend invalidates older ones.
        </span>
      </div>

      <Button asChild size="lg" className="mt-6 w-full">
        <Link href="/login">Sign in to resend</Link>
      </Button>
    </div>
  );
}
