"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { QubitLogo } from "@/components/brand";

/**
 * One diagonal carries the hero. Two planes share the same cut polygon so the
 * edge is exact, and the code fragments sit in both planes so the seam slices
 * them rather than passing behind a card.
 *
/**
 * The cut runs from the top-right corner down to the left edge, leaving a wedge
 * of bone above and the dark room below. On phones the line is shallower,
 * because a steep cut would erase the lower half of a narrow screen.
 */
const BONE_PLANE = "[clip-path:polygon(0_0,100%_0,0_100%)]";
const ROOM_PLANE =
  "[clip-path:polygon(0_100%,100%_0,100%_100%)]";

export function SeamHero() {
  return (
    <section className="relative isolate min-h-[100svh] w-full overflow-hidden">
      <div className="absolute inset-0 bg-paper" aria-hidden />

      {/* Paint order is the whole trick: bone first, dark second. Each half
          carries its own copy of the headline clipped to its own polygon, so
          the words change ink exactly where the seam crosses them and both
          copies share one geometry. */}
      <BoneHalf />
      <RoomHalf />

      {/* The real heading, for search and assistive tech. */}
      <h1 className="sr-only">Same file. Same moment.</h1>

      <RoomNav />
      <Frame />
    </section>
  );
}


/**
 * One headline, rendered twice in the same place and clipped by the matching
 * plane. Both copies read from the same geometry so the words stay locked
 * together; only the ink colour changes across the seam.
 */
function Headline({ fill }: { fill: string }) {
  return (
    <div className="absolute inset-0 flex items-start justify-start sm:items-center sm:justify-center">
      <p
        className={`w-full max-w-[1320px] px-6 pt-[24svh] text-left font-display text-[clamp(2.1rem,11vw,4rem)] font-extrabold leading-[0.88] tracking-[-0.045em] uppercase sm:px-10 sm:pt-0 sm:text-center sm:text-[clamp(2.6rem,8.6vw,8.4rem)] sm:leading-[0.82] sm:tracking-[-0.05em] lg:px-14 ${fill}`}
      >
        Same file.
        <br />
        Same moment.
      </p>
    </div>
  );
}

function BoneHalf() {
  return (
    <div
      className={`absolute inset-0 bg-bone text-bone-ink ${BONE_PLANE}`}
    >
      <Lattice className="text-bone-ink" />
      <div className="relative mx-auto flex h-full max-w-[1440px] flex-col px-6 pt-7 sm:px-10 lg:px-14">
        <TopRail />
        <div className="pt-10">
          <Fragments />
        </div>
      </div>
      <Headline fill="text-bone-ink" />
    </div>
  );
}

function RoomHalf() {
  return (
    <div
      className={`absolute inset-0 bg-paper text-ink ${ROOM_PLANE}`}
    >
      <Lattice className="text-ink" />
      <Headline fill="text-bone" />
      <div className="relative mx-auto flex h-full max-w-[1440px] flex-col justify-end px-6 pb-4 sm:justify-end sm:px-10 sm:pt-0 sm:pb-8 lg:px-14">
        <RoomFragments />
        <div className="grid grid-cols-1 gap-x-12 gap-y-4 pl-0 md:grid-cols-[1.15fr_1fr]">
          <div className="hidden md:block" />
          <div className="hidden flex-wrap items-baseline gap-x-6 gap-y-1 font-mono text-[11px] uppercase leading-[1.9] tracking-[0.14em] text-muted sm:flex">
            <span>Pair programming · Classrooms · Interviews</span>
            <span>Hackathons · Open source</span>
          </div>
        </div>
        <BottomRail />
      </div>
    </div>
  );
}

/** Hairline drafting lattice, drawn in the local text colour. */
function Lattice({ className }: { className?: string }) {
  return (
    <svg
      className={`pointer-events-none absolute inset-0 h-full w-full ${className ?? ""}`}
      aria-hidden
      data-impeccable-ignore="repeated-gradient-grid"
    >
      <defs>
        <pattern id="seam-lattice" width="72" height="72" patternUnits="userSpaceOnUse">
          <path d="M72 0H0V72" fill="none" stroke="currentColor" strokeOpacity="0.09" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#seam-lattice)" />
    </svg>
  );
}

function TopRail() {
  return (
    <div className="flex items-start justify-between gap-4">
      <QubitLogo className="text-bone-ink" />
    </div>
  );
}

/** Nav sits in the room's corner, which is dark ground above the seam. */
function RoomNav() {
  return (
    <div className="absolute right-6 top-6 z-20 hidden items-center gap-4 pr-8 sm:right-10 sm:flex lg:right-14 lg:pr-12">
      <Link
        href="/login"
        className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-ink"
      >
        Sign in
      </Link>
      <a
        href="#how"
        className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-ink"
      >
        Read the flow
      </a>
    </div>
  );
}

function BottomRail() {
  return (
    <div className="mt-6 grid grid-cols-1 gap-x-12 gap-y-4 border-t border-line pt-4 pl-[16%] sm:mt-8 sm:gap-y-5 sm:pl-0 sm:pt-5 md:grid-cols-[1.15fr_1fr] md:items-end">
      <div className="hidden md:block" />
      <p className="min-w-0 max-w-[46ch] text-[14px] leading-[1.55] text-ink-soft sm:text-[14.5px] sm:leading-[1.6]">
        <span className="sm:hidden">
          Open a workspace, send the link, and you are both in the same file with your own cursors.
        </span>
        <span className="hidden sm:inline">
          Qubit is an editor you open in a browser tab. Invite someone and you are both in the same
          file with your own cursors. Nobody installs anything.
        </span>
      </p>
      <div className="pl-0 md:col-span-2 md:justify-self-end">
        <MachinedCta />
      </div>
    </div>
  );
}

/** Code that lives in the bone wedge, clipped by the same diagonal. */
function Fragments() {
  return (
    <div className="mt-5 select-none font-mono text-[12px] leading-[1.8] text-[#4a4539] sm:text-[12px]">
      <p className="whitespace-pre">{"import { useRoom } from \"@/lib/sync\";"}</p>
      <p className="hidden whitespace-pre sm:block">{"export default function Page({ room, peers }) {"}</p>
      <p className="hidden whitespace-pre sm:block">{"  const doc = room.doc;"}</p>
    </div>
  );
}

function RoomFragments() {
  return (
    <div className="pointer-events-none absolute right-4 top-[34%] hidden w-[250px] select-none font-mono text-[12px] leading-[1.85] text-ink-soft lg:right-12 lg:block lg:w-[272px]">
      <p className="whitespace-pre text-ink">{"<main className=\"room\">"}</p>
      <p className="whitespace-pre">{"  <Editor doc={doc} />"}</p>
      <p className="whitespace-pre">{"  <Presence people={peers} />"}</p>
      <p className="whitespace-pre">{"</main>"}</p>
    </div>
  );
}

/** The action is a machine part: chassis, bevel, inset readout. */
function MachinedCta() {
  return (
    <Link
      href="/register"
      className="group relative inline-flex shrink-0 items-center gap-2 border border-acid-deep bg-[#1a1f14] px-1.5 py-1.5 transition-colors hover:bg-[#222a1a] sm:gap-4"
    >
      <span className="pointer-events-none absolute inset-px border border-[#3a4128]" aria-hidden />
      <span className="flex min-w-0 items-center gap-2 pl-2 sm:gap-3 sm:pl-3">
        <span className="whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.16em] text-[#b9b3a3]">
          Open a workspace
        </span>
        <ArrowRight className="size-4 text-acid" aria-hidden />
      </span>
      <span className="inline-flex shrink-0 flex-col justify-center bg-acid px-2 py-2 text-[#0c0f0d] sm:px-2.5">
        <span className="whitespace-nowrap font-mono text-[11px] uppercase leading-[1.4] tracking-[0.14em] opacity-70">
          build 01
        </span>
        <span className="font-mono text-[12px] font-semibold leading-[1.3] tracking-[0.06em]">
          0.4ms
        </span>
      </span>
    </Link>
  );
}

/** Corner registration marks, like a print sheet. */
function Frame() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {[
        "left-4 top-4 border-l border-t",
        "right-4 top-4 border-r border-t",
        "left-4 bottom-4 border-l border-b",
        "right-4 bottom-4 border-r border-b",
      ].map((pos) => (
        <span key={pos} className={`absolute size-3.5 border-ink/25 ${pos}`} />
      ))}
    </div>
  );
}
