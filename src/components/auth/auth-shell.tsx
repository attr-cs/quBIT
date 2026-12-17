import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { QubitLogo } from "@/components/brand";
import { Grain } from "@/components/landing/textures";

export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen bg-paper text-ink lg:grid-cols-[0.9fr_1.1fr]">
      <aside className="relative hidden overflow-hidden border-r border-line px-10 py-8 lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0 opacity-70" aria-hidden>
          <Grain className="absolute inset-0" />
        </div>
        <div className="relative flex items-center justify-between">
          <QubitLogo />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="size-3" aria-hidden />
            Back
          </Link>
        </div>

        <div className="relative my-auto max-w-[440px] py-14">
          <p className="font-display text-[clamp(2.4rem,3.4vw,3.4rem)] font-semibold leading-[0.95] tracking-[-0.045em]">
            Two people,
            <br />
            one file,
            <br />
            <span className="text-acid">no handoff.</span>
          </p>
          <p className="mt-6 max-w-[38ch] text-[14px] leading-[1.65] text-ink-soft">
            Sign in and you are back in the room. Everyone&apos;s cursors pick up where you left
            them.
          </p>
        </div>

        <p className="relative border-t border-line pt-5 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
          qubit / 2026
        </p>
      </aside>

      <main className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-4 lg:hidden">
          <QubitLogo />
          <Link href="/" className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
            Back home
          </Link>
        </div>
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center px-5 py-12 sm:px-8">
          <h1 className="font-display text-[38px] font-semibold leading-[1] tracking-[-0.05em]">
            {title}
          </h1>
          <p className="mt-3 text-[14px] leading-[1.6] text-muted">{description}</p>
          <div className="mt-8">{children}</div>
          <div className="mt-7 text-[13px] leading-[1.6] text-muted">{footer}</div>
        </div>
        <div className="border-t border-line px-5 py-4 text-center font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
          Private by default · Free while in beta
        </div>
      </main>
    </div>
  );
}
