import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage() {
  const session = await getSession();
  if (session?.user) redirect("/dashboard");

  return (
    <AuthShell
      title="Start with one file."
      description="Create an account, open a workspace, and invite the person you are already explaining code to."
      footer={
        <span>
          By continuing you agree to keep the room civil and the code your own. No spam, no
          training on private workspaces.
        </span>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
