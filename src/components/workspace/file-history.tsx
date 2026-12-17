"use client";

import { Clock, RotateCcw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";import { useToast } from "@/components/providers";
import { cn, timeAgo } from "@/lib/utils";

type Revision = {
  id: string;
  createdAt: string;
  actorName: string;
  bytes: number;
  lines: number;
};

/**
 * Every save is already stored as a revision, so this reads that history back
 * and lets a bad edit be undone instead of surviving forever.
 */
export function FileHistory({
  fileId,
  fileUpdatedAt,
  canEdit,
  onRestored,
}: {
  fileId: string;
  fileUpdatedAt: string;
  canEdit: boolean;
  onRestored: (content: string) => void;
}) {
  const { toast } = useToast();
  const [revisions, setRevisions] = useState<Revision[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState<{ id: string; content: string } | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);

  // Fetch first, then commit. Nothing sets state synchronously in the effect
  // body, so a mount does not cascade an extra render.
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const response = await fetch(`/api/files/${fileId}/history`, { cache: "no-store" });
      if (cancelled) return;
      if (!response.ok) {
        setFailed(true);
        return;
      }
      const data = (await response.json()) as { revisions: Revision[] };
      if (cancelled) return;
      setRevisions(data.revisions);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [fileId, fileUpdatedAt]);

  const showPreview = async (revisionId: string) => {
    if (preview?.id === revisionId) {
      setPreview(null);
      return;
    }
    const response = await fetch(`/api/files/${fileId}/history?revisionId=${revisionId}`, {
      cache: "no-store",
    });
    if (!response.ok) return;
    const data = (await response.json()) as { revision: { content: string } };
    setPreview({ id: revisionId, content: data.revision.content });
  };

  const restore = async (revisionId: string) => {
    setRestoring(revisionId);
    const response = await fetch(`/api/files/${fileId}/history`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ revisionId }),
    });
    setRestoring(null);
    if (!response.ok) {
      toast({ title: "Could not restore that version", tone: "danger" });
      return;
    }
    const data = (await response.json()) as { content: string };
    onRestored(data.content);
    setPreview(null);
    toast({ title: "Version restored", description: "Everyone in the room sees the older text now." });
    setRevisions((current) => current);
  };

  if (failed) {
    return <p className="px-3 py-4 text-[12px] text-muted">History is unavailable right now.</p>;
  }

  if (revisions === null) {
    return (
      <div className="space-y-2 px-3 py-4">
        {[0, 1, 2].map((row) => (
          <div key={row} className="h-9 animate-pulse rounded-[1px] bg-paper-deep/70" />
        ))}
      </div>
    );
  }

  if (revisions.length === 0) {
    return (
      <div className="px-4 py-8 text-center">
        <Clock className="mx-auto size-4 text-line-strong" aria-hidden />
        <p className="mt-2 text-[12px] leading-5 text-muted">
          No saved versions yet. History appears the first time someone presses save.
        </p>
      </div>
    );
  }

  return (
    <ol className="divide-y divide-line/70">
      {revisions.map((revision, index) => {
        const isOpen = preview?.id === revision.id;
        return (
          <li key={revision.id} className="px-3 py-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <button
                type="button"
                onClick={() => void showPreview(revision.id)}
                className="min-w-0 flex-1 text-left"
                aria-expanded={isOpen}
              >
                <p className="truncate text-[12px] text-ink-soft">
                  {index === 0 ? (
                    <span className="text-ink">current text</span>
                  ) : (
                    <>
                      <span className="text-ink">{revision.actorName.split(" ")[0]}</span> saved a
                      version
                    </>
                  )}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-muted">
                  {timeAgo(revision.createdAt)} · {revision.lines} lines · {formatBytes(revision.bytes)}
                </p>
              </button>
              {index === 0 ? (
                <span className="font-mono text-[11px] text-acid">latest</span>
              ) : canEdit ? (
                <button
                  type="button"
                  onClick={() => void restore(revision.id)}
                  disabled={restoring !== null}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-muted transition-colors hover:text-ink",
                    restoring === revision.id && "text-acid",
                  )}
                >
                  <RotateCcw className="size-3" aria-hidden />
                  restore
                </button>
              ) : null}
            </div>
            {isOpen ? (
              <pre className="mt-2 max-h-52 overflow-auto border border-line bg-night p-2 font-mono text-[11px] leading-[1.6] text-ink-soft whitespace-pre-wrap">
                {preview?.content.slice(0, 4000) || "(empty file)"}
              </pre>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function HistoryFooter({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
      <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted">saved versions</span>
      <Button size="sm" variant="ghost" className="h-6 px-1" onClick={onClose} aria-label="Close history">
        <X className="size-3" aria-hidden />
      </Button>
    </div>
  );
}
