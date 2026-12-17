import "./env";
import type { ServerResponse } from "node:http";
import { and, eq, sql } from "drizzle-orm";
import { jwtVerify } from "jose";
import { Server } from "@hocuspocus/server";
import * as Y from "yjs";
import { createDatabase } from "../src/db/index";
import {
  fileDocuments,
  files,
  workspaceMembers,
  workspaces,
} from "../src/db/schema";

type RealtimeContext = {
  userId: string;
  name: string;
  workspaceId: string;
  role: "owner" | "editor" | "viewer";
  documentName: string;
};

const port = Number(process.env.REALTIME_PORT ?? process.env.PORT ?? 1234);
const secret = process.env.REALTIME_SECRET;
const INTERNAL_PATH = "/internal/broadcast";
const db = createDatabase();

if (!secret) {
  throw new Error("REALTIME_SECRET is required to start the realtime service.");
}

const secretBytes = new TextEncoder().encode(secret);
const TEXT_NAME = "monaco";

const server: Server<RealtimeContext> = new Server<RealtimeContext>({
  port,
  // Node binds IPv6-only hostnames as ::1 and IPv4-only addresses as 0.0.0.0.
  // Binding both is what lets a browser reach ws://localhost on machines that
  // resolve localhost to ::1 first, which is the default on Windows and macOS.
  address: "::",
  debounce: 2000,
  maxDebounce: 10_000,
  unloadImmediately: false,
  maxUnauthenticatedQueueSize: 64 * 1024,
  maxPendingDocuments: 2,

  async onAuthenticate({ token, documentName, connectionConfig }) {
    const context = await authenticate(token, documentName);
    connectionConfig.readOnly = context.role === "viewer";
    return context;
  },

  async onTokenSync({ token, documentName, connection }) {
    const context = await authenticate(token, documentName);
    connection.readOnly = context.role === "viewer";
    return context;
  },

  async onLoadDocument({ document, documentName }) {
    const fileId = parseFileId(documentName);
    if (!fileId) return;

    const [stored] = await db
      .select({ state: fileDocuments.state })
      .from(fileDocuments)
      .where(eq(fileDocuments.fileId, fileId))
      .limit(1);

    if (stored?.state) {
      try {
        Y.applyUpdate(document, Buffer.from(stored.state, "base64"));
        return;
      } catch {
        // A corrupt snapshot should not make the file unopenable. Fall through
        // to the plain-text seed and let the next store replace it.
      }
    }

    const [row] = await db
      .select({ content: files.content })
      .from(files)
      .where(eq(files.id, fileId))
      .limit(1);
    if (row?.content) {
      document.getText(TEXT_NAME).insert(0, row.content);
    }
  },

  async onStoreDocument({ document, documentName }) {
    const fileId = parseFileId(documentName);
    if (!fileId) return;

    const state = Buffer.from(Y.encodeStateAsUpdate(document)).toString("base64");
    const content = document.getText(TEXT_NAME).toString();
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx
        .insert(fileDocuments)
        .values({ fileId, state, updatedAt: now })
        .onConflictDoUpdate({
          target: fileDocuments.fileId,
          set: { state, updatedAt: now, version: sql`${fileDocuments.version} + 1` },
        });
      await tx.update(files).set({ content, updatedAt: now }).where(eq(files.id, fileId));
    });
  },

  async onRequest({ request, response }) {
    // Hocuspocus answers every request that reaches here with a 200 greeting,
    // so our own routes must only complete the reply and let the hook defer
    // the default response. Writing headers twice crashes the process.
    const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);

    if (request.method === "GET" && url.pathname === "/health") {
      sendJson(response, 200, {
        ok: true,
        service: "qubit-realtime",
        documents: server.hocuspocus.getDocumentsCount(),
        connections: server.hocuspocus.getConnectionsCount(),
      });
      return replyHandled();
    }

    if (url.pathname === INTERNAL_PATH) {
      if (request.method !== "POST") {
        sendJson(response, 405, { error: "method_not_allowed" });
        return replyHandled();
      }
      if (request.headers["x-realtime-secret"] !== secret) {
        sendJson(response, 401, { error: "unauthorized" });
        return replyHandled();
      }
      const body = await readBody(request);
      if (body === null) {
        sendJson(response, 413, { error: "payload_too_large" });
        return replyHandled();
      }
      let parsed: { document?: unknown; payload?: unknown };
      try {
        parsed = JSON.parse(body) as typeof parsed;
      } catch {
        sendJson(response, 400, { error: "invalid_json" });
        return replyHandled();
      }
      if (
        typeof parsed.document !== "string" ||
        !parsed.document.startsWith("workspace:") ||
        parsed.payload === undefined ||
        parsed.payload === null ||
        typeof parsed.payload !== "object"
      ) {
        sendJson(response, 400, { error: "invalid_payload" });
        return replyHandled();
      }
      const doc = server.hocuspocus.documents.get(parsed.document);
      if (doc) doc.broadcastStateless(JSON.stringify(parsed.payload));
      sendJson(response, 202, { delivered: Boolean(doc) });
      return replyHandled();
    }

    if (url.pathname.startsWith("/internal/")) {
      sendJson(response, 404, { error: "not_found" });
      return replyHandled();
    }

    // WebSocket upgrade requests arrive here byte-for-byte unchanged. Any
    // reply we write desynchronises that handshake, and Hocuspocus answers
    // every remaining request itself, so defer without touching the stream.
    return replyHandled(false);
  },
});

async function authenticate(token: string, documentName: string): Promise<RealtimeContext> {
  if (!token) throw new Error("Missing realtime token.");

  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(token, secretBytes, { algorithms: ["HS256"] });
    payload = verified.payload;
  } catch {
    throw new Error("Invalid or expired realtime token.");
  }

  const userId = typeof payload.sub === "string" ? payload.sub : null;
  const workspaceId = typeof payload.workspaceId === "string" ? payload.workspaceId : null;
  const name = typeof payload.name === "string" ? payload.name : "Someone";
  if (!userId || !workspaceId) throw new Error("Realtime token is missing identity.");

  const targetWorkspace = parseWorkspaceId(documentName);
  if (targetWorkspace && targetWorkspace !== workspaceId) {
    throw new Error("This token belongs to a different workspace.");
  }

  const [membership] = await db
    .select({ role: workspaceMembers.role })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, userId),
      ),
    )
    .limit(1);
  if (!membership) throw new Error("You are not a member of this workspace.");

  const [workspace] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  if (!workspace) throw new Error("Workspace not found.");

  const fileId = parseFileId(documentName);
  if (fileId) {
    const [file] = await db
      .select({ workspaceId: files.workspaceId })
      .from(files)
      .where(eq(files.id, fileId))
      .limit(1);
    if (!file || file.workspaceId !== workspaceId) {
      throw new Error("This file does not belong to the workspace.");
    }
  } else if (!targetWorkspace) {
    throw new Error("Unknown document namespace.");
  }

  return {
    userId,
    name,
    workspaceId,
    role: membership.role,
    documentName,
  };
}

/**
 * Ends the reply. Passing `false` rejects with an empty error so Hocuspocus
 * skips its own default response without logging a failure.
 */
function replyHandled(written = true): Promise<void> {
  return Promise.reject(written ? "" : undefined);
}

function sendJson(response: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(payload),
    "cache-control": "no-store",
  });
  response.end(payload);
}

function parseWorkspaceId(documentName: string) {
  return documentName.startsWith("workspace:") ? documentName.slice("workspace:".length) : null;
}

function parseFileId(documentName: string) {
  return documentName.startsWith("file:") ? documentName.slice("file:".length) : null;
}

async function readBody(request: import("node:http").IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 512 * 1024) return null;
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

server.listen(port).then(() => {
  console.log(`[realtime] listening on ws://${process.env.REALTIME_BIND ?? "::"}:${port}`);
});

const shutdown = async () => {
  console.log("[realtime] shutting down");
  await server.destroy();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
