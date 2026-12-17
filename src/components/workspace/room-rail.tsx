"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Check,
  ChevronRight,
  Circle,
  FileCode2,
  MoreHorizontal,
  PencilLine,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { FileHistory } from "./file-history";
import { RoomChat, type RoomMessage } from "./room-chat";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn, timeAgo } from "@/lib/utils";
import type {
  Peer,
  WorkspaceActivity,
  WorkspaceMember,
  WorkspaceRequest,
  WorkspaceRole,
} from "./types";

type Tab = "activity" | "talk" | "people" | "history";

export function RoomRail({
  role,
  activity,
  members,
  requests,
  peers,
  activeFileId,
  onOpenFile,
  onResolveRequest,
  onRoleChange,
  onRemoveMember,
  workspaceId,
  currentUserId,
  messages,
  messageTick,
  unreadMessages,
  activeFile,
  canEdit,
  onRestored,
  onTalkSeen,
  onClose,
}: {
  role: WorkspaceRole;
  activity: WorkspaceActivity[];
  members: WorkspaceMember[];
  requests: WorkspaceRequest[];
  peers: Peer[];
  activeFileId: string | null;
  onOpenFile: (fileId: string) => void;
  onResolveRequest: (requestId: string, action: "approve" | "reject") => Promise<void>;
  onRoleChange: (userId: string, role: "editor" | "viewer") => Promise<void>;
  onRemoveMember: (userId: string) => Promise<void>;
  workspaceId: string;
  currentUserId: string;
  messages: RoomMessage[];
  messageTick: number;
  unreadMessages: number;
  activeFile: { id: string; name: string; updatedAt: string | Date } | null;
  canEdit: boolean;
  onRestored: (content: string) => void;
  onTalkSeen: () => void;
  onClose: () => void;
}) {
  // Someone waiting at the door outranks the log: start on People so the
  // owner can approve without first noticing a badge.
  const [tab, setTab] = useState<Tab>(requests.length > 0 ? "people" : "activity");
  // History belongs to one file, so without an open file it cannot be shown.
  const shownTab: Tab = !activeFile && tab === "history" ? "activity" : tab;
  const fileIds = new Set(activity.map((item) => item.targetId).filter(Boolean));

  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col border-l border-line bg-paper">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-line px-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab("activity")}
            className={cn(
              "h-7 border-b-2 px-2 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors",
              shownTab === "activity"
                ? "border-b-acid text-ink"
                : "border-b-transparent text-muted hover:text-ink",
            )}
          >
            Activity
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("talk");
              onTalkSeen();
            }}
            className={cn(
              "relative h-7 border-b-2 px-2 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors",
              shownTab === "talk"
                ? "border-b-acid text-ink"
                : "border-b-transparent text-muted hover:text-ink",
            )}
          >
            Talk
            {unreadMessages > 0 && shownTab !== "talk" ? (
              <span className="absolute -right-0.5 -top-1 inline-flex size-4 items-center justify-center rounded-full bg-acid font-mono text-[10px] text-[#0c0f0d]">
                {unreadMessages > 9 ? "9+" : unreadMessages}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setTab("people")}
            className={cn(
              "relative h-7 border-b-2 px-2 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors",
              shownTab === "people"
                ? "border-b-acid text-ink"
                : "border-b-transparent text-muted hover:text-ink",
            )}
          >
            People
            {requests.length > 0 ? (
              <span className="absolute -right-1 -top-1 inline-flex size-4 items-center justify-center rounded-full bg-coral font-mono text-[10px] text-[#0c0f0d]">
                {requests.length}
              </span>
            ) : null}
          </button>
          {activeFile ? (
            <button
              type="button"
              onClick={() => setTab("history")}
              className={cn(
                "h-7 border-b-2 px-2 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors",
                shownTab === "history"
                  ? "border-b-acid text-ink"
                  : "border-b-transparent text-muted hover:text-ink",
              )}
            >
              History
            </button>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-6 items-center justify-center rounded-[4px] text-muted hover:bg-paper-deep hover:text-ink"
          aria-label="Close room panel"
        >
          <ChevronRight className="size-3.5" aria-hidden />
        </button>
      </div>

      {shownTab === "talk" ? (
        <RoomChat
          workspaceId={workspaceId}
          currentUserId={currentUserId}
          seed={messages}
          lastEvent={messageTick}
        />
      ) : shownTab === "history" && activeFile ? (
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
            <span className="truncate font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
              {activeFile.name}
            </span>
            <span className="font-mono text-[11px] text-muted">50 max</span>
          </div>
          <FileHistory
            key={activeFile.id}
            fileId={activeFile.id}
            fileUpdatedAt={String(activeFile.updatedAt)}
            canEdit={canEdit}
            onRestored={onRestored}
          />
        </div>
      ) : shownTab === "activity" ? (
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
              <span className="size-1.5 rounded-full bg-acid-deep animate-soft-pulse" />
              Room log
            </span>
            <span className="font-mono text-[9px] text-muted">{activity.length}</span>
          </div>
          {activity.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <Circle className="mx-auto size-4 text-line-strong" aria-hidden />
              <p className="mt-2 text-[12px] text-muted">The room is quiet. Make the first move.</p>
            </div>
          ) : (
            <ol className="divide-y divide-line/70">
              {activity.map((item) => (
                <ActivityRow
                  key={item.id}
                  item={item}
                  canOpen={Boolean(item.targetId && fileIds.has(item.targetId))}
                  onOpen={() => item.targetId && onOpenFile(item.targetId)}
                />
              ))}
            </ol>
          )}
        </div>
      ) : (
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          <div className="border-b border-line px-3 py-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                <span className="size-1.5 rounded-full bg-acid-deep animate-soft-pulse" />
                In the room
              </span>
              <span className="font-mono text-[9px] text-muted">{peers.length}</span>
            </div>
            <div className="mt-3 space-y-2">
              {peers.length === 0 ? (
                <p className="text-[11px] leading-5 text-muted">
                  Nobody else is here. Open this room in another tab to see it work.
                </p>
              ) : (
                peers.map((peer) => (
                  <div key={`${peer.id}-${peer.clientId}`} className="flex items-center gap-2">
                    <Avatar id={peer.id} name={peer.name} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-medium">
                        {peer.name}
                        {peer.id === members.find((member) => member.role === "owner")?.userId ? (
                          <span className="ml-1 font-mono text-[8px] font-normal uppercase tracking-[0.06em] text-muted">owner</span>
                        ) : null}
                      </p>
                      <p className="truncate font-mono text-[8px] text-muted">
                        {peer.activeFileId === activeFileId ? "in this file" : peer.activeFileName ?? "browsing"}
                      </p>
                    </div>
                    {peer.activeFileId === activeFileId ? (
                      <FileCode2 className="size-3 text-cobalt" aria-hidden />
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </div>

          {role === "owner" && requests.length > 0 ? (
            <div className="border-b border-line bg-acid/15 px-3 py-3">
              <p className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-soft">
                <UserPlus className="size-3" aria-hidden />
                Access requests
              </p>
              <div className="mt-2 space-y-2">
                {requests.map((request) => (
                  <RequestCard
                    key={request.id}
                    request={request}
                    onResolve={onResolveRequest}
                  />
                ))}
              </div>
            </div>
          ) : null}

          <div className="px-3 py-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                Members
              </span>
              <span className="font-mono text-[9px] text-muted">{members.length}</span>
            </div>
            <div className="mt-2 space-y-1">
              {members.map((member) => (
                <MemberRow
                  key={member.userId}
                  member={member}
                  canManage={role === "owner" && member.role !== "owner"}
                  onRoleChange={onRoleChange}
                  onRemove={onRemoveMember}
                />
              ))}
            </div>
          </div>

          <div className="mx-3 mb-3 border border-line bg-paper-deep/45 px-3 py-2.5">
            <p className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.1em] text-muted">
              <ShieldCheck className="size-3" aria-hidden />
              Roles are enforced server-side
            </p>
            <p className="mt-1.5 text-[10px] leading-4 text-muted">
              Viewers can read and follow along. Editors can change files. Owners manage the room.
            </p>
          </div>
        </div>
      )}
    </aside>
  );
}

function ActivityRow({
  item,
  canOpen,
  onOpen,
}: {
  item: WorkspaceActivity;
  canOpen: boolean;
  onOpen: () => void;
}) {
  const copy = activityCopy(item);
  return (
    <li className="group px-3 py-2.5">
      <div className="flex items-start gap-2">
        <Avatar id={item.actorId} name={item.actorName} size="xs" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] leading-4 text-ink-soft">
            <span className="font-medium text-ink">{item.actorName.split(" ")[0]}</span> {copy}
          </p>
          <div className="mt-0.5 flex items-center gap-2">
            <span className="font-mono text-[8px] uppercase tracking-[0.06em] text-muted">
              {timeAgo(item.createdAt)}
            </span>
            {canOpen ? (
              <button
                type="button"
                onClick={onOpen}
                className="font-mono text-[8px] uppercase tracking-[0.06em] text-cobalt opacity-0 transition-opacity hover:underline group-hover:opacity-100"
              >
                open file
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </li>
  );
}

function RequestCard({
  request,
  onResolve,
}: {
  request: WorkspaceRequest;
  onResolve: (id: string, action: "approve" | "reject") => Promise<void>;
}) {
  const [pending, setPending] = useState<"approve" | "reject" | null>(null);
  return (
    <div className="border border-line-strong bg-paper p-2.5">
      <div className="flex items-center gap-2">
        <Avatar id={request.userId} name={request.name} size="xs" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-medium">{request.name}</p>
          <p className="truncate font-mono text-[8px] text-muted">{request.email}</p>
        </div>
      </div>
      {request.message ? (
        <p className="mt-2 border-l border-line-strong pl-2 text-[10px] leading-4 text-muted">{request.message}</p>
      ) : null}
      <div className="mt-2 flex gap-1">
        <Button
          size="sm"
          variant="primary"
          className="h-7 flex-1 px-2 text-[10px]"
          disabled={pending !== null}
          onClick={async () => {
            setPending("approve");
            await onResolve(request.id, "approve");
            setPending(null);
          }}
        >
          <Check className="size-3" aria-hidden />
          {pending === "approve" ? "…" : "Approve"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2 text-[10px]"
          disabled={pending !== null}
          onClick={async () => {
            setPending("reject");
            await onResolve(request.id, "reject");
            setPending(null);
          }}
          aria-label="Reject request"
        >
          <X className="size-3" aria-hidden />
        </Button>
      </div>
    </div>
  );
}

function MemberRow({
  member,
  canManage,
  onRoleChange,
  onRemove,
}: {
  member: WorkspaceMember;
  canManage: boolean;
  onRoleChange: (userId: string, role: "editor" | "viewer") => Promise<void>;
  onRemove: (userId: string) => Promise<void>;
}) {
  return (
    <div className="group flex items-center gap-2 px-1 py-1.5">
      <Avatar id={member.userId} name={member.name} size="xs" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px]">{member.name}</p>
        <p className="font-mono text-[8px] uppercase tracking-[0.06em] text-muted">{member.role}</p>
      </div>
      {canManage ? (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className="inline-flex size-5 items-center justify-center rounded-[3px] text-muted opacity-0 hover:bg-paper-deep hover:text-ink group-hover:opacity-100 data-[state=open]:opacity-100"
              aria-label={`Manage ${member.name}`}
            >
              <MoreHorizontal className="size-3.5" aria-hidden />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={4}
              className="z-[60] w-48 border border-line-strong bg-[#141915] p-1 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.8)]"
            >
              <DropdownMenu.Item
                onSelect={() => void onRoleChange(member.userId, "editor")}
                className="flex cursor-pointer items-center gap-2 rounded-[3px] px-2 py-1.5 text-[12px] text-ink-soft outline-none data-[highlighted]:bg-paper-deep"
              >
                <PencilLine className="size-3.5" aria-hidden />
                Make editor
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={() => void onRoleChange(member.userId, "viewer")}
                className="flex cursor-pointer items-center gap-2 rounded-[3px] px-2 py-1.5 text-[12px] text-ink-soft outline-none data-[highlighted]:bg-paper-deep"
              >
                <Users className="size-3.5" aria-hidden />
                Make viewer
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="my-1 h-px bg-line" />
              <DropdownMenu.Item
                onSelect={() => void onRemove(member.userId)}
                className="flex cursor-pointer items-center gap-2 rounded-[3px] px-2 py-1.5 text-[12px] text-coral outline-none data-[highlighted]:bg-coral/10"
              >
                <UserMinus className="size-3.5" aria-hidden />
                Remove from room
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      ) : (
        <span className="size-5" aria-hidden />
      )}
    </div>
  );
}

function activityCopy(item: WorkspaceActivity) {
  const name = typeof item.metadata.name === "string" ? item.metadata.name : null;
  const from = typeof item.metadata.from === "string" ? item.metadata.from : null;
  const to = typeof item.metadata.to === "string" ? item.metadata.to : null;
  const role = typeof item.metadata.role === "string" ? item.metadata.role : null;
  switch (item.type) {
    case "workspace_created":
      return "opened the room";
    case "file_created":
      return name ? `created ${name}` : "created a file";
    case "folder_created":
      return name ? `created ${name}/` : "created a folder";
    case "file_renamed":
      return from && to ? `renamed ${from} → ${to}` : "renamed a file";
    case "file_deleted":
      return name ? `deleted ${name}` : "deleted a file";
    case "file_saved":
      return name ? `saved ${name}` : "saved a file";
    case "access_requested":
      return "asked for access";
    case "member_joined":
      return "joined the room";
    case "access_rejected":
      return "was declined access";
    case "role_changed":
      return role ? `changed a role to ${role}` : "changed a role";
    case "member_removed":
      return "removed a member";
    case "workspace_updated":
      return "updated the room";
    default:
      return item.type.replaceAll("_", " ");
  }
}
