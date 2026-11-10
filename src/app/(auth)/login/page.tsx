import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/backend/auth";
import { LoginForm } from "@/frontend/components/auth/login-form";
import { getSafeCallbackUrl } from "@/backend/lib/auth-redirect";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const session = await auth();
  if (session?.user?.id) {
    redirect("/dashboard");
  }

  const params = await searchParams;
  const callbackUrl = getSafeCallbackUrl(params.callbackUrl);

  return <LoginForm callbackUrl={callbackUrl} />;
}
