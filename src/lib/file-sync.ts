import { and, eq, gt, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { fileDocuments, filePresence, files, workspaces } from "@/db/schema";
import { ApiError } from "./api";
import { canEdit } from "./permissions";
import { getFileDetail } from "./workspace-data";
import {
  isValidBase64State,
  mergeClientUpdate,
  seedDocumentFromText,
} from "./yjs-state";

const PRESENCE_TTL_MS = 15_000;
const PRESENCE_PRUNE_MS = 60_000;
const EMPTY_STATE = "";

export type SyncPeer = {
  clientId: string;
  userId: string;
  state: Record<string, unknown>;
};

export async function pullFileSync(input: {
  fileId: string;
  userId: string;
  since: number | null;
  clientId: string | null;
}) {
  const { file, role } = await getFileDetail(input.fileId, input.userId);
  if (file.type !== "file") {
    throw new ApiError(400, "not_a_file", "Only files can be synchronized.");
  }

  const doc = await ensureDocument(input.fileId, file.content);

  const now = Date.now();
  const [peers] = await Promise.all([
    db
      .select({
        clientId: filePresence.clientId,
        userId: filePresence.userId,
        state: filePresence.state,
      })
      .from(filePresence)
      .where(
        and(
          eq(filePresence.fileId, input.fileId),
          gt(filePresence.updatedAt, new Date(now - PRESENCE_TTL_MS)),
          input.clientId ? ne(filePresence.clientId, input.clientId) : undefined,
        ),
      )
      .limit(50),
    Math.random() < 0.03
      ? db
          .delete(filePresence)
          .where(
            and(
              eq(filePresence.fileId, input.fileId),
              lt(filePresence.updatedAt, new Date(now - PRESENCE_PRUNE_MS)),
            ),
          )
          .catch(() => undefined)
      : Promise.resolve(undefined),
  ]);

  const needsState = input.since === null || input.since < doc.version;
  return {
    version: doc.version,
    state: needsState ? doc.state : null,
    updatedAt: doc.updatedAt,
    role,
    peers: peers.flatMap((peer): SyncPeer[] => {
      try {
        const state = JSON.parse(peer.state) as unknown;
        if (!state || typeof state !== "object" || Array.isArray(state)) return [];
        return [{ clientId: peer.clientId, userId: peer.userId, state: state as Record<string, unknown> }];
      } catch {
        return [];
      }
    }),
  };
}

export async function pushFileSync(input: {
  fileId: string;
  actor: { id: string; name: string };
  clientId: string | null;
  update: string | null;
  awareness: Record<string, unknown> | null;
}) {
  const { file, role } = await getFileDetail(input.fileId, input.actor.id);
  if (file.type !== "file") {
    throw new ApiError(400, "not_a_file", "Only files can be synchronized.");
  }
  if (input.update !== null && !canEdit(role)) {
    throw new ApiError(403, "insufficient_role", "Your role does not allow editing.");
  }
  if (input.update !== null && !isValidBase64State(input.update)) {
    throw new ApiError(400, "invalid_update", "That document update is not valid.");
  }
  if (input.clientId !== null && !/^[A-Za-z0-9_-]{1,64}$/.test(input.clientId)) {
    throw new ApiError(400, "invalid_client", "That client id is not valid.");
  }

  const presence =
    input.clientId && input.awareness
      ? sanitizePresence(input.awareness, input.actor)
      : null;

  const result = await db.transaction(async (tx) => {
    await tx
      .insert(fileDocuments)
      .values({ fileId: input.fileId, state: EMPTY_STATE, version: 0 })
      .onConflictDoNothing();

    const [row] = await tx
      .select({ state: fileDocuments.state, version: fileDocuments.version })
      .from(fileDocuments)
      .where(eq(fileDocuments.fileId, input.fileId))
      .limit(1)
      .for("update");
    if (!row) throw new ApiError(404, "file_not_found", "File not found.");

    let state = row.state;
    let version = row.version;
    if (!state) {
      const seeded = seedDocumentFromText(file.content);
      state = seeded.state;
      version = Math.max(version, seeded.version);
      await tx
        .update(fileDocuments)
        .set({ state, version, updatedAt: new Date() })
        .where(eq(fileDocuments.fileId, input.fileId));
    }

    let changed = false;
    let text: string | null = null;
    if (input.update !== null) {
      const merged = mergeClientUpdate(state, input.update);
      if (!merged.valid) {
        throw new ApiError(400, "invalid_update", "That document update could not be applied.");
      }
      if (merged.changed) {
        state = merged.state;
        version += 1;
        changed = true;
        text = merged.text;
        const now = new Date();
        await tx
          .update(fileDocuments)
          .set({ state, version, updatedAt: now })
          .where(eq(fileDocuments.fileId, input.fileId));
        await tx
          .update(files)
          .set({ content: merged.text, updatedAt: now })
          .where(eq(files.id, input.fileId));
        await tx
          .update(workspaces)
          .set({ updatedAt: now })
          .where(eq(workspaces.id, file.workspaceId));
      }
    }

    if (presence && input.clientId) {
      const now = new Date();
      await tx
        .insert(filePresence)
        .values({
          fileId: input.fileId,
          clientId: input.clientId,
          userId: input.actor.id,
          state: presence,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [filePresence.fileId, filePresence.clientId],
          set: { state: presence, userId: input.actor.id, updatedAt: now },
        });
    }

    return { version, state: changed ? state : null, changed, text, updatedAt: new Date() };
  });

  return {
    version: result.version,
    state: result.state,
    changed: result.changed,
    updatedAt: result.updatedAt,
  };
}

async function ensureDocument(fileId: string, content: string) {
  await db
    .insert(fileDocuments)
    .values({ fileId, state: EMPTY_STATE, version: 0 })
    .onConflictDoNothing();
  let [row] = await db
    .select({
      state: fileDocuments.state,
      version: fileDocuments.version,
      updatedAt: fileDocuments.updatedAt,
    })
    .from(fileDocuments)
    .where(eq(fileDocuments.fileId, fileId))
    .limit(1);
  if (!row) throw new ApiError(404, "file_not_found", "File not found.");

  if (!row.state) {
    const seeded = seedDocumentFromText(content);
    await db
      .update(fileDocuments)
      .set({ state: seeded.state, version: Math.max(row.version, seeded.version), updatedAt: new Date() })
      .where(and(eq(fileDocuments.fileId, fileId), eq(fileDocuments.state, EMPTY_STATE)));
    [row] = await db
      .select({
        state: fileDocuments.state,
        version: fileDocuments.version,
        updatedAt: fileDocuments.updatedAt,
      })
      .from(fileDocuments)
      .where(eq(fileDocuments.fileId, fileId))
      .limit(1);
  }
  if (!row) throw new ApiError(404, "file_not_found", "File not found.");
  return row;
}

function sanitizePresence(
  raw: Record<string, unknown>,
  actor: { id: string; name: string },
) {
  const next: Record<string, unknown> = {};
  const rawUser = raw.user;
  if (rawUser && typeof rawUser === "object" && !Array.isArray(rawUser)) {
    const user = rawUser as Record<string, unknown>;
    next.user = {
      id: actor.id,
      name: actor.name,
      ...(typeof user.color === "string" && /^#[0-9a-f]{6}$/i.test(user.color)
        ? { color: user.color }
        : {}),
    };
  }
  if (raw.selection !== undefined) next.selection = raw.selection;
  const serialized = JSON.stringify(next);
  if (serialized.length > 20_000) {
    throw new ApiError(400, "presence_too_large", "Presence payload is too large.");
  }
  return serialized;
}
