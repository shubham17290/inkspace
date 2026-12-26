import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/frontend/components/auth/register-form";
import { getCurrentUser } from "@/backend/lib/session";
import { getSafeCallbackUrl } from "@/backend/lib/auth-redirect";

export const metadata: Metadata = {
  title: "Create your account",
  robots: { index: false, follow: false },
};

type RegisterPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function RegisterPage({
  searchParams,
}: RegisterPageProps) {
  // DB-verified (not raw JWT) — see login/page.tsx.
  const user = await getCurrentUser();
  if (user) {
    redirect("/dashboard");
  }

  const params = await searchParams;
  const callbackUrl = getSafeCallbackUrl(params.callbackUrl);

  return <RegisterForm callbackUrl={callbackUrl} />;
}
