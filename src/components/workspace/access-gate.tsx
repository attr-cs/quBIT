"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, Clock3, Globe2, Lock, Loader2, Users } from "lucide-react";
import { QubitLogo } from "@/components/brand";
import { Button, buttonStyles } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";

type GateWorkspace = {
  id: string;
  name: string;
  visibility: "public" | "private";
  ownerName: string;
  memberCount: number;
  updatedAt: string | Date;
};

export function AccessGate({
  workspace,
  request,
  signedInName,
}: {
  workspace: GateWorkspace;
  request: { id: string; status: "pending" | "approved" | "rejected" } | null;
  signedInName: string;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(request?.status ?? null);
  // A pending request is the only state that can change while this page is
  // open, and the copy invites you to keep the tab. So keep asking.
  useEffect(() => {
    if (status !== "pending") return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      const response = await fetch(`/api/workspaces/${workspace.id}/join`, {
        cache: "no-store",
      });
      if (cancelled || !response.ok) return;
      const data = (await response.json()) as { status?: string };
      if (cancelled || data.status !== "member") return;
      window.clearInterval(timer);
      router.refresh();
    }, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [status, workspace.id, router]);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestAccess(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const response = await fetch(`/api/workspaces/${workspace.id}/join`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: message.trim() || undefined }),
    });
    const data = (await response.json().catch(() => null)) as
      | { status?: string; error?: { message?: string } }
      | null;
    setPending(false);
    if (!response.ok) {
      setError(data?.error?.message ?? "Could not send the request.");
      return;
    }
    setStatus("pending");
    // Re-render the server component so the gate reflects the new request
    // without a manual reload.
    router.refresh();
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-[1100px] items-center justify-between px-5 sm:px-8">
          <QubitLogo />
          <Link href="/dashboard" className={buttonStyles({ variant: "ghost", size: "sm" })}>
            <ArrowLeft className="size-3.5" aria-hidden />
            All workspaces
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1100px] gap-8 px-5 py-12 sm:px-8 sm:py-20 lg:grid-cols-[1fr_420px] lg:items-start">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">Room access</p>
          <h1 className="mt-3 text-balance text-[48px] font-semibold leading-[0.95] tracking-[-0.06em] sm:text-[64px]">
            {workspace.name}
          </h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
            <span className="inline-flex items-center gap-1.5">
              {workspace.visibility === "private" ? (
                <Lock className="size-3" aria-hidden />
              ) : (
                <Globe2 className="size-3" aria-hidden />
              )}
              {workspace.visibility}
            </span>
            <span className="text-line-strong">/</span>
            <span>owner · {workspace.ownerName}</span>
            <span className="text-line-strong">/</span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-3" aria-hidden />
              {workspace.memberCount} in the room
            </span>
          </div>

          <div className="mt-10 max-w-[520px] border-t border-line pt-6">
            <p className="text-[14px] leading-7 text-ink-soft">
              You are signed in as <span className="font-medium text-ink">{signedInName}</span>, but this
              workspace is not open to you yet. Ask the owner for a seat. They can let you in as an
              editor or a viewer.
            </p>
            <div className="mt-5 border border-line bg-paper-deep/45 p-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">What you can see</p>
              <p className="mt-2 text-[12px] leading-5 text-muted">
                This doorway shows the workspace name, owner, and size. File contents stay behind the
                membership check — not in this page, and not in the API.
              </p>
            </div>
          </div>
        </div>

        <div className="border border-ink bg-[#171d18] shadow-[5px_5px_0_0_#161616]">
          <div className="border-b border-line px-5 py-4">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">Request access</p>
            <p className="mt-1 text-[17px] font-semibold tracking-[-0.03em]">
              {status === "pending" ? "The request is in." : "Ask for a seat."}
            </p>
          </div>
          <div className="p-5">
            {status === "pending" ? (
              <div>
                <div className="flex items-start gap-3 border border-acid/40 bg-acid/[0.08] p-3">
                  <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-acid">
                    <Check className="size-3.5 text-[#0c0f0d]" aria-hidden />
                  </span>
                  <div>
                    <p className="text-[13px] font-medium text-ink">Waiting for the owner.</p>
                    <p className="mt-1 text-[12px] leading-5 text-ink-soft">
                      Keep this tab open or come back later. If they approve, this room will appear in
                      your dashboard.
                    </p>
                  </div>
                </div>
                <p className="mt-4 inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                  <Clock3 className="size-3" aria-hidden />
                  Pending · you can send one request at a time
                </p>
              </div>
            ) : (
              <form onSubmit={requestAccess} className="space-y-3">
                {status === "rejected" ? (
                  <p className="border border-line-strong bg-paper px-3 py-2 text-[12px] leading-5 text-muted">
                    The last request was declined. You can add a short note and try once more.
                  </p>
                ) : null}
                <label htmlFor="request-note" className="block text-[11px] font-medium uppercase tracking-[0.12em] text-ink-soft">
                  Note for the owner <span className="font-normal normal-case tracking-normal text-muted">(optional)</span>
                </label>
                <Textarea
                  id="request-note"
                  rows={4}
                  maxLength={280}
                  placeholder="I'm pairing with Maya on the parser refactor."
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                />
                <p className="text-right font-mono text-[9px] text-muted">{message.length}/280</p>
                {error ? (
                  <p className="border border-coral/40 bg-coral/[0.08] px-3 py-2 text-[12px] leading-5 text-coral" role="alert">
                    {error}
                  </p>
                ) : null}
                <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>
                  {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                  {pending ? "Sending…" : "Request access"}
                </Button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
