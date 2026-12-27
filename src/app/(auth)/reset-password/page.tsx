import type { Metadata } from "next";
import { ResetPasswordForm } from "@/frontend/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Reset password",
  robots: { index: false, follow: false },
};

type ResetPasswordPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ResetPasswordPage({
  searchParams,
}: ResetPasswordPageProps) {
  const params = await searchParams;
  const token =
    typeof params.token === "string" && params.token ? params.token : null;

  return <ResetPasswordForm token={token} />;
}
