"use client";

import Link from "next/link";
import { HocuspocusProvider } from "@hocuspocus/provider";
import type { editor as MonacoEditor } from "monaco-editor";
import { useCallback, useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import {
  Activity,
  CloudOff,
  FileCode2,
  FolderTree,
  Globe2,
  Loader2,
  Lock,
  Menu,
  PanelRight,
  Plus,
  Save,
  Share2,
  Users,
  X,
} from "lucide-react";
import { QubitMark } from "@/components/brand";
import { AvatarStack } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { useToast } from "@/components/providers";
import { useDebouncedCallback, useInterval, useValueRef } from "@/hooks/use-stable-callback";
import { colorForId, cn, timeAgo } from "@/lib/utils";
import { EditorPane } from "./editor-pane";
import { FileTree } from "./file-tree";
import { resolveRealtimeUrl } from "./realtime-url";
import { RoomRail } from "./room-rail";
import type { RoomMessage } from "./room-chat";
import {
  CreateFileDialog,
  DeleteFileDialog,
  RenameFileDialog,
  ShareDialog,
} from "./workspace-dialogs";
import type {
  ConnectionState,
  Peer,
  SaveState,
  WorkspaceData,
  WorkspaceFile,
  WorkspaceFileSummary,
  WorkspaceRole,
} from "./types";

export function WorkspaceShell({
  initialDetail,
  initialFile,
  initialMessages,
  currentUser,
}: {
  initialDetail: WorkspaceData;
  initialFile: WorkspaceFile | null;
  initialMessages: RoomMessage[];
  currentUser: { id: string; name: string; email: string };
}) {

  const { toast } = useToast();
  const workspaceId = initialDetail.workspace.id;
  const [detail, setDetail] = useState<WorkspaceData>(initialDetail);
  const [activeFile, setActiveFile] = useState<WorkspaceFile | null>(initialFile);
  const [tabs, setTabs] = useState<WorkspaceFileSummary[]>(
    initialFile ? [toSummary(initialFile)] : [],
  );
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const [synced, setSynced] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [savedAt, setSavedAt] = useState<Date | null>(
    initialFile ? new Date(initialFile.updatedAt) : null,
  );
  const [dirty, setDirty] = useState(false);
  const [peers, setPeers] = useState<Peer[]>([]);
  // Chat seeds once and then owns its own state; the shell only delivers events.
  const messages = initialMessages;
  const [messageTick, setMessageTick] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [desktopRailOpen, setDesktopRailOpen] = useState(true);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [mobileTreeOpen, setMobileTreeOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [fileDialog, setFileDialog] = useState<{
    type: "file" | "folder";
    parentId: string | null;
  } | null>(null);
  const [renameTarget, setRenameTarget] = useState<WorkspaceFileSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceFileSummary | null>(null);

  const realtimeUrl = resolveRealtimeUrl();
  const wsEnabled = Boolean(realtimeUrl);
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const workspaceProviderRef = useRef<HocuspocusProvider | null>(null);
  const activeFileRef = useValueRef(activeFile);
  const canEdit = detail.role !== "viewer";

  const tokenFactory = useCallback(async () => {
    const response = await fetch(`/api/workspaces/${workspaceId}/realtime-token`, {
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Could not get a realtime token.");
    const data = (await response.json()) as { token?: string };
    if (!data.token) throw new Error("Realtime token missing.");
    return data.token;
  }, [workspaceId]);

  const refreshWorkspace = useCallback(async (): Promise<WorkspaceData | null> => {
    const response = await fetch(`/api/workspaces/${workspaceId}`, { cache: "no-store" });
    if (!response.ok) return null;
    const data = (await response.json()) as WorkspaceData;
    setDetail(data);
    setTabs((current) => current.filter((tab) => data.files.some((file) => file.id === tab.id)));
    return data;
  }, [workspaceId]);

  const scheduleRefresh = useDebouncedCallback(() => {
    void refreshWorkspace();
  }, 450);

  // Keep the selected starter file in the URL so reloads, shared links, and
  // browser history always land on the same file.
  useEffect(() => {
    if (!initialFile) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("file") !== initialFile.id) {
      url.searchParams.set("file", initialFile.id);
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    }
  }, [initialFile]);

  useEffect(() => {
    const url = resolveRealtimeUrl();
    if (!url) return;

    const doc = new Y.Doc();
    const provider = new HocuspocusProvider({
      url,
      name: `workspace:${workspaceId}`,
      document: doc,
      token: tokenFactory,
      onAwarenessChange: () => {
        const states = provider.awareness?.getStates();
        if (!states) return;
        const unique = new Map<string, Peer>();
        for (const [clientId, state] of states.entries()) {
          const user = state.user as
            | { id?: string; name?: string; color?: string; activeFileId?: string; activeFileName?: string }
            | undefined;
          if (!user?.id || !user.name) continue;
          unique.set(user.id, {
            clientId,
            id: user.id,
            name: user.name,
            color: user.color ?? colorForId(user.id),
            activeFileId: user.activeFileId,
            activeFileName: user.activeFileName,
          });
        }
        setPeers([...unique.values()]);
      },
      onStateless: ({ payload }) => {
        try {
          const event = JSON.parse(payload) as { type?: string; kind?: string; actorId?: string };
          if (event.type === "activity") scheduleRefresh();
          // Someone said something. Bump the tick so the chat reloads, and mark
          // it unread when the talk tab is closed and it was not me.
          if (event.kind === "message") {
            setMessageTick((tick) => tick + 1);
            if (event.actorId && event.actorId !== currentUser.id) {
              setUnreadMessages((count) => count + 1);
            }
          }
        } catch {
          // Ignore malformed stateless traffic.
        }
      },
    });
    provider.awareness?.setLocalStateField("user", {
      id: currentUser.id,
      name: currentUser.name,
      color: colorForId(currentUser.id),
      activeFileId: activeFileRef.current?.id ?? null,
      activeFileName: activeFileRef.current?.name ?? null,
    });
    workspaceProviderRef.current = provider;

    return () => {
      provider.destroy();
      workspaceProviderRef.current = null;
      doc.destroy();
    };
  }, [
    workspaceId,
    realtimeUrl,
    tokenFactory,
    scheduleRefresh,
    activeFileRef,
    currentUser.id,
    currentUser.name,
  ]);

  useEffect(() => {
    const provider = workspaceProviderRef.current;
    provider?.awareness?.setLocalStateField("user", {
      id: currentUser.id,
      name: currentUser.name,
      color: colorForId(currentUser.id),
      activeFileId: activeFile?.id ?? null,
      activeFileName: activeFile?.name ?? null,
    });
  }, [activeFile?.id, activeFile?.name, currentUser.id, currentUser.name]);

  // Websocket mode gets instant activity events and only needs a slow safety
  // poll. HTTPS sync mode polls faster so chat, membership requests, and the
  // activity rail still arrive without a websocket on Vercel.
  useInterval(() => {
    void refreshWorkspace();
  }, wsEnabled ? 20_000 : 2_000);

  useInterval(() => {
    if (!wsEnabled) setMessageTick((tick) => tick + 1);
  }, 2_000);

  const openFile = useCallback(
    async (file: WorkspaceFileSummary) => {
      if (file.type !== "file") return;
      if (activeFileRef.current?.id === file.id) {
        setMobileTreeOpen(false);
        return;
      }
      const response = await fetch(`/api/files/${file.id}`, { cache: "no-store" });
      if (!response.ok) {
        toast({ title: "Could not open that file", description: "Refresh the room and try again.", tone: "danger" });
        return;
      }
      const data = (await response.json()) as { file: WorkspaceFile; role: WorkspaceRole };
      setActiveFile(data.file);
      setDetail((current) => ({ ...current, role: data.role }));
      setTabs((current) =>
        current.some((tab) => tab.id === file.id) ? current : [...current, file],
      );
      setSaveState("saved");
      setSavedAt(new Date(data.file.updatedAt));
      setDirty(false);
      setLiveError(null);
      setMobileTreeOpen(false);
      window.history.replaceState(null, "", `/workspaces/${workspaceId}?file=${file.id}`);
    },
    [activeFileRef, toast, workspaceId],
  );

  const saveCurrent = useCallback(
    async (contentOverride?: string) => {
      const file = activeFileRef.current;
      if (!file || !canEdit) return;
      const content = contentOverride ?? editorRef.current?.getValue() ?? file.content;
      setSaveState("saving");
      const response = await fetch(`/api/files/${file.id}/save`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = (await response.json().catch(() => null)) as
        | { savedAt?: string; error?: { message?: string } }
        | null;
      if (!response.ok) {
        setSaveState("error");
        toast({
          title: "Save failed",
          description: data?.error?.message ?? "The shared document is still safe in the room.",
          tone: "danger",
        });
        return;
      }
      setSaveState("saved");
      setSavedAt(data?.savedAt ? new Date(data.savedAt) : new Date());
      setDirty(false);
      setActiveFile((current) => (current ? { ...current, content } : current));
    },
    [activeFileRef, canEdit, toast],
  );

  const handleSaveRequest = useCallback(
    (content?: string) => void saveCurrent(content),
    [saveCurrent],
  );

  useEffect(() => {
    if (!dirty || !activeFile || !canEdit) return;
    const timer = window.setTimeout(() => void saveCurrent(), 10_000);
    return () => window.clearTimeout(timer);
  }, [dirty, activeFile, canEdit, saveCurrent]);

  const handleTalkSeen = useCallback(() => setUnreadMessages(0), []);

  const onRestored = useCallback(
    (content: string) => {
      const editor = editorRef.current;
      const file = activeFileRef.current;
      if (!editor || !file) return;
      editor.setValue(content);
      setActiveFile((current) => (current ? { ...current, content } : current));
      setDirty(false);
      void saveCurrent(content);
    },
    [activeFileRef, saveCurrent],
  );

  const onEditorReady = useCallback((editor: MonacoEditor.IStandaloneCodeEditor) => {
    editorRef.current = editor;
  }, []);

  const onDirty = useCallback(() => {
    setDirty(true);
    setSaveState((current) => (current === "saving" ? current : "unsaved"));
  }, []);

  async function handleCreated(id: string, type: "file" | "folder") {
    const data = await refreshWorkspace();
    if (type === "file" && data) {
      const summary = data.files.find((file) => file.id === id);
      if (summary) await openFile(summary);
    }
    toast({
      title: type === "folder" ? "Folder created" : "File created",
      description: type === "folder" ? "Drop related files inside it." : "The room now has a new shared file.",
      tone: "success",
    });
  }

  async function handleRenamed() {
    const target = renameTarget;
    const data = await refreshWorkspace();
    if (target) {
      const next = data?.files.find((file) => file.id === target.id);
      if (next) {
        setTabs((current) => current.map((tab) => (tab.id === next.id ? next : tab)));
        setActiveFile((current) => (current?.id === next.id ? { ...current, name: next.name, language: next.language } : current));
      }
      toast({ title: "Name updated", tone: "success" });
    }
    setRenameTarget(null);
  }

  async function handleDeleted() {
    const target = deleteTarget;
    const data = await refreshWorkspace();
    const active = activeFileRef.current;
    if (target && active) {
      const stillThere = data?.files.some((file) => file.id === active.id);
      if (!stillThere) {
        setActiveFile(null);
        setTabs((current) => current.filter((tab) => tab.id !== active.id));
        const next = data?.files.find((file) => file.type === "file");
        if (next) {
          await openFile(next);
        } else {
          window.history.replaceState(null, "", `/workspaces/${workspaceId}`);
        }
      }
    }
    toast({ title: "Deleted", description: target?.name ?? "The file was removed.", tone: "success" });
    setDeleteTarget(null);
  }

  async function resolveRequest(requestId: string, action: "approve" | "reject") {
    const response = await fetch(`/api/workspaces/${workspaceId}/requests/${requestId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (!response.ok) {
      toast({ title: "Could not resolve request", tone: "danger" });
      return;
    }
    toast({
      title: action === "approve" ? "Access approved" : "Request declined",
      description: action === "approve" ? "They can now open the room as an editor." : "Their request was closed.",
      tone: action === "approve" ? "success" : "default",
    });
    await refreshWorkspace();
  }

  async function changeRole(userId: string, role: "editor" | "viewer") {
    const response = await fetch(`/api/workspaces/${workspaceId}/members/${userId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ role }),
    });
    if (!response.ok) {
      toast({ title: "Could not change role", tone: "danger" });
      return;
    }
    toast({ title: `Role changed to ${role}`, tone: "success" });
    await refreshWorkspace();
  }

  async function removeMember(userId: string) {
    const response = await fetch(`/api/workspaces/${workspaceId}/members/${userId}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      toast({ title: "Could not remove member", tone: "danger" });
      return;
    }
    toast({ title: "Member removed", tone: "success" });
    await refreshWorkspace();
  }

  function closeTab(fileId: string) {
    const closing = tabs.find((tab) => tab.id === fileId);
    const next = tabs.filter((tab) => tab.id !== fileId);
    setTabs(next);
    if (activeFile?.id === fileId) {
      setActiveFile(null);
      const candidate = next[next.length - 1];
      if (candidate) void openFile(candidate);
      else window.history.replaceState(null, "", `/workspaces/${workspaceId}`);
    }
    if (closing) setMobileTreeOpen(false);
  }

  const presencePeople =
    peers.length > 0
      ? peers.map((peer) => ({ id: peer.id, name: peer.name }))
      : detail.members.map((member) => ({ id: member.userId, name: member.name }));

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-paper">
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line px-2.5 sm:px-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileTreeOpen(true)}
            className="inline-flex size-8 items-center justify-center rounded-[4px] text-ink-soft hover:bg-paper-deep lg:hidden"
            aria-label="Open file tree"
          >
            <Menu className="size-4" aria-hidden />
          </button>
          <Link
            href="/dashboard"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-[7px] text-ink transition-colors hover:bg-paper-deep"
            aria-label="Back to workspaces"
          >
            <QubitMark className="size-7" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[12px] font-semibold tracking-[-0.015em]">{detail.workspace.name}</p>
              <span className="hidden shrink-0 items-center gap-1 border border-line px-1 py-0.5 font-mono text-[11px] uppercase tracking-[0.06em] text-muted sm:inline-flex">
                {detail.workspace.visibility === "private" ? <Lock className="size-2" aria-hidden /> : <Globe2 className="size-2" aria-hidden />}
                {detail.workspace.visibility}
              </span>
            </div>
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
              {detail.role} · {detail.members.length} {detail.members.length === 1 ? "person" : "people"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              if (window.matchMedia("(min-width: 1280px)").matches) setDesktopRailOpen((value) => !value);
              else setMobileRailOpen(true);
            }}
            className="hidden items-center gap-2 rounded-[4px] border border-transparent px-1 py-1 transition-colors hover:border-line-strong sm:inline-flex"
            aria-label="Open room panel"
          >
            <AvatarStack people={presencePeople} max={3} />
            <span className="hidden font-mono text-[11px] uppercase tracking-[0.08em] text-muted md:inline">
              {peers.length > 0 ? `${peers.length + 1} here` : "presence"}
            </span>
            {detail.role === "owner" && detail.requests.length > 0 ? (
              <span className="inline-flex items-center gap-1 border border-coral/50 bg-coral/10 px-1.5 py-0.5 font-mono text-[11px] text-coral">
                {detail.requests.length} asking
              </span>
            ) : null}
          </button>

          <ConnectionChip state={connection} synced={synced} error={liveError} />

          <Tooltip label="Save file · ⌘S">
            <button
              type="button"
              onClick={() => void saveCurrent()}
              disabled={!activeFile || !canEdit || saveState === "saving"}
              className={cn(
                "hidden items-center gap-1.5 rounded-[4px] px-1.5 py-1 font-mono text-[11px] uppercase tracking-[0.06em] transition-colors sm:inline-flex",
                saveState === "error" ? "text-coral" : saveState === "unsaved" ? "text-ink" : "text-muted",
                "hover:bg-paper-deep disabled:opacity-50",
              )}
              aria-label="Save file"
            >
              {saveState === "saving" ? (
                <Loader2 className="size-3 animate-spin" aria-hidden />
              ) : saveState === "error" ? (
                <CloudOff className="size-3" aria-hidden />
              ) : (
                <Save className="size-3" aria-hidden />
              )}
              {saveLabel(saveState, savedAt)}
            </button>
          </Tooltip>

          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-[11px]"
            onClick={() => setShareOpen(true)}
          >
            <Share2 className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">Share</span>
          </Button>

          <button
            type="button"
            onClick={() => setDesktopRailOpen((value) => !value)}
            className="hidden size-7 items-center justify-center rounded-[4px] text-muted transition-colors hover:bg-paper-deep hover:text-ink xl:inline-flex"
            aria-label={desktopRailOpen ? "Hide room panel" : "Show room panel"}
          >
            <PanelRight className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setMobileRailOpen(true)}
            className="inline-flex size-7 items-center justify-center rounded-[4px] text-muted transition-colors hover:bg-paper-deep hover:text-ink xl:hidden"
            aria-label="Open activity panel"
          >
            <Activity className="size-3.5" aria-hidden />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[232px] shrink-0 flex-col border-r border-line bg-paper lg:flex">
          <FileTree
            files={detail.files}
            activeId={activeFile?.id ?? null}
            canEdit={canEdit}
            onSelect={(file) => void openFile(file)}
            onCreate={(type, parentId) => setFileDialog({ type, parentId })}
            onRename={setRenameTarget}
            onDelete={setDeleteTarget}
          />
          <SidebarFooter role={detail.role} memberCount={detail.members.length} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-9 shrink-0 items-center border-b border-line bg-paper-deep">
            <div className="scrollbar-thin flex min-w-0 flex-1 overflow-x-auto">
              {tabs.map((tab) => (
                <div
                  key={tab.id}
                  className={cn(
                    "group flex h-9 shrink-0 items-center gap-1.5 border-r border-line px-3",
                    activeFile?.id === tab.id
                      ? "border-b-2 border-b-acid bg-night text-bone"
                      : "text-muted hover:bg-paper/60",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => void openFile(tab)}
                    className="inline-flex min-w-0 items-center gap-1.5 font-mono text-[12px]"
                  >
                    <FileCode2 className={cn("size-3 shrink-0", activeFile?.id === tab.id ? "text-acid" : "text-muted")} aria-hidden />
                    <span className="max-w-[160px] truncate">{tab.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => closeTab(tab.id)}
                    className={cn(
                      "inline-flex size-4 items-center justify-center rounded-[3px] opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100",
                      activeFile?.id === tab.id ? "hover:bg-[#232b24]" : "hover:bg-paper-deep",
                    )}
                    aria-label={`Close ${tab.name}`}
                  >
                    <X className="size-2.5" aria-hidden />
                  </button>
                </div>
              ))}
              {canEdit ? (
                <button
                  type="button"
                  onClick={() =>
                    setFileDialog({ type: "file", parentId: activeFile?.parentId ?? null })
                  }
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center text-muted transition-colors hover:bg-paper hover:text-ink"
                  aria-label="New file"
                >
                  <Plus className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </div>
            <div className="flex h-9 shrink-0 items-center border-l border-line px-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
                {detail.files.filter((file) => file.type === "file").length} files
              </span>
            </div>
          </div>

          <div className="flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col">
              {activeFile ? (
                <EditorPane
                  key={activeFile.id}
                  file={activeFile}
                  role={detail.role}
                  user={currentUser}
                  tokenFactory={tokenFactory}
                  onConnectionChange={setConnection}
                  onSyncedChange={setSynced}
                  onDirty={onDirty}
                  onSaveRequest={handleSaveRequest}
                  onEditorReady={onEditorReady}
                  onLiveError={setLiveError}
                />
              ) : (
                <EmptyEditor
                  canEdit={canEdit}
                  firstFile={detail.files.find((file) => file.type === "file") ?? null}
                  onOpen={(file) => void openFile(file)}
                  onCreate={() => setFileDialog({ type: "file", parentId: null })}
                />
              )}

              <footer className="flex h-7 shrink-0 items-center justify-between border-t border-line bg-paper px-3 font-mono text-[11px] text-muted">
                <div className="flex items-center gap-4">
                  <span>{activeFile?.language ?? "plain text"}</span>
                  <span className="hidden sm:inline">{activeFile ? `${activeFile.content.split("\n").length} lines` : ""}</span>
                  <span className="hidden sm:inline">utf-8</span>
                  {saveState === "unsaved" ? <span className="text-[#e3c46a]">unsaved changes</span> : null}
                </div>
                <div className="flex items-center gap-4">
                  {detail.role === "viewer" ? (
                    <span className="text-coral">read only</span>
                  ) : (
                    <span className="hidden sm:inline">{savedAt ? `saved ${timeAgo(savedAt)}` : "saved"}</span>
                  )}
                  <span>
                    {peers.length + 1} {peers.length === 0 ? "person" : "people"}
                  </span>
                </div>
              </footer>
            </div>

            {desktopRailOpen ? (
              <div className="hidden xl:flex">
                <RoomRail
                  role={detail.role}
                  activity={detail.activity}
                  members={detail.members}
                  requests={detail.requests}
                  peers={peers}
                  activeFileId={activeFile?.id ?? null}
                  onOpenFile={(fileId) => {
                    const file = detail.files.find((item) => item.id === fileId);
                    if (file?.type === "file") void openFile(file);
                  }}
                  onResolveRequest={resolveRequest}
                  onRoleChange={changeRole}
                  onRemoveMember={removeMember}
                  workspaceId={workspaceId}
                  currentUserId={currentUser.id}
                  messages={messages}
                  messageTick={messageTick}
                  unreadMessages={unreadMessages}
                  activeFile={activeFile}
                  canEdit={canEdit}
                  onRestored={onRestored}
                  onTalkSeen={handleTalkSeen}
                  onClose={() => setDesktopRailOpen(false)}
                />
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {mobileTreeOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-ink/30 backdrop-blur-[1px]"
            onClick={() => setMobileTreeOpen(false)}
            aria-label="Close file tree"
          />
          <aside className="absolute inset-y-0 left-0 flex w-[286px] flex-col border-r border-ink bg-paper shadow-[8px_0_24px_rgba(22,22,22,0.18)]">
            <div className="flex h-10 items-center justify-between border-b border-line px-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">Workspace files</span>
              <button
                type="button"
                onClick={() => setMobileTreeOpen(false)}
                className="inline-flex size-6 items-center justify-center rounded-[4px] text-muted hover:bg-paper-deep hover:text-ink"
                aria-label="Close files"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
            <FileTree
              files={detail.files}
              activeId={activeFile?.id ?? null}
              canEdit={canEdit}
              onSelect={(file) => void openFile(file)}
              onCreate={(type, parentId) => {
                setMobileTreeOpen(false);
                setFileDialog({ type, parentId });
              }}
              onRename={(file) => {
                setMobileTreeOpen(false);
                setRenameTarget(file);
              }}
              onDelete={(file) => {
                setMobileTreeOpen(false);
                setDeleteTarget(file);
              }}
            />
            <SidebarFooter role={detail.role} memberCount={detail.members.length} />
          </aside>
        </div>
      ) : null}

      {mobileRailOpen ? (
        <div className="fixed inset-0 z-40 xl:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-ink/30 backdrop-blur-[1px]"
            onClick={() => setMobileRailOpen(false)}
            aria-label="Close room panel"
          />
          <div className="absolute inset-y-0 right-0 flex">
            <RoomRail
              role={detail.role}
              activity={detail.activity}
              members={detail.members}
              requests={detail.requests}
              peers={peers}
              activeFileId={activeFile?.id ?? null}
              onOpenFile={(fileId) => {
                const file = detail.files.find((item) => item.id === fileId);
                if (file?.type === "file") {
                  void openFile(file);
                  setMobileRailOpen(false);
                }
              }}
              onResolveRequest={resolveRequest}
              onRoleChange={changeRole}
              onRemoveMember={removeMember}
              workspaceId={workspaceId}
              currentUserId={currentUser.id}
              messages={messages}
              messageTick={messageTick}
              unreadMessages={unreadMessages}
              activeFile={activeFile}
              canEdit={canEdit}
              onRestored={onRestored}
              onTalkSeen={handleTalkSeen}
              onClose={() => setMobileRailOpen(false)}
            />
          </div>
        </div>
      ) : null}

      {fileDialog ? (
        <CreateFileDialog
          key={`${fileDialog.type}-${fileDialog.parentId ?? "root"}`}
          open
          onOpenChange={(open) => {
            if (!open) setFileDialog(null);
          }}
          type={fileDialog.type}
          parentId={fileDialog.parentId}
          files={detail.files}
          workspaceId={workspaceId}
          onCreated={handleCreated}
        />
      ) : null}
      {renameTarget ? (
        <RenameFileDialog
          key={renameTarget.id}
          open
          onOpenChange={(open) => {
            if (!open) setRenameTarget(null);
          }}
          file={renameTarget}
          onRenamed={handleRenamed}
        />
      ) : null}
      {deleteTarget ? (
        <DeleteFileDialog
          key={deleteTarget.id}
          open
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null);
          }}
          file={deleteTarget}
          onDeleted={handleDeleted}
        />
      ) : null}
      {shareOpen ? (
        <ShareDialog
          open
          onOpenChange={setShareOpen}
          workspace={detail.workspace}
          members={detail.members}
          role={detail.role}
        />
      ) : null}
    </div>
  );
}

function ConnectionChip({
  state,
  synced,
  error,
}: {
  state: ConnectionState;
  synced: boolean;
  error: string | null;
}) {
  // Say what is happening in words. A colour-only dot asks the user to learn a
  // legend; the label does the work and the tone reinforces it.
  const label = error
    ? "cannot reach the room"
    : state === "local"
      ? "saved on this device"
      : state === "connected"
        ? synced
          ? "everyone has your text"
          : "sending your last edits"
        : state === "reconnecting"
          ? "reconnecting, keep typing"
          : state === "offline"
            ? "offline, edits are held"
            : "connecting";

  const tone =
    error || state === "offline"
      ? "text-coral"
      : state === "reconnecting" || (state === "connected" && !synced)
        ? "text-[#e3c46a]"
        : state === "connected"
          ? "text-ink-soft"
          : "text-muted";

  return (
    <span
      className={cn("inline-flex items-center gap-2 text-[12px] leading-none", tone)}
      title={error ?? undefined}
      aria-live="polite"
    >
      <span
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          error || state === "offline"
            ? "bg-coral"
            : state === "connected" && synced
              ? "bg-acid"
              : "bg-line-strong",
        )}
      />
      {label}
    </span>
  );
}

function SidebarFooter({ role, memberCount }: { role: WorkspaceRole; memberCount: number }) {
  return (
    <div className="border-t border-line p-3">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
          <Users className="size-3" aria-hidden />
          {memberCount} people
        </span>
        <span className="border border-line-strong px-1.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-soft">
          {role}
        </span>
      </div>
      <p className="mt-2 text-[12px] leading-[1.5] text-muted">
        Everyone in this room reads the same tree and the same cursors.
      </p>
    </div>
  );
}

function EmptyEditor({
  canEdit,
  firstFile,
  onOpen,
  onCreate,
}: {
  canEdit: boolean;
  firstFile: WorkspaceFileSummary | null;
  onOpen: (file: WorkspaceFileSummary) => void;
  onCreate: () => void;
}) {
  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-night px-6">
      <div className="relative max-w-[380px] border border-night-line bg-night-soft p-6 text-center">
        <FolderTree className="mx-auto size-5 text-acid" aria-hidden />
        <h2 className="mt-3 text-[20px] font-medium tracking-[-0.03em] text-paper">Pick a file.</h2>
        <p className="mt-1.5 text-[12px] leading-5 text-[#8b949e]">
          The room is open. Choose something from the tree, or start a new file and invite someone
          to type next to you.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          {firstFile ? (
            <button
              type="button"
              onClick={() => onOpen(firstFile)}
              className="inline-flex h-8 items-center gap-1.5 border border-line-strong px-3 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-soft transition-colors hover:border-acid hover:text-acid"
            >
              <FileCode2 className="size-3" aria-hidden />
              Open {firstFile.name}
            </button>
          ) : null}
          {canEdit ? (
            <button
              type="button"
              onClick={onCreate}
              className="inline-flex h-8 items-center gap-1.5 border border-acid bg-acid px-3 font-mono text-[11px] uppercase tracking-[0.08em] text-ink transition-colors hover:bg-[#d9ff5f]"
            >
              <Plus className="size-3" aria-hidden />
              New file
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function saveLabel(state: SaveState, savedAt: Date | null) {
  if (state === "saving") return "saving";
  if (state === "unsaved") return "unsaved";
  if (state === "error") return "retry";
  if (state === "local") return "saved copy";
  return savedAt ? `saved ${timeAgo(savedAt)}` : "saved";
}

function toSummary(file: WorkspaceFile): WorkspaceFileSummary {
  return {
    id: file.id,
    name: file.name,
    type: file.type,
    parentId: file.parentId,
    language: file.language,
    updatedAt: file.updatedAt,
  };
}
