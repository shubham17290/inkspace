import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProfileSettingsForm } from "@/frontend/components/profile/profile-settings-form";
import { getCurrentUser } from "@/backend/lib/session";
import { resolveDashboardPath } from "@/backend/lib/request-path";
import { prisma } from "@/backend/lib/prisma";

export const metadata: Metadata = {
  title: "Profile settings",
  description: "Your public InkSpace author profile: username, bio, and image.",
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = "force-dynamic";

export default async function ProfileSettingsPage() {
  const user = await getCurrentUser();
  if (!user) {
    const h = await headers();
    const back = resolveDashboardPath(
      h.get("x-pathname"),
      h.get("x-search"),
      "/dashboard/settings",
    );
    redirect(`/login?callbackUrl=${encodeURIComponent(back)}`);
  }

  const profile = await prisma.user.findUnique({
    where: { id: user.id },
    select: { username: true, bio: true, image: true },
  });

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 md:px-6 md:pt-10">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 rounded-sm text-[12px] font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-4 focus-visible:ring-offset-paper"
      >
        <ArrowLeft className="size-3.5" />
        Writer&apos;s desk
      </Link>

      <header className="mt-6">
        <p className="eyebrow">Studio</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold tracking-[-0.03em] text-ink">
          Profile settings
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
          This is how readers see you. Your email address and account details
          stay private — only your name, username, bio, and image appear on
          your public profile.
        </p>
      </header>

      <ProfileSettingsForm
        initial={{
          username: profile?.username ?? "",
          bio: profile?.bio ?? "",
          image: profile?.image ?? "",
        }}
      />
    </div>
  );
}
