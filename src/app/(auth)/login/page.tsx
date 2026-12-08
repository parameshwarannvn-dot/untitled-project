import { redirect } from "next/navigation";
import { currentUser } from "@/lib/server/auth";
import { AuthForm } from "@/components/app/auth-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await currentUser();
  if (user) redirect("/dashboard");
  return <AuthForm mode="login" />;
}
