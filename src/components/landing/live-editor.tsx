"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

type Doc = { path: string; lines: string[] };

const DOCS: Doc[] = [
  {
    path: "src/app/page.tsx",
    lines: [
      'import { useRoom } from "@/lib/sync";',
      "",
      "export default function Page({ room, peers }) {",
      "  const doc = room.doc;",
      "  return (",
      '    <main className="room">',
      "      <Editor doc={doc} />",
      "      <Presence people={peers} />",
      "    </main>",
      "  );",
      "}",
    ],
  },
  {
    path: "src/components/presence.tsx",
    lines: [
      'import { useOthers } from "@/lib/sync";',
      "",
      "export function Presence({ people }) {",
      "  const others = useOthers();",
      "  return (",
      '    <ul className="peers">',
      "      {others.map((p) => (",
      "        <li key={p.id}>{p.name}</li>",
      "      ))}",
      "    </ul>",
      "  );",
      "}",
    ],
  },
  {
    path: "src/lib/sync.ts",
    lines: [
      'import * as Y from "yjs";',
      "",
      "export function useRoom(id) {",
      "  const doc = new Y.Doc();",
      "  const provider = connect(id, doc);",
      "  return { doc, provider };",
      "}",
    ],
  },
];

type Who = "maya" | "dev";

type Beat =
  | { at: number; kind: "open"; doc: number }
  | { at: number; kind: "move"; doc: number; who: Who; line: number; col: number }
  | { at: number; kind: "type"; doc: number; who: Who; line: number; col: number; text: string };

/** One take. Times are ms from the top of the loop. */
const SCRIPT: Beat[] = [
  { at: 0, kind: "open", doc: 0 },
  { at: 1200, kind: "move", doc: 0, who: "maya", line: 7, col: 8 },
  { at: 1900, kind: "move", doc: 0, who: "dev", line: 5, col: 4 },
  { at: 3400, kind: "open", doc: 1 },
  { at: 4300, kind: "move", doc: 1, who: "maya", line: 7, col: 6 },
  { at: 5000, kind: "type", doc: 1, who: "maya", line: 7, col: 6, text: "        <span>{p.name}</span>" },
  { at: 9200, kind: "move", doc: 1, who: "dev", line: 4, col: 2 },
  { at: 10400, kind: "open", doc: 2 },
  { at: 11300, kind: "move", doc: 2, who: "dev", line: 3, col: 2 },
  { at: 12000, kind: "type", doc: 2, who: "dev", line: 3, col: 2, text: "  const unsub = provider.on(" },
  { at: 15600, kind: "move", doc: 2, who: "maya", line: 4, col: 19 },
  { at: 17000, kind: "open", doc: 0 },
];

const CYCLE = 18600;
const TYPE_MS = 44;

type CursorState = { who: Who; line: number; col: number };

function replay(now: number) {
  let doc = 0;
  const typed = new Map<string, string>();
  const cursors: Record<Who, CursorState> = {
    maya: { who: "maya", line: 0, col: 0 },
    dev: { who: "dev", line: 0, col: 0 },
  };

  for (const beat of SCRIPT) {
    if (beat.at > now) break;
    if (beat.kind === "open") {
      doc = beat.doc;
    } else if (beat.kind === "move") {
      doc = beat.doc;
      cursors[beat.who] = { who: beat.who, line: beat.line, col: beat.col };
    } else {
      doc = beat.doc;
      const count = Math.min(beat.text.length, Math.floor((now - beat.at) / TYPE_MS));
      typed.set(`${beat.doc}:${beat.line}`, beat.text.slice(0, count));
      const rest = DOCS[beat.doc].lines[beat.line]?.slice(0, count) ?? "";
      cursors[beat.who] = { who: beat.who, line: beat.line, col: 0 + count };
      void rest;
    }
  }

  return { doc, typed, cursors: [cursors.maya, cursors.dev] };
}

function useReplay() {
  const [now, setNow] = useState(0);
  const reduced = useSyncExternalStore(subscribeReducedMotion, readReducedMotion, () => false);
  const origin = useRef<number | null>(null);

  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    const step = (t: number) => {
      if (origin.current === null) origin.current = t;
      setNow((t - origin.current) % CYCLE);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  // Reduced motion shows the take at a fixed, legible moment instead of looping.
  return useMemo(() => replay(reduced ? AT_REST : now), [now, reduced]);
}

const AT_REST = 6200;

function readReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function EditorFilm() {
  const state = useReplay();
  const doc = DOCS[state.doc];

  return (
    <div className="overflow-hidden border border-line bg-night">
      <div className="flex items-center justify-between gap-4 border-b border-night-line px-3.5 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Peers />
          <p className="truncate font-mono text-[11px]">
            <span className="text-[#8c948d]">launchpad / </span>
            <span className="text-[#d6dcd3]">{doc.path}</span>
          </p>
        </div>
        <p className="hidden shrink-0 font-mono text-[11px] text-[#8c948d] sm:block">
          keystroke 4 of 6
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[152px_1fr]">
        <FilmTree active={state.doc} />
        <div className="min-w-0">
          <FilmTabs active={state.doc} />
          <FilmCode doc={doc} docIndex={state.doc} typed={state.typed} cursors={state.cursors} />
        </div>
      </div>
    </div>
  );
}

function Peers() {
  return (
    <div className="flex shrink-0 -space-x-1.5" aria-hidden>
      <span className="grid size-6 place-items-center rounded-full bg-acid text-[10.5px] font-semibold text-[#0c0f0d] ring-2 ring-[#0a0d0b]">
        M
      </span>
      <span className="grid size-6 place-items-center rounded-full bg-[#6f8cf0] text-[10.5px] font-semibold text-[#0c0f0d] ring-2 ring-[#0a0d0b]">
        D
      </span>
    </div>
  );
}

function FilmTabs({ active }: { active: number }) {
  return (
    <div className="flex items-center border-b border-night-line">
      {DOCS.map((d, i) => (
        <span
          key={d.path}
          className={`border-b-2 px-3 py-2 font-mono text-[11px] ${
            i === active ? "border-acid text-[#e6eae1]" : "border-transparent text-[#8c948d]"
          }`}
        >
          {d.path.split("/").at(-1)}
        </span>
      ))}
    </div>
  );
}

function FilmTree({ active }: { active: number }) {
  return (
    <div className="hidden border-r border-night-line py-2.5 sm:block">
      {DOCS.map((d, i) => (
        <div
          key={d.path}
          className={`mx-1.5 flex h-6 items-center gap-1.5 px-2 font-mono text-[11px] ${
            i === active ? "bg-[#1a2318] text-acid" : "text-[#8c948d]"
          }`}
        >
          <span aria-hidden>·</span>
          <span className="truncate">{d.path.split("/").at(-1)}</span>
        </div>
      ))}
    </div>
  );
}

/** Monospace advance at our type size, so carets land on the character they follow. */
const CH = 7.05;

function FilmCode({
  doc,
  docIndex,
  typed,
  cursors,
}: {
  doc: Doc;
  docIndex: number;
  typed: Map<string, string>;
  cursors: CursorState[];
}) {
  return (
    <div className="pt-8 pb-4 font-mono text-[11.5px] leading-[2] sm:text-[12px]">
      {doc.lines.map((line, i) => {
        const shown = typed.get(`${docIndex}:${i}`) ?? line;
        const here = cursors.filter((c) => c.line === i);
        return (
          <div key={i} className="relative flex min-h-[26px] items-start" data-impeccable-ignore="low-contrast">
            <span className="w-8 shrink-0 select-none pr-2 text-right text-[#57615b]">{i + 1}</span>
            <span className="relative block pr-4">
              <span className="whitespace-pre text-[#cdd5cd]">{shown || "\u00A0"}</span>
              {here.map((c) => (
                <Caret key={c.who} cursor={c} />
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Caret sits on the character it follows; the name tag floats above the line
 * so it never paints over code. Two cursors at different columns stay apart.
 */
function Caret({ cursor }: { cursor: CursorState }) {
  const ours = cursor.who === "maya";
  const tint = ours ? "#ccf54e" : "#7f9cff";
  return (
    <span
      className="pointer-events-none absolute top-[3px] block"
      style={{ left: `${cursor.col * CH}px` }}
      aria-hidden
      data-impeccable-ignore="text-occlusion"
    >
      <span className="block h-[17px] w-[1.5px]" style={{ background: tint }} />
      <span
        className="absolute whitespace-nowrap rounded-[2px] px-1 font-sans text-[9.5px] font-semibold leading-[1.35] tracking-[0.02em]"
        style={{
          top: "-17px",
          left: "-1px",
          background: tint,
          color: "#0c0f0d",
        }}
      >
        {ours ? "maya" : "dev"}
      </span>
    </span>
  );
}
