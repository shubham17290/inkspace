"use client";

import { useState } from "react";
import { Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/frontend/components/ui/button";
import { resendVerificationEmail } from "@/backend/actions/auth-recovery";

/**
 * Dashboard banner shown until the account's email is verified.
 * Unverified writers can draft freely; publishing is gated server-side
 * until verification. Resend is rate-limited (1 per 5 minutes) by the
 * server action — this button just surfaces its messages.
 */
export function EmailVerificationBanner() {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleResend() {
    if (pending || sent) return;
    setPending(true);
    try {
      const result = await resendVerificationEmail();
      if (result.success) {
        setSent(true);
        toast.success(result.message);
      } else {
        toast.error(result.message);
      }
    } catch {
      toast.error("We couldn't send the verification email. Please try again shortly.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <Mail className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
        <div>
          <p className="text-sm font-medium text-amber-900">
            Verify your email to publish stories
          </p>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-amber-800">
            We sent a verification link when you registered (valid for 24
            hours). Drafts work anytime — publishing unlocks once your
            email is confirmed.
          </p>
        </div>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleResend}
        disabled={pending || sent}
        className="shrink-0 border-amber-300 bg-white/70 hover:bg-white"
      >
        {pending ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Sending…
          </>
        ) : sent ? (
          "Email sent"
        ) : (
          "Resend verification email"
        )}
      </Button>
    </div>
  );
}
