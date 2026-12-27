import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ForgotPasswordForm } from "@/frontend/components/auth/forgot-password-form";
import { getCurrentUser } from "@/backend/lib/session";

export const metadata: Metadata = {
  title: "Forgot password",
  robots: { index: false, follow: false },
};

export default async function ForgotPasswordPage() {
  // Already signed in? Recovery is pointless — go straight to the desk.
  const user = await getCurrentUser();
  if (user) {
    redirect("/dashboard");
  }

  return <ForgotPasswordForm />;
}
