import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const session = await getSession();
  if (session?.user) redirect("/dashboard");

  return (
    <AuthShell
      title="Pick up the thread."
      description="Sign in to your workspaces, reopen the file, and see where everyone left off."
      footer={
        <span>
          Trouble signing in? Check the email and password, then try again. Sessions last 14 days.
        </span>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}
