import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/frontend/components/auth/login-form";
import { getCurrentUser } from "@/backend/lib/session";
import { getSafeCallbackUrl } from "@/backend/lib/auth-redirect";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const callbackUrl = getSafeCallbackUrl(params.callbackUrl);

  // DB-verified (not raw JWT): a stale session for a deleted user must
  // show the login form, not bounce to /dashboard forever. Signed-in users
  // keep their requested target (already sanitized) instead of always
  // landing on /dashboard.
  const user = await getCurrentUser();
  if (user) {
    redirect(callbackUrl);
  }

  return <LoginForm callbackUrl={callbackUrl} />;
}
