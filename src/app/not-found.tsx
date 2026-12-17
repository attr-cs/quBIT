import Link from "next/link";
import { QubitLogo } from "@/components/brand";
import { buttonStyles } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-[1100px] items-center px-5 sm:px-8">
          <QubitLogo />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col justify-center px-5 py-16 sm:px-8">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">404 / Room not found</p>
        <h1 className="mt-3 max-w-[620px] text-[54px] font-semibold leading-[0.94] tracking-[-0.06em] sm:text-[76px]">
          This page took a wrong turn.
        </h1>
        <p className="mt-5 max-w-[430px] text-[14px] leading-6 text-muted">
          The workspace may have been deleted, or the link is incomplete. Your own rooms are
          still waiting.
        </p>
        <div className="mt-7">
          <Link href="/dashboard" className={buttonStyles({ variant: "primary", size: "md" })}>
            Back to workspaces
          </Link>
        </div>
      </main>
    </div>
  );
}
