import { redirect } from "next/navigation";
import { getCurrentUser } from "@/backend/lib/session";

export default async function EditorLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login?callbackUrl=/dashboard/new");
  }

  return <>{children}</>;
}
