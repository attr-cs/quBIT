import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Files, Globe2, Lock, Plus, Users } from "lucide-react";
import { AppHeader } from "@/components/app/app-header";
import { CreateWorkspaceDialog } from "@/components/dashboard/create-workspace";
import { requireUser } from "@/lib/session";
import { timeAgo } from "@/lib/utils";
import {
  listPublicWorkspaces,
  listWorkspacesForUser,
  type PublicWorkspaceSummary,
  type WorkspaceSummary,
} from "@/lib/workspace-data";

export const metadata: Metadata = { title: "Workspaces" };

export default async function DashboardPage() {
  const session = await requireUser();
  const [workspaces, publicWorkspaces] = await Promise.all([
    listWorkspacesForUser(session.user.id),
    listPublicWorkspaces(session.user.id),
  ]);
  const ownerCount = workspaces.filter((workspace) => workspace.role === "owner").length;

  return (
    <div className="min-h-screen">
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-[1280px] px-5 pb-20 sm:px-8">
        <section className="flex flex-col justify-between gap-6 border-b border-line py-10 sm:py-14 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
              Workspaces / {workspaces.length.toString().padStart(2, "0")} rooms
            </p>
            <h1 className="mt-2 text-[46px] font-semibold leading-[0.95] tracking-[-0.06em] sm:text-[62px]">
              Your rooms.
            </h1>
            <p className="mt-3 max-w-[460px] text-[14px] leading-6 text-muted">
              Every workspace is a file tree with people attached. Open one, invite
              someone, and skip the screen share.
            </p>
          </div>
          <CreateWorkspaceDialog />
        </section>

        <section className="grid grid-cols-2 border-b border-line py-5 sm:grid-cols-4">
          <Stat label="Rooms" value={workspaces.length.toString().padStart(2, "0")} />
          <Stat label="Owned" value={ownerCount.toString().padStart(2, "0")} />
          <Stat
            label="Files"
            value={workspaces.reduce((sum, workspace) => sum + workspace.fileCount, 0).toString().padStart(2, "0")}
          />
          <Stat
            label="People"
            value={workspaces
              .reduce((sum, workspace) => sum + workspace.memberCount, 0)
              .toString()
              .padStart(2, "0")}
          />
        </section>

        <section className="py-10">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Mine</p>
              <h2 className="mt-1 text-[23px] font-semibold tracking-[-0.03em]">Recent workspaces</h2>
            </div>
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
              Sorted by activity
            </span>
          </div>

          {workspaces.length === 0 ? (
            <EmptyWorkspaces />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {workspaces.map((workspace) => (
                <WorkspaceCard key={workspace.id} workspace={workspace} />
              ))}
            </div>
          )}
        </section>

        {publicWorkspaces.length > 0 ? (
          <section className="border-t border-line py-10">
            <div className="mb-4 flex items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Open doors</p>
                <h2 className="mt-1 text-[23px] font-semibold tracking-[-0.03em]">Public rooms</h2>
              </div>
              <p className="hidden max-w-[260px] text-right text-[12px] leading-5 text-muted sm:block">
                Public rooms are discoverable. Ask the owner for edit access.
              </p>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {publicWorkspaces.map((workspace) => (
                <PublicWorkspaceCard key={workspace.id} workspace={workspace} />
              ))}
            </div>
          </section>
        ) : null}

        <section className="mt-2 flex flex-col justify-between gap-4 border border-line bg-paper-deep/45 px-4 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-line-strong bg-paper font-mono text-[10px]">
              ?
            </span>
            <div>
              <p className="text-[12px] font-medium">Working with someone right now?</p>
              <p className="mt-0.5 text-[12px] leading-5 text-muted">
                Create a private room and share the URL. They can request access from the room screen.
              </p>
            </div>
          </div>
          <CreateWorkspaceDialog
            triggerClassName="border-line-strong bg-transparent text-ink hover:border-ink hover:bg-paper"
          />
        </section>
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-l border-line px-4 first:border-l-0 first:pl-0 sm:px-6">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className="mt-1 font-mono text-[21px] tracking-[-0.04em]">{value}</p>
    </div>
  );
}

function WorkspaceCard({ workspace }: { workspace: WorkspaceSummary }) {
  return (
    <Link
      href={`/workspaces/${workspace.id}`}
      className="group relative flex min-h-[188px] flex-col justify-between border border-line bg-[#171d18] p-5 transition-[background-color,border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-ink hover:bg-paper sm:p-6"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
            {workspace.visibility === "private" ? (
              <Lock className="size-3" aria-hidden />
            ) : (
              <Globe2 className="size-3" aria-hidden />
            )}
            {workspace.visibility}
          </span>
          <span className="border border-line-strong px-1.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.1em] text-ink-soft">
            {workspace.role}
          </span>
        </div>
        <h3 className="mt-8 text-[27px] font-semibold leading-[1.02] tracking-[-0.045em] group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4">
          {workspace.name}
        </h3>
        <p className="mt-1.5 font-mono text-[12px] text-muted">
          owner · {workspace.ownerName}
        </p>
      </div>
      <div className="mt-7 flex items-center justify-between border-t border-line pt-3">
        <div className="flex items-center gap-4 font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Files className="size-3" aria-hidden />
            {workspace.fileCount} files
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="size-3" aria-hidden />
            {workspace.memberCount}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-muted">{timeAgo(workspace.updatedAt)}</span>
          <ArrowUpRight className="size-3.5 text-line-strong transition-colors group-hover:text-ink" aria-hidden />
        </div>
      </div>
    </Link>
  );
}

function PublicWorkspaceCard({ workspace }: { workspace: PublicWorkspaceSummary }) {
  return (
    <Link
      href={`/workspaces/${workspace.id}`}
      className="group flex flex-col justify-between border border-line bg-paper p-4 transition-colors hover:border-ink hover:bg-[#171d18]"
    >
      <div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
            <Globe2 className="size-2.5" aria-hidden />
            public
          </span>
          {workspace.requestStatus === "pending" ? (
            <span className="bg-acid px-1.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.08em] text-ink">
              pending
            </span>
          ) : (
            <ArrowUpRight className="size-3.5 text-line-strong transition-colors group-hover:text-ink" aria-hidden />
          )}
        </div>
        <h3 className="mt-5 text-[19px] font-semibold leading-tight tracking-[-0.035em]">{workspace.name}</h3>
        <p className="mt-1 font-mono text-[11px] text-muted">by {workspace.ownerName}</p>
      </div>
      <div className="mt-5 flex items-center gap-4 border-t border-line pt-3 font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
        <span>{workspace.fileCount} files</span>
        <span>{workspace.memberCount} people</span>
        <span className="ml-auto">{timeAgo(workspace.updatedAt)}</span>
      </div>
    </Link>
  );
}

function EmptyWorkspaces() {
  return (
    <div className="relative overflow-hidden border border-dashed border-line-strong bg-[#171d18] px-6 py-14 text-center">
      <div className="relative mx-auto max-w-[400px]">
        <span className="inline-flex size-10 items-center justify-center rounded-full border border-line-strong bg-paper">
          <Plus className="size-4" aria-hidden />
        </span>
        <h3 className="mt-5 text-[24px] font-semibold tracking-[-0.04em]">Nothing open yet.</h3>
        <p className="mt-2 text-[13px] leading-6 text-muted">
          Create your first workspace. It arrives with a tiny code file, a README, and a
          shared editor, no setup.
        </p>
        <div className="mt-6 flex justify-center">
          <CreateWorkspaceDialog />
        </div>
      </div>
    </div>
  );
}
