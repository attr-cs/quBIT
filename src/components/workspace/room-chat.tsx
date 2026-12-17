"use client";

import { ArrowUp, MessageSquare } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { cn, timeAgo } from "@/lib/utils";

export type RoomMessage = {
  id: string;
  actorId: string;
  actorName: string;
  body: string;
  createdAt: string | Date;
};

/**
 * The room's own conversation. It rides the same stateless channel as presence,
 * so a message lands faster than a page reload, and it is stored so a reload
 * does not lose what was said.
 */
export function RoomChat({
  workspaceId,
  currentUserId,
  seed,
  lastEvent,
}: {
  workspaceId: string;
  currentUserId: string;
  seed: RoomMessage[];
  /** Bumped by the shell when a new message is announced on the socket. */
  lastEvent: number;
}) {
  const [messages, setMessages] = useState<RoomMessage[]>(seed);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastEventRef = useRef(lastEvent);

  const reload = useCallback(async () => {
    const response = await fetch(`/api/workspaces/${workspaceId}/messages`, { cache: "no-store" });
    if (!response.ok) return;
    const data = (await response.json()) as { messages: RoomMessage[] };
    // Skip the render when nothing actually changed, which is most events.
    setMessages((current) =>
      current.length === data.messages.length && current.at(-1)?.id === data.messages.at(-1)?.id
        ? current
        : data.messages,
    );
  }, [workspaceId]);

  useEffect(() => {
    if (lastEvent === lastEventRef.current) return;
    lastEventRef.current = lastEvent;
    void reload();
  }, [lastEvent, reload]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length]);

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    const response = await fetch(`/api/workspaces/${workspaceId}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body }),
    });
    setSending(false);
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(data?.error?.message ?? "Message did not send. Try again.");
      return;
    }
    setDraft("");
    void reload();
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scrollRef} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {messages.length === 0 ? (
          <div className="px-1 py-8 text-center">
            <MessageSquare className="mx-auto size-4 text-line-strong" aria-hidden />
            <p className="mt-2 text-[12px] leading-5 text-muted">
              Nothing said yet. Whatever you write here stays with the room.
            </p>
          </div>
        ) : (
          <ol className="space-y-3">
            {messages.map((message, index) => {
              const mine = message.actorId === currentUserId;
              const previous = messages[index - 1];
              const grouped = previous?.actorId === message.actorId;
              return (
                <li key={message.id} className={cn("flex gap-2", grouped && "mt-1")}>
                  <span className={cn("shrink-0", grouped && "opacity-0")}>
                    <Avatar id={message.actorId} name={message.actorName} size="xs" />
                  </span>
                  <div className="min-w-0 flex-1">
                    {grouped ? null : (
                      <p className="flex items-baseline gap-1.5">
                        <span className={cn("truncate text-[12px] font-medium", mine ? "text-acid" : "text-ink")}>
                          {mine ? "You" : message.actorName}
                        </span>
                        <span className="font-mono text-[11px] text-muted">{timeAgo(message.createdAt)}</span>
                      </p>
                    )}
                    <p className="mt-0.5 text-[12.5px] leading-[1.55] text-ink-soft whitespace-pre-wrap break-words">
                      {message.body}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <form onSubmit={send} className="shrink-0 border-t border-line p-2">
        {error ? (
          <p className="mb-2 border border-coral/40 bg-coral/[0.08] px-2 py-1.5 text-[11px] text-coral" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex items-end gap-1.5">
          <textarea
            rows={1}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send(event as unknown as React.FormEvent<HTMLFormElement>);
              }
            }}
            placeholder="Say something to the room"
            aria-label="Message the room"
            maxLength={2000}
            className="min-h-8 max-h-28 flex-1 resize-none border border-line bg-paper-deep px-2.5 py-1.5 text-[12.5px] leading-5 text-ink outline-none placeholder:text-muted focus-visible:border-line-strong"
          />
          <button
            type="submit"
            disabled={sending || draft.trim().length === 0}
            aria-label="Send message"
            className="inline-flex size-8 shrink-0 items-center justify-center border border-acid bg-acid text-[#0c0f0d] transition-colors hover:bg-[#d9ff5f] disabled:border-line disabled:bg-paper-deep disabled:text-muted"
          >
            <ArrowUp className="size-3.5" aria-hidden />
          </button>
        </div>
        <p className="mt-1 font-mono text-[11px] text-muted">Enter sends · Shift+Enter breaks the line</p>
      </form>
    </div>
  );
}
