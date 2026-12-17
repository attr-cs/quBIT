"use client";

import * as Y from "yjs";

/**
 * HTTPS Yjs transport for Vercel / serverless. No websocket is needed:
 * - GET  /api/files/[id]/sync?since=N&clientId=C&wait=6000 is a long-poll that
 *   the server holds until the document version or remote presence changes.
 * - POST /api/files/[id]/sync pushes merged CRDT updates / presence.
 */
const LONG_POLL_MS = 6_000;
const PUSH_DEBOUNCE_MS = 20;
const REQUEST_TIMEOUT_MS = 20_000;
const RECONNECT_DELAY_MS = 350;
const HEARTBEAT_MS = 4_500;

type SyncPeer = {
  clientId: string;
  userId: string;
  state: Record<string, unknown>;
};

type PullResponse = {
  version: number;
  state: string | null;
  peers: SyncPeer[];
};

type PushResponse = {
  version: number;
  state: string | null;
};

export class HttpAwareness {
  readonly clientID: number;
  private readonly states = new Map<number, Record<string, unknown>>();
  private localState: Record<string, unknown> = {};
  private readonly listeners = new Set<() => void>();
  onLocalChange: (() => void) | null = null;

  constructor(clientID: number) {
    this.clientID = clientID;
    this.states.set(clientID, {});
  }

  getStates() {
    return this.states;
  }

  on(event: "change", handler: () => void) {
    if (event === "change") this.listeners.add(handler);
  }

  off(event: "change", handler: () => void) {
    if (event === "change") this.listeners.delete(handler);
  }

  setLocalStateField(field: string, value: unknown) {
    this.localState = { ...this.localState, [field]: value };
    this.states.set(this.clientID, this.localState);
    this.emit();
    this.onLocalChange?.();
  }

  getLocalState() {
    return this.localState;
  }

  syncRemote(peers: SyncPeer[]) {
    let changed = false;
    const remoteIds = new Set<number>();
    for (const peer of peers) {
      const id = Number(peer.clientId);
      if (Number.isFinite(id) && id !== this.clientID) remoteIds.add(id);
    }
    for (const id of [...this.states.keys()]) {
      if (id === this.clientID) continue;
      if (!remoteIds.has(id)) {
        this.states.delete(id);
        changed = true;
      }
    }
    for (const peer of peers) {
      const id = Number(peer.clientId);
      if (!Number.isFinite(id) || id === this.clientID) continue;
      const existing = this.states.get(id);
      if (!existing || JSON.stringify(existing) !== JSON.stringify(peer.state)) {
        this.states.set(id, peer.state);
        changed = true;
      }
    }
    if (changed) this.emit();
  }

  destroy() {
    this.listeners.clear();
    this.states.clear();
    this.onLocalChange = null;
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }
}

export class HttpSyncProvider {
  readonly awareness: HttpAwareness;
  private readonly doc: Y.Doc;
  private readonly fileId: string;
  private readonly onStatus: (status: "connecting" | "connected" | "reconnecting") => void;
  private readonly onSynced: (synced: boolean) => void;
  private readonly onError: (message: string | null) => void;

  private version = -1;
  private synced = false;
  private connectedOnce = false;
  private destroyed = false;
  private fatal = false;
  private pushing = false;
  private pushAgain = false;
  private initialFailures = 0;
  private errorShown = false;
  private queue: Uint8Array[] = [];
  private pushTimer: number | null = null;
  private retryTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private abort: AbortController | null = null;

  constructor(options: {
    fileId: string;
    document: Y.Doc;
    onStatus: (status: "connecting" | "connected" | "reconnecting") => void;
    onSynced: (synced: boolean) => void;
    onError: (message: string | null) => void;
  }) {
    this.fileId = options.fileId;
    this.doc = options.document;
    this.onStatus = options.onStatus;
    this.onSynced = options.onSynced;
    this.onError = options.onError;
    this.awareness = new HttpAwareness(options.document.clientID);
    this.awareness.onLocalChange = () => this.schedulePush();

    this.doc.on("update", this.handleDocUpdate);
    // Keep this client's presence row fresh while idle so remote cursors do
    // not expire after the 15s server TTL.
    this.heartbeatTimer = window.setInterval(() => {
      if (this.synced) this.schedulePush(0);
    }, HEARTBEAT_MS);
    void this.pullLoop();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.doc.off("update", this.handleDocUpdate);
    if (this.pushTimer) window.clearTimeout(this.pushTimer);
    if (this.retryTimer) window.clearTimeout(this.retryTimer);
    if (this.heartbeatTimer) window.clearInterval(this.heartbeatTimer);
    this.abort?.abort();
    this.abort = null;
    this.queue = [];
    this.awareness.destroy();
  }

  private handleDocUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === this || this.destroyed) return;
    this.queue.push(update);
    this.schedulePush();
  };

  private schedulePush(delay = PUSH_DEBOUNCE_MS) {
    if (this.destroyed || this.pushTimer) return;
    this.pushTimer = window.setTimeout(() => {
      this.pushTimer = null;
      void this.push();
    }, delay);
  }

  private async pullLoop() {
    while (!this.destroyed && !this.fatal) {
      try {
        const wait = this.synced ? LONG_POLL_MS : 0;
        const result = await this.pullOnce(wait);
        if (result === "fatal") return;
        this.initialFailures = 0;
        if (this.errorShown) {
          this.errorShown = false;
          this.onError(null);
        }
        if (!this.synced) await delay(60);
      } catch {
        if (this.destroyed) return;
        if (this.synced) {
          if (this.connectedOnce) {
            this.connectedOnce = false;
            this.onStatus("reconnecting");
          }
          await delay(RECONNECT_DELAY_MS);
        } else {
          this.initialFailures += 1;
          if (this.initialFailures >= 3) {
            this.showError("Could not reach the file sync service. Check your connection and try again.");
          }
          await delay(500);
        }
      }
    }
  }

  private async pullOnce(waitMs: number): Promise<"ok" | "fatal"> {
    const controller = new AbortController();
    this.abort = controller;
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS + waitMs);
    try {
      const query = new URLSearchParams({
        since: String(this.version),
        clientId: String(this.awareness.clientID),
        wait: String(waitMs),
      });
      const response = await fetch(`/api/files/${this.fileId}/sync?${query}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        const message =
          data?.error?.message ??
          (response.status === 401
            ? "Your session has expired. Sign in again to open this file."
            : "The file could not be synchronized.");
        if (response.status === 401 || response.status === 403 || response.status === 404) {
          this.fatal = true;
          this.showError(message);
          return "fatal";
        }
        throw new Error(message);
      }
      const data = (await response.json()) as PullResponse;
      if (this.destroyed) return "ok";
      if (this.errorShown) {
        this.errorShown = false;
        this.onError(null);
      }
      this.applyDocument(data.state, data.version);
      this.awareness.syncRemote(data.peers ?? []);

      if (!this.synced) {
        this.synced = true;
        this.connectedOnce = true;
        this.onStatus("connected");
        this.onSynced(true);
        this.schedulePush(10);
      } else if (!this.connectedOnce) {
        this.connectedOnce = true;
        this.onStatus("connected");
      }
      return "ok";
    } finally {
      window.clearTimeout(timeout);
      if (this.abort === controller) this.abort = null;
    }
  }

  private applyDocument(state: string | null, version: number) {
    if (state) {
      try {
        Y.applyUpdate(this.doc, base64ToBytes(state), this);
      } catch {
        // Ignore a malformed state; the next pull retries with fresh state.
      }
    }
    if (Number.isFinite(version)) this.version = Math.max(this.version, version);
  }

  private showError(message: string) {
    if (this.destroyed || this.errorShown) return;
    this.errorShown = true;
    this.onError(message);
  }

  private async push() {
    if (this.destroyed || !this.synced) return;
    if (this.pushing) {
      this.pushAgain = true;
      return;
    }
    const updates = this.queue;
    this.queue = [];
    const update = updates.length > 0 ? bytesToBase64(Y.mergeUpdates(updates)) : null;
    this.pushing = true;
    this.pushAgain = false;
    try {
      const response = await fetch(`/api/files/${this.fileId}/sync`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          clientId: String(this.awareness.clientID),
          update,
          awareness: this.awareness.getLocalState(),
        }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        if (response.status === 401 || response.status === 403 || response.status === 404) {
          this.showError(data?.error?.message ?? "Your role does not allow editing this file.");
          this.fatal = true;
          return;
        }
        throw new Error(data?.error?.message ?? "push failed");
      }
      const data = (await response.json()) as PushResponse;
      if (this.destroyed) return;
      this.applyDocument(data.state, data.version);
    } catch {
      if (!this.destroyed) {
        if (update !== null) this.queue = [...updates, ...this.queue];
        if (!this.retryTimer) {
          this.retryTimer = window.setTimeout(() => {
            this.retryTimer = null;
            void this.push();
          }, 600);
        }
      }
    } finally {
      this.pushing = false;
      if (!this.destroyed && !this.fatal && (this.pushAgain || this.queue.length > 0)) {
        this.schedulePush(15);
      }
    }
  }
}

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
