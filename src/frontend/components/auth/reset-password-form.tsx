"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, CircleCheck, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";
import { Input } from "@/frontend/components/ui/input";
import { Label } from "@/frontend/components/ui/label";
import { resetPassword } from "@/backend/actions/auth-recovery";
import { resetPasswordSchema } from "@/backend/lib/validations/auth";

type ResetPasswordFormProps = {
  /** Raw token from the emailed link; null when absent from the URL. */
  token: string | null;
};

type FieldErrors = Partial<
  Record<"password" | "confirmPassword", string>
>;

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !token) return;

    setFormError(null);
    setFieldErrors({});

    const parsed = resetPasswordSchema.safeParse({
      token,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      const errors = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        password: errors.password?.[0],
        confirmPassword: errors.confirmPassword?.[0],
      });
      if (errors.token?.length) {
        setFormError("This reset link is invalid or has expired.");
      }
      return;
    }

    setPending(true);
    try {
      const result = await resetPassword(parsed.data);
      if (!result.success) {
        setFormError(result.message);
        setFieldErrors({
          password: result.fieldErrors?.password,
          confirmPassword: result.fieldErrors?.confirmPassword,
        });
        setPending(false);
        return;
      }
      setDone(true);
    } catch {
      setFormError("Something went wrong. Please try again in a moment.");
      setPending(false);
    }
  }

  if (!token) {
    return (
      <div>
        <div className="mb-8">
          <p className="eyebrow">Account recovery</p>
          <h1 className="mt-3 break-words font-serif text-[clamp(1.9rem,8vw,2.6rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-ink">
            This link won&apos;t work.
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            The reset link is missing its token — it may have lost part of
            the URL when copied. Request a fresh link instead.
          </p>
        </div>
        <Button asChild size="lg" className="w-full">
          <Link href="/forgot-password">Request a new reset link</Link>
        </Button>
      </div>
    );
  }

  if (done) {
    return (
      <div>
        <div className="mb-8">
          <p className="eyebrow">Account recovery</p>
          <h1 className="mt-3 break-words font-serif text-[clamp(1.9rem,8vw,2.6rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-ink">
            Password updated.
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            Your new password is active and every other signed-in session
            has been signed out. Sign in with your new password to continue.
          </p>
        </div>
        <div className="flex items-start gap-3 rounded-xl border border-line bg-secondary/40 px-5 py-4">
          <CircleCheck className="mt-0.5 size-5 shrink-0 text-accent" />
          <p className="text-sm leading-relaxed text-muted">
            Tip: update the saved password in your browser or password
            manager so you don&apos;t get locked out later.
          </p>
        </div>
        <Button asChild size="lg" className="mt-6 w-full">
          <Link href="/login">Sign in with new password</Link>
        </Button>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <p className="eyebrow">Account recovery</p>
        <h1 className="mt-3 break-words font-serif text-[clamp(1.9rem,8vw,2.6rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-ink">
          Choose a new password.
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          At least 8 characters. Signing out everywhere else happens
          automatically once you save.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div>
          <Label htmlFor="password">New password</Label>
          <div className="relative mt-2">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((current) => ({
                    ...current,
                    password: undefined,
                  }));
                }
              }}
              className="pr-11"
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={
                fieldErrors.password ? "password-error" : undefined
              }
              disabled={pending}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-1.5 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:bg-secondary hover:text-ink"
              aria-label={showPassword ? "Hide password" : "Show password"}
              tabIndex={-1}
            >
              {showPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
          {fieldErrors.password ? (
            <p id="password-error" className="field-error">
              {fieldErrors.password}
            </p>
          ) : null}
        </div>

        <div>
          <Label htmlFor="confirmPassword">Confirm new password</Label>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            placeholder="Repeat the new password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              if (fieldErrors.confirmPassword) {
                setFieldErrors((current) => ({
                  ...current,
                  confirmPassword: undefined,
                }));
              }
            }}
            className="mt-2"
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
            aria-describedby={
              fieldErrors.confirmPassword ? "confirm-error" : undefined
            }
            disabled={pending}
          />
          {fieldErrors.confirmPassword ? (
            <p id="confirm-error" className="field-error">
              {fieldErrors.confirmPassword}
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
              Updating password…
            </>
          ) : (
            "Update password"
          )}
        </Button>
      </form>

      <p className="mt-7 text-center text-sm text-muted">
        Link expired?{" "}
        <Link
          href="/forgot-password"
          className="font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
        >
          Request a new one
        </Link>
      </p>
    </div>
  );
}
