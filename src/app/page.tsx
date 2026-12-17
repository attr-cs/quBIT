import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { QubitMark } from "@/components/brand";
import { EditorFilm } from "@/components/landing/live-editor";
import { SeamHero } from "@/components/landing/seam-hero";

const uses = [
  ["Pairing on a bug", "Two people, one file. Neither of you narrating where the cursor is."],
  ["Reviewing a pull request", "Open the branch and walk the diff together instead of pasting snippets."],
  ["Teaching a concept", "You point at the line. The learner sees the same line, at the same time."],
  ["Interviewing", "A shared editor from the first minute. No take-home, no screen share."],
  ["Hackathons", "Four people in one repo, all typing. Nothing gets overwritten."],
];

const steps = [
  ["Make a workspace", "Give it a name. Decide whether strangers can find it."],
  ["Send the link", "They open it in a browser. Editors get cursors, viewers get a read."],
  ["Keep typing", "Every keystroke lands for everyone else. There is nothing to save."],
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <main>
        <SeamHero />

        <section className="border-b border-line">
          <div className="mx-auto max-w-[1440px] px-6 pt-20 pb-24 sm:px-10 lg:px-14">
            <div className="grid gap-10 lg:grid-cols-[0.78fr_1.22fr] lg:items-start">
              <div>
                <h2 className="max-w-[15ch] font-display text-[clamp(1.9rem,3.2vw,2.8rem)] font-semibold leading-[1.02] tracking-[-0.04em]">
                  This is what the room looks like
                </h2>
                <p className="mt-6 max-w-[34ch] text-[14px] leading-[1.65] text-ink-soft">
                  Maya is the seat you are sitting in. Dev is the peer across from her. Both
                  cursors sit on the character they are actually on.
                </p>
                <p className="mt-8 border-t border-line pt-4 font-mono text-[11px] uppercase tracking-[0.14em] leading-[2] text-muted">
                  Edits land before anyone saves · Reconnects keep your text · Viewers get a read
                </p>
              </div>
              <div>
                <EditorFilm />
                <p className="mt-3 font-mono text-[12px] leading-[1.7] text-muted">
                  Nothing here is a recording. The same states drive the real editor.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-line">
          <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-10 lg:px-14">
            <h2 className="max-w-[46ch] font-display text-[clamp(1.7rem,2.7vw,2.35rem)] font-medium leading-[1.15] tracking-[-0.03em]">
              Why a shared file beats a shared screen
            </h2>
            <div className="mt-10 grid gap-x-12 gap-y-10 md:grid-cols-3">
              {[
                [
                  "You can type where you are looking",
                  "Screen sharing makes one person the hands. Here both people have a keyboard, and the file takes both.",
                ],
                [
                  "The context stays attached",
                  "The imports, the types, the line that fails. Nobody has to retell it in chat afterwards.",
                ],
                [
                  "Coming back is free",
                  "Close the tab, lose wifi, reopen. The file is where you left it and your edits are still in it.",
                ],
              ].map(([title, body]) => (
                <div key={title} className="border-t border-line-strong pt-5">
                  <h3 className="max-w-[34ch] font-display text-[21px] font-semibold leading-[1.2] tracking-[-0.03em]">
                    {title}
                  </h3>
                  <p className="mt-3 max-w-[40ch] text-[14px] leading-[1.65] text-muted">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1440px] px-5 py-20 sm:px-10 sm:py-24 lg:px-14">
          <div className="grid gap-14 lg:grid-cols-[0.85fr_1.15fr]">
            <div>
              <h2 className="max-w-[16ch] font-display text-[clamp(2.2rem,4.4vw,3.6rem)] font-semibold leading-[0.94] tracking-[-0.045em]">
                Where a room earns its keep
              </h2>
              <p className="mt-6 max-w-[38ch] text-[15px] leading-[1.65] text-muted">
                Most meetings do not need an editor. The ones that do tend to look like this.
              </p>
            </div>
            <div className="border-t border-line">
              {uses.map(([title, body]) => (
                <div key={title} className="group border-b border-line py-5">
                  <div className="flex items-baseline justify-between gap-6">
                    <h3 className="font-display text-[19px] font-medium tracking-[-0.02em] text-ink">
                      {title}
                    </h3>
                    <ArrowUpRight
                      className="size-4 shrink-0 text-line-strong transition-colors group-hover:text-acid"
                      aria-hidden
                    />
                  </div>
                  <p className="mt-1.5 max-w-[54ch] text-[13.5px] leading-[1.6] text-muted">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-line bg-paper-deep">
          <div className="mx-auto grid max-w-[1440px] gap-14 px-5 py-20 sm:px-10 sm:py-24 lg:grid-cols-[0.85fr_1.15fr] lg:px-14">
            <h2 className="max-w-[15ch] font-display text-[clamp(2.2rem,4.4vw,3.6rem)] font-semibold leading-[0.94] tracking-[-0.045em]">
              Three steps, then you are coding
            </h2>
            <ol className="border-t border-line">
              {steps.map(([title, body]) => (
                <li key={title} className="border-b border-line py-6">
                  <h3 className="font-display text-[19px] font-medium tracking-[-0.02em]">{title}</h3>
                  <p className="mt-1.5 max-w-[50ch] text-[13.5px] leading-[1.6] text-muted">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-[1440px] px-5 py-24 sm:px-10 sm:py-32 lg:px-14">
          <h2 className="max-w-[19ch] text-balance font-display text-[clamp(2.6rem,6.4vw,6rem)] font-semibold leading-[0.9] tracking-[-0.05em]">
            Stop describing the line.
            <span className="text-acid"> Put it on screen.</span>
          </h2>
          <div className="mt-10 flex flex-wrap items-center gap-5">
            <Link
              href="/register"
              className="inline-flex h-12 items-center gap-2 bg-acid px-6 text-[14px] font-semibold text-[#0c0f0d] transition-colors hover:bg-[#d9ff5f]"
            >
              Make a workspace
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
              Free while in beta
            </span>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto grid max-w-[1440px] gap-10 px-5 py-14 sm:px-10 md:grid-cols-[1.5fr_1fr_1fr] lg:px-14">
          <div>
            <div className="flex items-center gap-2.5">
              <QubitMark className="size-7 rounded-[7px]" />
              <span className="font-display text-[20px] font-semibold tracking-[-0.045em]">qubit</span>
            </div>
            <p className="mt-4 max-w-[32ch] text-[13.5px] leading-[1.6] text-muted">
              A shared editor for the moments when talking about code is slower than editing it.
            </p>
          </div>

          <nav aria-label="Product">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">Product</p>
            <ul className="mt-4 space-y-2.5 text-[13.5px] text-ink-soft">
              <li>
                <Link href="/register" className="transition-colors hover:text-acid">
                  Make a workspace
                </Link>
              </li>
              <li>
                <Link href="/login" className="transition-colors hover:text-acid">
                  Sign in
                </Link>
              </li>
              <li>
                <a
                  href="https://github.com/attr-cs/Qubit"
                  className="transition-colors hover:text-acid"
                  target="_blank"
                  rel="noreferrer"
                >
                  Source on GitHub
                </a>
              </li>
            </ul>
          </nav>

          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted">About</p>
            <ul className="mt-4 space-y-2.5 text-[13.5px] text-ink-soft">
              <li>Built by two people who got tired of describing code</li>
              <li>Rooms stay private unless you open them</li>
              <li>© {new Date().getFullYear()} Qubit</li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}

