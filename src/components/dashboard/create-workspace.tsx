"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Globe2, Loader2, Lock, Plus } from "lucide-react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function CreateWorkspaceDialog({ triggerClassName }: { triggerClassName?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [visibility, setVisibility] = useState<"private" | "public">("private");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const response = await fetch("/api/workspaces", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: name.trim(), visibility }),
    });
    const data = (await response.json().catch(() => null)) as
      | { workspace?: { id: string }; error?: { message?: string } }
      | null;
    setPending(false);
    if (!response.ok || !data?.workspace) {
      setError(data?.error?.message ?? "Could not create the workspace.");
      return;
    }
    setOpen(false);
    router.push(`/workspaces/${data.workspace.id}`);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="acid" size="md" className={triggerClassName}>
          <Plus className="size-4" aria-hidden />
          New workspace
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={onSubmit}>
          <DialogHeader
            title="Open a workspace"
            description="Start with a tiny starter project. Invite people after the room exists."
          />
          <DialogBody>
            <Field label="Workspace name" htmlFor="workspace-name" hint={`${name.length}/60`}>
              <Input
                id="workspace-name"
                name="name"
                autoFocus
                placeholder="Launchpad"
                maxLength={60}
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                minLength={2}
              />
            </Field>

            <fieldset>
              <legend className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-ink-soft">
                Who can find it
              </legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <VisibilityOption
                  selected={visibility === "private"}
                  onSelect={() => setVisibility("private")}
                  icon={<Lock className="size-4" />}
                  title="Private"
                  body="Only people you invite."
                />
                <VisibilityOption
                  selected={visibility === "public"}
                  onSelect={() => setVisibility("public")}
                  icon={<Globe2 className="size-4" />}
                  title="Public"
                  body="Listed, request to edit."
                />
              </div>
            </fieldset>

            {error ? (
              <p className="border border-[#e1b4aa] bg-[#fbece8] px-3 py-2 text-[12px] leading-5 text-[#9d3a26]" role="alert">
                {error}
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" size="md" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={pending || name.trim().length < 2}>
              {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
              {pending ? "Opening…" : "Create workspace"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function VisibilityOption({
  selected,
  onSelect,
  icon,
  title,
  body,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "relative border p-3 text-left transition-colors",
        selected ? "border-ink bg-paper-deep/60" : "border-line-strong hover:border-ink/60",
      )}
    >
      <div className="flex items-center gap-2 text-ink-soft">
        {icon}
        <span className="text-[12px] font-medium text-ink">{title}</span>
        {selected ? <Check className="ml-auto size-3.5 text-ink" aria-hidden /> : null}
      </div>
      <p className="mt-1.5 text-[11px] leading-4 text-muted">{body}</p>
    </button>
  );
}
