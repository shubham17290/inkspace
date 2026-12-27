"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, Loader2, MailCheck } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";
import { Input } from "@/frontend/components/ui/input";
import { Label } from "@/frontend/components/ui/label";
import { requestPasswordReset } from "@/backend/actions/auth-recovery";
import { forgotPasswordSchema } from "@/backend/lib/validations/auth";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setFormError(null);
    setFieldError(undefined);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError(parsed.error.flatten().fieldErrors.email?.[0]);
      return;
    }

    setPending(true);
    try {
      // The response is intentionally identical for every address —
      // it never reveals whether an account exists.
      await requestPasswordReset({ email: parsed.data.email });
      setSent(true);
    } catch {
      setFormError("Something went wrong. Please try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div>
        <div className="mb-8">
          <p className="eyebrow">Account recovery</p>
          <h1 className="mt-3 break-words font-serif text-[clamp(1.9rem,8vw,2.6rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-ink">
            Check your inbox.
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            If an account exists for that email, a password reset link is on
            its way. It expires in 1 hour and can be used once.
          </p>
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-line bg-secondary/40 px-5 py-4">
          <MailCheck className="mt-0.5 size-5 shrink-0 text-accent" />
          <p className="text-sm leading-relaxed text-muted">
            Didn&apos;t get it? Check your spam folder, or wait a minute and
            try again — requesting a new link invalidates the previous one.
          </p>
        </div>

        <Button asChild size="lg" className="mt-6 w-full">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <p className="eyebrow">Account recovery</p>
        <h1 className="mt-3 break-words font-serif text-[clamp(1.9rem,8vw,2.6rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-ink">
          Forgot your password?
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          Enter the email on your account and we&apos;ll send you a secure
          link to choose a new password.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div>
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (fieldError) setFieldError(undefined);
            }}
            className="mt-2"
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? "email-error" : undefined}
            disabled={pending}
          />
          {fieldError ? (
            <p id="email-error" className="field-error">
              {fieldError}
            </p>
          ) : null}
        </div>

        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-destructive/20 bg-destructive/[0.045] px-3.5 py-3 text-[13px] leading-snug text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{formError}</span>
          </div>
        ) : null}

        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Sending link…
            </>
          ) : (
            "Send reset link"
          )}
        </Button>
      </form>

      <p className="mt-7 text-center text-sm text-muted">
        Remembered it?{" "}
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
