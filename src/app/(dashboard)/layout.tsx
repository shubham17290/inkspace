import { redirect } from "next/navigation";
import { DashboardHeader } from "@/frontend/components/dashboard-header";
import { getCurrentUser } from "@/backend/lib/session";

export default async function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login?callbackUrl=/dashboard");
  }

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <DashboardHeader user={user} />
      <main id="main-content" className="flex-1">
        {children}
      </main>
    </div>
  );
}
