import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/backend/auth";
import { RegisterForm } from "@/frontend/components/auth/register-form";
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
  const session = await auth();
  if (session?.user?.id) {
    redirect("/dashboard");
  }

  const params = await searchParams;
  const callbackUrl = getSafeCallbackUrl(params.callbackUrl);

  return <RegisterForm callbackUrl={callbackUrl} />;
}
