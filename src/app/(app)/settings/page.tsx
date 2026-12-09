import { redirect } from "next/navigation";
import { currentUser } from "@/lib/server/auth";
import { SettingsView } from "@/components/app/settings-view";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <SettingsView user={user} />;
}
