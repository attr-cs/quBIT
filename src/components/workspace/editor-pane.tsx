"use client";

import Editor, { type BeforeMount, type OnMount, loader } from "@monaco-editor/react";
import { HocuspocusProvider } from "@hocuspocus/provider";
import type { editor as MonacoEditor } from "monaco-editor";
import { useCallback, useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { CloudCog, Loader2, RefreshCw, WifiOff } from "lucide-react";
import { useValueRef } from "@/hooks/use-stable-callback";
import { colorForId } from "@/lib/utils";
import { HttpSyncProvider } from "./http-sync";
import { MonacoYBinding } from "./monaco-binding";
import { resolveRealtimeUrl } from "./realtime-url";
import type { ConnectionState, WorkspaceFile, WorkspaceRole } from "./types";

// Monaco ships every language and worker inside the package. Serving that copy
// from our own origin removes a public CDN from the critical path, so the
// editor opens on a cold cache, a hotel wifi, or a blocked network.
loader.config({ paths: { vs: "/monaco/vs" } });

// Local dev runs the Hocuspocus websocket service and sets this; Vercel leaves
// it empty so the HTTPS long-poll transport is used. A loopback URL that leaked
// into a deployed build is ignored by resolveRealtimeUrl().

type Transport = "ws" | "http" | "local";

type LiveAwareness = {
  clientID: number;
  getStates(): Map<number, Record<string, unknown>>;
  on(event: "change", handler: () => void): void;
  off(event: "change", handler: () => void): void;
  setLocalStateField(field: string, value: unknown): void;
};

type LiveProvider = {
  destroy(): void;
  awareness: LiveAwareness | null;
};

export function EditorPane({
  file,
  role,
  user,
  tokenFactory,
  onConnectionChange,
  onSyncedChange,
  onDirty,
  onSaveRequest,
  onEditorReady,
  onLiveError,
}: {
  file: WorkspaceFile;
  role: WorkspaceRole;
  user: { id: string; name: string };
  tokenFactory: () => Promise<string>;
  onConnectionChange: (state: ConnectionState) => void;
  onSyncedChange: (synced: boolean) => void;
  onDirty: () => void;
  onSaveRequest: (content: string) => void;
  onEditorReady: (editor: MonacoEditor.IStandaloneCodeEditor) => void;
  onLiveError?: (message: string | null) => void;
}) {
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const providerRef = useRef<LiveProvider | null>(null);
  const docRef = useRef<Y.Doc | null>(null);
  const bindingRef = useRef<MonacoYBinding | null>(null);
  const hasSyncedRef = useRef(false);
  const handlersRef = useValueRef({
    onConnectionChange,
    onSyncedChange,
    onDirty,
    onSaveRequest,
    onEditorReady,
    onLiveError,
  });

  const realtimeUrl = resolveRealtimeUrl();
  const [transport, setTransport] = useState<Transport>(() =>
    resolveRealtimeUrl() ? "ws" : "http",
  );
  const [status, setStatus] = useState<ConnectionState>("connecting");
  const [synced, setSynced] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attachBinding = useCallback(() => {
    const editor = editorRef.current;
    const doc = docRef.current;
    const provider = providerRef.current;
    if (!editor || !doc || !provider?.awareness || bindingRef.current || !hasSyncedRef.current) {
      return;
    }
    const model = editor.getModel();
    if (!model) return;
    bindingRef.current = new MonacoYBinding(
      doc.getText("monaco"),
      model,
      editor,
      provider.awareness,
    );
  }, []);

  useEffect(() => {
    if (transport === "local") return;

    bindingRef.current?.destroy();
    bindingRef.current = null;
    hasSyncedRef.current = false;
    handlersRef.current.onConnectionChange("connecting");
    // Resetting the transient connection UI is the purpose of this effect: the
    // transport or file changed, so the previous status no longer applies.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStatus("connecting");
    setSynced(false);
    setError(null);
    handlersRef.current.onLiveError?.(null);

    const doc = new Y.Doc();
    docRef.current = doc;
    let provider: LiveProvider | null = null;
    let socketTimer: number | null = null;

    const markSynced = (state: boolean) => {
      setSynced(state);
      if (state) {
        hasSyncedRef.current = true;
        if (socketTimer) {
          window.clearTimeout(socketTimer);
          socketTimer = null;
        }
        attachBinding();
      }
      handlersRef.current.onSyncedChange(state);
    };

    const fail = (message: string) => {
      setError(message);
      handlersRef.current.onLiveError?.(message);
    };

    const applyUser = (awareness: LiveAwareness | null | undefined) => {
      awareness?.setLocalStateField("user", {
        id: user.id,
        name: user.name,
        color: colorForId(user.id),
        colorLight: `${colorForId(user.id)}33`,
      });
    };

    if (transport === "ws" && realtimeUrl) {
      const hp = new HocuspocusProvider({
        url: realtimeUrl,
        name: `file:${file.id}`,
        document: doc,
        token: tokenFactory,
        onStatus: ({ status: socketStatus }) => {
          const next: ConnectionState =
            socketStatus === "connected"
              ? "connected"
              : hasSyncedRef.current
                ? "reconnecting"
                : "connecting";
          setStatus(next);
          handlersRef.current.onConnectionChange(next);
        },
        onSynced: ({ state }) => {
          if (state) markSynced(true);
        },
        onAuthenticationFailed: ({ reason }) => {
          fail(
            reason === "permission-denied"
              ? "You no longer have access to this file."
              : "The connection could not be authenticated.",
          );
        },
        onStateless: () => undefined,
      });
      provider = hp as unknown as LiveProvider;
      applyUser(provider.awareness);
      providerRef.current = provider;
      attachBinding();

      // A blocked port or a forgotten realtime process should not leave the
      // editor spinning forever. Offer the HTTPS transport after a short wait.
      socketTimer = window.setTimeout(() => {
        if (!hasSyncedRef.current) {
          fail("The live socket did not answer. Switch to HTTPS sync or use the saved copy.");
        }
      }, 7000);
    } else {
      const http = new HttpSyncProvider({
        fileId: file.id,
        document: doc,
        onStatus: (next) => {
          setStatus(next);
          handlersRef.current.onConnectionChange(next);
        },
        onSynced: (state) => markSynced(state),
        onError: (message) => {
          setError(message);
          handlersRef.current.onLiveError?.(message);
        },
      });
      provider = http as LiveProvider;
      applyUser(provider.awareness);
      providerRef.current = provider;
    }

    return () => {
      if (socketTimer) window.clearTimeout(socketTimer);
      bindingRef.current?.destroy();
      bindingRef.current = null;
      providerRef.current = null;
      provider?.destroy();
      doc.destroy();
      if (docRef.current === doc) docRef.current = null;
    };
  }, [transport, realtimeUrl, file.id, user.id, user.name, tokenFactory, attachBinding, handlersRef]);

  useEffect(() => {
    editorRef.current?.updateOptions({ readOnly: role === "viewer", domReadOnly: role === "viewer" });
  }, [role]);

  const setTheme: BeforeMount = useCallback((monaco) => {
    monaco.editor.defineTheme("qubit-night", {
      base: "vs-dark",
      inherit: true,
      rules: [
        { token: "comment", foreground: "6b7565", fontStyle: "italic" },
        { token: "keyword", foreground: "ff8a70" },
        { token: "string", foreground: "b9d98f" },
        { token: "number", foreground: "f5c84c" },
        { token: "type", foreground: "8ecbff" },
        { token: "function", foreground: "d9b8ff" },
        { token: "variable", foreground: "d6dde6" },
      ],
      colors: {
        "editor.background": "#0D1117",
        "editor.foreground": "#C9D1D9",
        "editorLineNumber.foreground": "#3D4652",
        "editorLineNumber.activeForeground": "#8B949E",
        "editor.selectionBackground": "#274A78",
        "editor.inactiveSelectionBackground": "#1D2D42",
        "editor.lineHighlightBackground": "#141A21",
        "editorCursor.foreground": "#D8FF3E",
        "editorIndentGuide.background1": "#1C232C",
        "editorIndentGuide.activeBackground1": "#35404D",
        "editorWidget.background": "#161C24",
        "editorWidget.border": "#28303A",
        "editorSuggestWidget.background": "#161C24",
        "editorSuggestWidget.border": "#28303A",
        "editorSuggestWidget.selectedBackground": "#22352C",
        "scrollbarSlider.background": "#28303A88",
        "scrollbarSlider.hoverBackground": "#3A4552AA",
        "minimap.background": "#0D1117",
      },
    });
  }, []);

  const onMount: OnMount = useCallback(
    (editor, monaco) => {
      editorRef.current = editor;
      handlersRef.current.onEditorReady(editor);
      attachBinding();
      editor.updateOptions({ readOnly: role === "viewer", domReadOnly: role === "viewer" });
      editor.addCommand(
        monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS,
        () => handlersRef.current.onSaveRequest(editor.getValue()),
      );
    },
    [attachBinding, handlersRef, role],
  );

  function useSavedCopy() {
    providerRef.current?.destroy();
    providerRef.current = null;
    bindingRef.current?.destroy();
    bindingRef.current = null;
    setTransport("local");
    editorRef.current?.setValue(file.content);
    setStatus("local");
    setSynced(true);
    setError(null);
    handlersRef.current.onConnectionChange("local");
    handlersRef.current.onSyncedChange(true);
    handlersRef.current.onLiveError?.(null);
  }

  function switchToHttp() {
    setError(null);
    setTransport("http");
    handlersRef.current.onLiveError?.(null);
  }

  const showOverlay = status !== "local" && (!synced || Boolean(error));
  const isReconnecting = status === "reconnecting";

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden bg-night">
      <div
        className={`absolute inset-0 transition-opacity duration-200 ${
          synced || status === "local" ? "opacity-100" : "opacity-0"
        }`}
      >
        <Editor
          key={file.id}
          path={`qubit:///${file.id}/${file.name}`}
          defaultLanguage={file.language}
          defaultValue={file.content}
          theme="qubit-night"
          beforeMount={setTheme}
          onMount={onMount}
          onChange={() => handlersRef.current.onDirty()}
          loading={
            <div className="flex h-full items-center justify-center bg-night text-[#8b949e]">
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
              <span className="font-mono text-[11px] uppercase tracking-[0.12em]">Loading editor</span>
            </div>
          }
          options={{
            automaticLayout: true,
            fontFamily: '"JetBrains Mono", "SFMono-Regular", Consolas, monospace',
            fontSize: 13,
            lineHeight: 22,
            fontLigatures: true,
            minimap: { enabled: false },
            padding: { top: 18, bottom: 18 },
            scrollBeyondLastLine: false,
            smoothScrolling: true,
            cursorBlinking: "smooth",
            cursorSmoothCaretAnimation: "on",
            renderLineHighlight: "all",
            renderWhitespace: "selection",
            tabSize: 2,
            insertSpaces: true,
            detectIndentation: true,
            autoIndent: "full",
            formatOnType: true,
            formatOnPaste: true,
            autoClosingBrackets: "languageDefined",
            autoClosingQuotes: "languageDefined",
            autoSurround: "languageDefined",
            suggestOnTriggerCharacters: true,
            acceptSuggestionOnEnter: "smart",
            tabCompletion: "on",
            quickSuggestions: { other: true, comments: false, strings: false },
            parameterHints: { enabled: true },
            snippetSuggestions: "inline",
            wordBasedSuggestions: "matchingDocuments",
            links: true,
            colorDecorators: true,
            mouseWheelZoom: true,
            multiCursorModifier: "alt",
            unicodeHighlight: { ambiguousCharacters: false },
            wordWrap: "off",
            bracketPairColorization: { enabled: true },
            guides: { bracketPairs: true, indentation: true },
            stickyScroll: { enabled: false },
            overviewRulerBorder: false,
            hideCursorInOverviewRuler: true,
            scrollbar: { verticalScrollbarSize: 9, horizontalScrollbarSize: 9 },
            readOnly: role === "viewer",
            domReadOnly: role === "viewer",
            ariaLabel: role === "viewer" ? "Read-only collaborative code editor" : "Collaborative code editor",
          }}
        />
      </div>

      {showOverlay ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-night/95 px-6">
          <div className="w-full max-w-[380px] border border-night-line bg-night-soft p-5">
            {error ? (
              <>
                <div className="flex items-center gap-2 text-coral">
                  <WifiOff className="size-4" aria-hidden />
                  <p className="font-mono text-[11px] uppercase tracking-[0.12em]">This file did not open</p>
                </div>
                <p className="mt-3 text-[13px] leading-6 text-[#c9d1d9]">{error}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {transport === "ws" ? (
                    <button
                      type="button"
                      onClick={switchToHttp}
                      className="inline-flex items-center gap-1.5 border border-[#d8ff3e] bg-[#d8ff3e] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#0c0f0d] transition-colors hover:bg-[#e6ff7a]"
                    >
                      <CloudCog className="size-3" aria-hidden />
                      Use HTTPS sync
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={useSavedCopy}
                    className="border border-[#3a4552] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#c9d1d9] transition-colors hover:border-[#d8ff3e] hover:text-[#d8ff3e]"
                  >
                    Use saved copy
                  </button>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="inline-flex items-center gap-1.5 border border-[#3a4552] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#c9d1d9] transition-colors hover:border-[#d8ff3e] hover:text-[#d8ff3e]"
                  >
                    <RefreshCw className="size-3" aria-hidden />
                    Reload
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-[#d8ff3e]">
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  <p className="font-mono text-[11px] uppercase tracking-[0.12em]">
                    {isReconnecting ? "Reconnecting to the room" : "Opening the file"}
                  </p>
                </div>
                <p className="mt-3 text-[13px] leading-6 text-[#8b949e]">
                  {isReconnecting
                    ? "The connection dropped. Your local edits are held in the CRDT and will merge when the room returns."
                    : "Loading the shared document and its latest cursor positions."}
                </p>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
