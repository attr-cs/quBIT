"use client";

import * as Y from "yjs";

const POLL_MS = 650;
const PUSH_DEBOUNCE_MS = 60;
const REQUEST_TIMEOUT_MS = 12_000;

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

/**
 * HTTPS Yjs transport for Vercel. It mirrors the small slice of
 * HocuspocusProvider that EditorPane needs (document updates, synced status,
 * awareness) by polling the database-backed `/api/files/[id]/sync` endpoint.
 * No websocket or external realtime host is required, so it works behind
 * networks that block non-HTTPS ports.
 */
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
  private fetching = false;
  private pushing = false;
  private pushAgain = false;
  private initialFailures = 0;
  private errorShown = false;
  private queue: Uint8Array[] = [];
  private pollTimer: number | null = null;
  private pushTimer: number | null = null;
  private retryTimer: number | null = null;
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
    void this.pull();
    this.pollTimer = window.setInterval(() => void this.pull(), POLL_MS);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.doc.off("update", this.handleDocUpdate);
    if (this.pollTimer) window.clearInterval(this.pollTimer);
    if (this.pushTimer) window.clearTimeout(this.pushTimer);
    if (this.retryTimer) window.clearTimeout(this.retryTimer);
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

  private async pull() {
    if (this.destroyed || this.fetching) return;
    this.fetching = true;
    const controller = new AbortController();
    this.abort = controller;
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const query = new URLSearchParams({
        since: String(this.version),
        clientId: String(this.awareness.clientID),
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
        this.handlePullFailure(message, response.status === 401 || response.status === 403 || response.status === 404);
        return;
      }
      const data = (await response.json()) as PullResponse;
      if (this.destroyed) return;
      this.initialFailures = 0;
      if (this.errorShown) {
        this.errorShown = false;
        this.onError(null);
      }
      if (data.state) {
        try {
          Y.applyUpdate(this.doc, base64ToBytes(data.state), this);
        } catch {
          // Ignore a malformed state; the next poll retries with fresh state.
        }
      }
      this.version = Math.max(this.version, data.version);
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
    } catch {
      if (!this.destroyed) {
        if (this.synced) {
          this.connectedOnce = false;
          this.onStatus("reconnecting");
        } else {
          this.initialFailures += 1;
          if (this.initialFailures >= 3) {
            this.handlePullFailure("Could not reach the file sync service. Check your connection and try again.", false);
          }
        }
      }
    } finally {
      window.clearTimeout(timeout);
      if (this.abort === controller) this.abort = null;
      this.fetching = false;
    }
  }

  private handlePullFailure(message: string, fatal: boolean) {
    if (this.destroyed) return;
    if (this.synced && !fatal) {
      this.connectedOnce = false;
      this.onStatus("reconnecting");
      return;
    }
    if (fatal || this.initialFailures >= 3) {
      if (!this.errorShown) {
        this.errorShown = true;
        this.onError(message);
      }
      if (fatal) {
        if (this.pollTimer) window.clearInterval(this.pollTimer);
        this.pollTimer = null;
      }
    }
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
    if (update === null) {
      // Awareness-only pushes are still useful for cursors, so continue.
    }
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
      if (!response.ok) throw new Error("push failed");
      const data = (await response.json()) as PushResponse;
      if (this.destroyed) return;
      if (data.state) {
        try {
          Y.applyUpdate(this.doc, base64ToBytes(data.state), this);
        } catch {
          // Next pull will retry with a full state.
        }
        this.version = Math.max(this.version, data.version);
      }
    } catch {
      if (!this.destroyed) {
        if (updates.length > 0) this.queue = [...updates, ...this.queue];
        if (!this.retryTimer) {
          this.retryTimer = window.setTimeout(() => {
            this.retryTimer = null;
            void this.push();
          }, 1500);
        }
      }
    } finally {
      this.pushing = false;
      if (!this.destroyed && (this.pushAgain || this.queue.length > 0)) {
        this.schedulePush(40);
      }
    }
  }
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
