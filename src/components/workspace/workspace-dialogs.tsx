"use client";

import { useMemo, useState } from "react";
import { Check, Copy, FilePlus2, FolderPlus, Link2, Loader2, Lock, Globe2, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { AvatarStack } from "@/components/ui/avatar";
import { useToast } from "@/components/providers";
import type { WorkspaceFileSummary, WorkspaceMember, WorkspaceRole } from "./types";

export function CreateFileDialog({
  open,
  onOpenChange,
  type,
  parentId,
  files,
  workspaceId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type: "file" | "folder";
  parentId: string | null;
  files: WorkspaceFileSummary[];
  workspaceId: string;
  onCreated: (id: string, type: "file" | "folder") => void;
}) {
  const [name, setName] = useState(type === "folder" ? "new-folder" : "untitled.ts");
  const [parent, setParent] = useState(parentId ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const folders = useMemo(() => files.filter((file) => file.type === "folder"), [files]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!name.trim() || /[\\/]/.test(name)) {
      setError("Use a name without slashes.");
      return;
    }
    setPending(true);
    const response = await fetch(`/api/workspaces/${workspaceId}/files`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        type,
        parentId: parent || null,
      }),
    });
    const data = (await response.json().catch(() => null)) as
      | { id?: string; error?: { message?: string } }
      | null;
    setPending(false);
    if (!response.ok || !data?.id) {
      setError(data?.error?.message ?? `Could not create the ${type}.`);
      return;
    }
    onOpenChange(false);
    onCreated(data.id, type);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader
            title={type === "folder" ? "New folder" : "New file"}
            description={
              type === "folder"
                ? "Folders keep related files together. You can move things into it later."
                : "Pick a name and a home. The file opens in the shared editor immediately."
            }
          />
          <DialogBody>
            <Field label="Name" htmlFor="new-file-name">
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
                  {type === "folder" ? <FolderPlus className="size-3.5" aria-hidden /> : <FilePlus2 className="size-3.5" aria-hidden />}
                </span>
                <Input
                  id="new-file-name"
                  autoFocus
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  onFocus={(event) => event.currentTarget.select()}
                  className="pl-9 font-mono text-[13px]"
                  maxLength={80}
                  required
                />
              </div>
            </Field>
            <Field label="Location" htmlFor="new-file-parent">
              <select
                id="new-file-parent"
                value={parent}
                onChange={(event) => setParent(event.target.value)}
                className="h-10 w-full rounded-[7px] border border-line-strong bg-[#151a16] px-3 text-[13px] text-ink focus:border-cobalt focus:outline-none focus:ring-2 focus:ring-cobalt/15"
              >
                <option value="">Workspace root</option>
                {folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    /{folder.name}
                  </option>
                ))}
              </select>
            </Field>
            {error ? (
              <p className="border border-[#e1b4aa] bg-[#fbece8] px-3 py-2 text-[12px] leading-5 text-[#9d3a26]" role="alert">
                {error}
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
              {pending ? "Creating…" : `Create ${type}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RenameFileDialog({
  file,
  open,
  onOpenChange,
  onRenamed,
}: {
  file: WorkspaceFileSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRenamed: () => void;
}) {
  const [name, setName] = useState(file?.name ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    setError(null);
    setPending(true);
    const response = await fetch(`/api/files/${file.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: name.trim() }),
    });
    const data = (await response.json().catch(() => null)) as
      | { error?: { message?: string } }
      | null;
    setPending(false);
    if (!response.ok) {
      setError(data?.error?.message ?? "Could not rename that.");
      return;
    }
    onOpenChange(false);
    onRenamed();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader
            title={file?.type === "folder" ? "Rename folder" : "Rename file"}
            description="The path updates for everyone in the room. Contents stay untouched."
          />
          <DialogBody>
            <Field label="New name" htmlFor="rename-file">
              <Input
                id="rename-file"
                autoFocus
                value={name}
                onChange={(event) => setName(event.target.value)}
                onFocus={(event) => event.currentTarget.select()}
                className="font-mono text-[13px]"
                maxLength={80}
                required
              />
            </Field>
            {error ? (
              <p className="border border-[#e1b4aa] bg-[#fbece8] px-3 py-2 text-[12px] leading-5 text-[#9d3a26]" role="alert">
                {error}
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={pending || !name.trim()}>
              {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
              Save name
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteFileDialog({
  file,
  open,
  onOpenChange,
  onDeleted,
}: {
  file: WorkspaceFileSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (!file) return;
    setPending(true);
    const response = await fetch(`/api/files/${file.id}`, { method: "DELETE" });
    const data = (await response.json().catch(() => null)) as
      | { error?: { message?: string } }
      | null;
    setPending(false);
    if (!response.ok) {
      setError(data?.error?.message ?? "Could not delete that.");
      return;
    }
    onOpenChange(false);
    onDeleted();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader
          title={file?.type === "folder" ? "Delete this folder?" : "Delete this file?"}
          description={
            file?.type === "folder"
              ? "Everything inside this folder will be removed, including saved revisions."
              : "The file and its saved revisions will be removed for everyone."
          }
        />
        <DialogBody>
          <div className="flex items-center gap-3 border border-line bg-paper-deep/45 p-3">
            <span className="inline-flex size-8 items-center justify-center rounded-full border border-line-strong bg-paper text-coral">
              <Trash2 className="size-4" aria-hidden />
            </span>
            <div>
              <p className="font-mono text-[12px]">{file?.name}</p>
              <p className="mt-0.5 text-[11px] text-muted">This cannot be undone from the room.</p>
            </div>
          </div>
          {error ? (
            <p className="border border-[#e1b4aa] bg-[#fbece8] px-3 py-2 text-[12px] leading-5 text-[#9d3a26]" role="alert">
              {error}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
            Keep it
          </Button>
          <Button variant="danger" onClick={remove} disabled={pending}>
            {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Trash2 className="size-3.5" aria-hidden />}
            {pending ? "Deleting…" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ShareDialog({
  open,
  onOpenChange,
  workspace,
  members,
  role,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: { id: string; name: string; visibility: "public" | "private" };
  members: WorkspaceMember[];
  role: WorkspaceRole;
}) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const shareUrl = typeof window === "undefined" ? "" : window.location.href;

  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast({ title: "Link copied", description: "Send it to the person you want in the room.", tone: "success" });
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      toast({ title: "Could not copy", description: "Copy the address from the browser bar.", tone: "danger" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader
          title="One link. Same room."
          description="People with a Qubit account can request a seat. Only members can read the files."
        />
        <DialogBody>
          <div className="flex items-center gap-3 border border-line bg-paper-deep/45 p-3">
            <div className="flex -space-x-1.5">
              <AvatarStack people={members.map((member) => ({ id: member.userId, name: member.name }))} max={4} />
            </div>
            <div className="min-w-0">
              <p className="text-[12px] font-medium">{workspace.name}</p>
              <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-muted">
                {members.length} {members.length === 1 ? "member" : "members"} · your role: {role}
              </p>
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-ink-soft">Workspace link</p>
            <div className="flex gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-[7px] border border-line-strong bg-[#151a16] px-3">
                <Link2 className="size-3.5 shrink-0 text-muted" aria-hidden />
                <span className="truncate font-mono text-[11px] text-ink-soft">{shareUrl}</span>
              </div>
              <Button variant={copied ? "acid" : "primary"} onClick={copy}>
                {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="border border-line p-3">
              <p className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                {workspace.visibility === "private" ? <Lock className="size-3" aria-hidden /> : <Globe2 className="size-3" aria-hidden />}
                {workspace.visibility}
              </p>
              <p className="mt-1.5 text-[11px] leading-5 text-muted">
                {workspace.visibility === "private"
                  ? "Hidden from discovery. The link still opens the request door."
                  : "Listed in public rooms. Anyone can ask for a seat."}
              </p>
            </div>
            <div className="border border-line p-3">
              <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">Access</p>
              <p className="mt-1.5 text-[11px] leading-5 text-muted">
                New people request access. The owner approves them as an editor, then can demote to
                viewer.
              </p>
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
