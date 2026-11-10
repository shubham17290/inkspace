import { getCurrentUser } from "@/backend/lib/session";
import { SiteFooter } from "@/frontend/components/site-footer";
import { SiteHeader } from "@/frontend/components/site-header";

export default async function SiteLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader user={user} />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
