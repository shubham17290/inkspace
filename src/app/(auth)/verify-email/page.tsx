import type { Metadata } from "next";
import { VerifyEmailForm } from "@/frontend/components/auth/verify-email-form";

export const metadata: Metadata = {
  title: "Verify email",
  robots: { index: false, follow: false },
};

type VerifyEmailPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function VerifyEmailPage({
  searchParams,
}: VerifyEmailPageProps) {
  const params = await searchParams;
  const token =
    typeof params.token === "string" && params.token ? params.token : null;

  return <VerifyEmailForm token={token} />;
}
