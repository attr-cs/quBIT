import { and, asc, count, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activityEvents,
  fileDocuments,
  fileRevisions,
  files,
  joinRequests,
  user,
  workspaceMembers,
  workspaces,
} from "@/db/schema";
import { recordActivity } from "./activity";
import { ApiError } from "./api";
import { canEdit, getMembership, requireMembership, type Role } from "./permissions";
import { broadcastWorkspaceEvent } from "./realtime-broadcast";
import { languageForFile } from "./utils";
import { replaceTextInState, seedDocumentFromText } from "./yjs-state";

export type WorkspaceSummary = {
  id: string;
  name: string;
  visibility: "public" | "private";
  role: Role;
  ownerName: string;
  memberCount: number;
  fileCount: number;
  updatedAt: Date;
};

export type PublicWorkspaceSummary = {
  id: string;
  name: string;
  ownerName: string;
  memberCount: number;
  fileCount: number;
  updatedAt: Date;
  requestStatus: "pending" | "approved" | "rejected" | null;
};

export type WorkspaceMemberView = {
  userId: string;
  name: string;
  email: string;
  role: Role;
  joinedAt: Date;
};

export type FileSummary = {
  id: string;
  name: string;
  type: "file" | "folder";
  parentId: string | null;
  language: string;
  updatedAt: Date;
};

export type ActivityView = {
  id: string;
  type: string;
  actorId: string;
  actorName: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
};

export type JoinRequestView = {
  id: string;
  userId: string;
  name: string;
  email: string;
  message: string | null;
  status: "pending" | "approved" | "rejected";
  createdAt: Date;
};

/**
 * The room's conversation. Stored as activity events so it survives a reload
 * and shows up in the same log as everything else that happens here.
 */
export async function getWorkspaceMessages(workspaceId: string, userId: string) {
  await requireMembership(workspaceId, userId);
  const rows = await db
    .select({
      id: activityEvents.id,
      actorId: activityEvents.actorId,
      actorName: user.name,
      metadata: activityEvents.metadata,
      createdAt: activityEvents.createdAt,
    })
    .from(activityEvents)
    .innerJoin(user, eq(activityEvents.actorId, user.id))
    .where(and(eq(activityEvents.workspaceId, workspaceId), eq(activityEvents.type, "message")))
    .orderBy(desc(activityEvents.createdAt))
    .limit(200);

  return rows
    .map((row) => {
      let body = "";
      try {
        const parsed = JSON.parse(row.metadata) as { body?: unknown };
        if (typeof parsed.body === "string") body = parsed.body;
      } catch {
        body = "";
      }
      return {
        id: row.id,
        actorId: row.actorId,
        actorName: row.actorName,
        body,
        createdAt: row.createdAt,
      };
    })
    .filter((message) => message.body.length > 0)
    .reverse();
}

export async function postWorkspaceMessage(input: {
  workspaceId: string;
  actorId: string;
  body: string;
}) {
  const body = input.body.trim().slice(0, 2000);
  if (!body) throw new ApiError(400, "empty_message", "Write something first.");
  await requireMembership(input.workspaceId, input.actorId);

  const id = crypto.randomUUID();
  await db.insert(activityEvents).values({
    id,
    workspaceId: input.workspaceId,
    actorId: input.actorId,
    type: "message",
    targetType: "workspace",
    targetId: input.workspaceId,
    metadata: JSON.stringify({ body }),
  });
  await broadcastWorkspaceEvent(input.workspaceId, {
    type: "activity",
    kind: "message",
    actorId: input.actorId,
    targetId: input.workspaceId,
    metadata: { id },
  });
  return { id, createdAt: new Date() };
}

export type WorkspaceDetail = {
  workspace: {
    id: string;
    name: string;
    visibility: "public" | "private";
    ownerId: string;
    createdAt: Date;
    updatedAt: Date;
  };
  role: Role;
  members: WorkspaceMemberView[];
  files: FileSummary[];
  activity: ActivityView[];
  requests: JoinRequestView[];
};
export type FileDetail = {
  file: {
    id: string;
    workspaceId: string;
    name: string;
    type: "file" | "folder";
    parentId: string | null;
    language: string;
    content: string;
    updatedAt: Date;
  };
  role: Role;
};

const starterFiles = [
  {
    name: "src",
    type: "folder" as const,
    parentId: null,
    language: "plaintext",
    content: "",
  },
  {
    name: "index.ts",
    type: "file" as const,
    parentId: "__src__",
    language: "typescript",
    content: `type SyncState = "connecting" | "connected" | "reconnecting" | "offline";

export function welcome(name: string): string {
  return \`Welcome to Qubit, \${name}.\`;
}

/**
 * This file is ours.
 *
 * Open the same workspace in a second browser, put your cursor
 * somewhere interesting, and start typing. Both editors converge.
 */
export const room = {
  shared: true,
  cursors: "named",
  state: "connected" as SyncState,
};
`,
  },
  {
    name: "README.md",
    type: "file" as const,
    parentId: null,
    language: "markdown",
    content: `# Your workspace

This is a Qubit room. Everything here is shared with the people you invite.

## Try this

1. Open this workspace in a second browser.
2. Click \`src/index.ts\`.
3. Type in the same file at the same time.
4. Watch the cursors, selections, and presence rail update.

## Roles

- **Owner** — manages the workspace, members, and access.
- **Editor** — creates files and edits code.
- **Viewer** — reads the room without changing it.

Your work is saved to the workspace. Reconnect after a dropped network and the latest shared state is restored.
`,
  },
];

export async function createWorkspace(input: {
  ownerId: string;
  name: string;
  visibility: "public" | "private";
}): Promise<string> {
  const workspaceId = crypto.randomUUID();
  const srcId = crypto.randomUUID();
  const indexId = crypto.randomUUID();
  const readmeId = crypto.randomUUID();

  await db.transaction(async (tx) => {
    await tx.insert(workspaces).values({
      id: workspaceId,
      name: input.name,
      visibility: input.visibility,
      ownerId: input.ownerId,
    });
    await tx.insert(workspaceMembers).values({
      id: crypto.randomUUID(),
      workspaceId,
      userId: input.ownerId,
      role: "owner",
    });
    await tx.insert(files).values(
      starterFiles.map((starter) => ({
        id:
          starter.name === "src"
            ? srcId
            : starter.name === "index.ts"
              ? indexId
              : starter.name === "README.md"
                ? readmeId
                : crypto.randomUUID(),
        workspaceId,
        parentId: starter.parentId === "__src__" ? srcId : starter.parentId,
        name: starter.name,
        type: starter.type,
        language: starter.language,
        content: starter.content,
      })),
    );
    await tx
      .insert(fileDocuments)
      .values([
        { fileId: indexId, state: seedDocumentFromText(starterFiles[1].content).state, version: 1 },
        { fileId: readmeId, state: seedDocumentFromText(starterFiles[2].content).state, version: 1 },
      ])
      .onConflictDoNothing();
  });

  await recordActivity({
    workspaceId,
    actorId: input.ownerId,
    type: "workspace_created",
    targetType: "workspace",
    targetId: workspaceId,
    metadata: { name: input.name },
  });
  await broadcastWorkspaceEvent(workspaceId, {
    type: "activity",
    kind: "workspace_created",
    actorId: input.ownerId,
    metadata: { name: input.name },
  });

  return workspaceId;
}

export async function listWorkspacesForUser(userId: string): Promise<WorkspaceSummary[]> {
  const rows = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      visibility: workspaces.visibility,
      updatedAt: workspaces.updatedAt,
      role: workspaceMembers.role,
      ownerName: user.name,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .innerJoin(user, eq(workspaces.ownerId, user.id))
    .where(eq(workspaceMembers.userId, userId))
    .orderBy(desc(workspaces.updatedAt));

  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const [memberCounts, fileCounts] = await Promise.all([
    db
      .select({ workspaceId: workspaceMembers.workspaceId, value: count() })
      .from(workspaceMembers)
      .where(inArray(workspaceMembers.workspaceId, ids))
      .groupBy(workspaceMembers.workspaceId),
    db
      .select({ workspaceId: files.workspaceId, value: count() })
      .from(files)
      .where(and(inArray(files.workspaceId, ids), eq(files.type, "file")))
      .groupBy(files.workspaceId),
  ]);

  const memberMap = new Map(memberCounts.map((row) => [row.workspaceId, Number(row.value)]));
  const fileMap = new Map(fileCounts.map((row) => [row.workspaceId, Number(row.value)]));

  return rows.map((row) => ({
    ...row,
    memberCount: memberMap.get(row.id) ?? 1,
    fileCount: fileMap.get(row.id) ?? 0,
  }));
}

export async function listPublicWorkspaces(userId: string): Promise<PublicWorkspaceSummary[]> {
  const rows = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      updatedAt: workspaces.updatedAt,
      ownerName: user.name,
    })
    .from(workspaces)
    .innerJoin(user, eq(workspaces.ownerId, user.id))
    .where(and(eq(workspaces.visibility, "public"), ne(workspaces.ownerId, userId)))
    .orderBy(desc(workspaces.updatedAt))
    .limit(8);

  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const [memberships, requests, memberCounts, fileCounts] = await Promise.all([
    db
      .select({ workspaceId: workspaceMembers.workspaceId })
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.userId, userId), inArray(workspaceMembers.workspaceId, ids))),
    db
      .select({ workspaceId: joinRequests.workspaceId, status: joinRequests.status })
      .from(joinRequests)
      .where(and(eq(joinRequests.userId, userId), inArray(joinRequests.workspaceId, ids)))
      .orderBy(desc(joinRequests.createdAt)),
    db
      .select({ workspaceId: workspaceMembers.workspaceId, value: count() })
      .from(workspaceMembers)
      .where(inArray(workspaceMembers.workspaceId, ids))
      .groupBy(workspaceMembers.workspaceId),
    db
      .select({ workspaceId: files.workspaceId, value: count() })
      .from(files)
      .where(and(inArray(files.workspaceId, ids), eq(files.type, "file")))
      .groupBy(files.workspaceId),
  ]);

  const memberSet = new Set(memberships.map((row) => row.workspaceId));
  const requestMap = new Map(requests.map((row) => [row.workspaceId, row.status]));
  const memberMap = new Map(memberCounts.map((row) => [row.workspaceId, Number(row.value)]));
  const fileMap = new Map(fileCounts.map((row) => [row.workspaceId, Number(row.value)]));

  return rows
    .filter((row) => !memberSet.has(row.id))
    .map((row) => ({
      id: row.id,
      name: row.name,
      ownerName: row.ownerName,
      memberCount: memberMap.get(row.id) ?? 1,
      fileCount: fileMap.get(row.id) ?? 0,
      updatedAt: row.updatedAt,
      requestStatus: requestMap.get(row.id) ?? null,
    }));
}

export async function getWorkspaceGate(workspaceId: string, userId: string) {
  const [row] = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      visibility: workspaces.visibility,
      ownerName: user.name,
      updatedAt: workspaces.updatedAt,
      createdAt: workspaces.createdAt,
    })
    .from(workspaces)
    .innerJoin(user, eq(workspaces.ownerId, user.id))
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  if (!row) return null;
  const membership = await getMembership(workspaceId, userId);
  const [memberCount] = await db
    .select({ value: count() })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, workspaceId));
  const [request] = await db
    .select({ id: joinRequests.id, status: joinRequests.status })
    .from(joinRequests)
    .where(and(eq(joinRequests.workspaceId, workspaceId), eq(joinRequests.userId, userId)))
    .orderBy(desc(joinRequests.createdAt))
    .limit(1);
  return {
    workspace: row,
    role: membership?.role ?? null,
    memberCount: Number(memberCount?.value ?? 0),
    request: request ?? null,
  };
}

export async function getWorkspaceDetail(
  workspaceId: string,
  userId: string,
): Promise<WorkspaceDetail> {
  const membership = await requireMembership(workspaceId, userId);
  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  if (!workspace) throw new ApiError(404, "workspace_not_found", "Workspace not found.");

  const [memberRows, fileRows, activityRows, requestRows] = await Promise.all([
    db
      .select({
        userId: user.id,
        name: user.name,
        email: user.email,
        role: workspaceMembers.role,
        joinedAt: workspaceMembers.createdAt,
      })
      .from(workspaceMembers)
      .innerJoin(user, eq(workspaceMembers.userId, user.id))
      .where(eq(workspaceMembers.workspaceId, workspaceId))
      .orderBy(asc(workspaceMembers.createdAt)),
    db
      .select({
        id: files.id,
        name: files.name,
        type: files.type,
        parentId: files.parentId,
        language: files.language,
        updatedAt: files.updatedAt,
      })
      .from(files)
      .where(eq(files.workspaceId, workspaceId))
      .orderBy(asc(files.name)),
    db
      .select({
        id: activityEvents.id,
        type: activityEvents.type,
        actorId: activityEvents.actorId,
        actorName: user.name,
        targetType: activityEvents.targetType,
        targetId: activityEvents.targetId,
        metadata: activityEvents.metadata,
        createdAt: activityEvents.createdAt,
      })
      .from(activityEvents)
      .innerJoin(user, eq(activityEvents.actorId, user.id))
      .where(eq(activityEvents.workspaceId, workspaceId))
      .orderBy(desc(activityEvents.createdAt))
      .limit(30),
    membership.role === "owner"
      ? db
          .select({
            id: joinRequests.id,
            userId: user.id,
            name: user.name,
            email: user.email,
            message: joinRequests.message,
            status: joinRequests.status,
            createdAt: joinRequests.createdAt,
          })
          .from(joinRequests)
          .innerJoin(user, eq(joinRequests.userId, user.id))
          .where(and(eq(joinRequests.workspaceId, workspaceId), eq(joinRequests.status, "pending")))
          .orderBy(asc(joinRequests.createdAt))
      : Promise.resolve([]),
  ]);

  return {
    workspace: {
      id: workspace.id,
      name: workspace.name,
      visibility: workspace.visibility,
      ownerId: workspace.ownerId,
      createdAt: workspace.createdAt,
      updatedAt: workspace.updatedAt,
    },
    role: membership.role,
    members: memberRows,
    files: sortFiles(fileRows),
    activity: activityRows.map((row) => ({
      ...row,
      metadata: parseMetadata(row.metadata),
    })),
    requests: requestRows,
  };
}

export async function getFileDetail(fileId: string, userId: string): Promise<FileDetail> {
  const [row] = await db
    .select({
      file: files,
      role: workspaceMembers.role,
    })
    .from(files)
    .innerJoin(workspaceMembers, eq(workspaceMembers.workspaceId, files.workspaceId))
    .where(and(eq(files.id, fileId), eq(workspaceMembers.userId, userId)))
    .limit(1);
  if (!row) throw new ApiError(404, "file_not_found", "File not found.");

  return {
    file: {
      id: row.file.id,
      workspaceId: row.file.workspaceId,
      name: row.file.name,
      type: row.file.type,
      parentId: row.file.parentId,
      language: row.file.language,
      content: row.file.content,
      updatedAt: row.file.updatedAt,
    },
    role: row.role,
  };
}

export async function createFile(input: {
  workspaceId: string;
  actorId: string;
  name: string;
  type: "file" | "folder";
  parentId: string | null;
}) {
  await requireMembership(input.workspaceId, input.actorId, "editor");
  if (input.parentId) {
    const [parent] = await db
      .select({ id: files.id, type: files.type })
      .from(files)
      .where(and(eq(files.id, input.parentId), eq(files.workspaceId, input.workspaceId)))
      .limit(1);
    if (!parent || parent.type !== "folder") {
      throw new ApiError(400, "invalid_parent", "Choose a folder in this workspace.");
    }
  }
  await assertSiblingName(input.workspaceId, input.parentId, input.name);

  const id = crypto.randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(files).values({
      id,
      workspaceId: input.workspaceId,
      parentId: input.parentId,
      name: input.name,
      type: input.type,
      language: input.type === "file" ? languageForFile(input.name) : "plaintext",
      content: "",
    });
    if (input.type === "file") {
      await tx
        .insert(fileDocuments)
        .values({ fileId: id, state: seedDocumentFromText("").state, version: 1 })
        .onConflictDoNothing();
    }
  });
  await touchWorkspace(input.workspaceId);
  await recordActivity({
    workspaceId: input.workspaceId,
    actorId: input.actorId,
    type: input.type === "folder" ? "folder_created" : "file_created",
    targetType: input.type,
    targetId: id,
    metadata: { name: input.name },
  });
  await broadcastWorkspaceEvent(input.workspaceId, {
    type: "activity",
    kind: input.type === "folder" ? "folder_created" : "file_created",
    actorId: input.actorId,
    targetId: id,
    metadata: { name: input.name },
  });
  return { id };
}

export async function updateFile(input: {
  fileId: string;
  actorId: string;
  name?: string;
  parentId?: string | null;
}) {
  const { file, membership } = await getFileForWrite(input.fileId, input.actorId);
  const nextName = input.name ?? file.name;
  const nextParent = input.parentId === undefined ? file.parentId : input.parentId;

  if (nextParent !== file.parentId) {
    if (file.type === "folder" && nextParent) {
      const descendants = await getDescendantIds(file.workspaceId, file.id);
      if (nextParent === file.id || descendants.includes(nextParent)) {
        throw new ApiError(400, "invalid_move", "A folder cannot move inside itself.");
      }
    }
    if (nextParent) {
      const [parent] = await db
        .select({ id: files.id, type: files.type })
        .from(files)
        .where(and(eq(files.id, nextParent), eq(files.workspaceId, file.workspaceId)))
        .limit(1);
      if (!parent || parent.type !== "folder") {
        throw new ApiError(400, "invalid_parent", "Choose a folder in this workspace.");
      }
    }
    if (file.type === "file" && nextParent === file.id) {
      throw new ApiError(400, "invalid_move", "A file cannot contain itself.");
    }
  }

  if (nextName !== file.name || nextParent !== file.parentId) {
    await assertSiblingName(file.workspaceId, nextParent, nextName, file.id);
  }

  await db
    .update(files)
    .set({
      name: nextName,
      parentId: nextParent,
      language: file.type === "file" ? languageForFile(nextName) : file.language,
      updatedAt: new Date(),
    })
    .where(eq(files.id, file.id));
  await touchWorkspace(file.workspaceId);
  await recordActivity({
    workspaceId: file.workspaceId,
    actorId: input.actorId,
    type: "file_renamed",
    targetType: file.type,
    targetId: file.id,
    metadata: { from: file.name, to: nextName },
  });
  await broadcastWorkspaceEvent(file.workspaceId, {
    type: "activity",
    kind: "file_renamed",
    actorId: input.actorId,
    targetId: file.id,
    metadata: { from: file.name, to: nextName },
  });
  return { ok: true, role: membership.role };
}

export async function deleteFile(fileId: string, actorId: string) {
  const { file, membership } = await getFileForWrite(fileId, actorId);
  const descendants = file.type === "folder" ? await getDescendantIds(file.workspaceId, file.id) : [];
  const ids = [file.id, ...descendants];

  await db.transaction(async (tx) => {
    await tx.delete(fileRevisions).where(inArray(fileRevisions.fileId, ids));
    await tx.delete(fileDocuments).where(inArray(fileDocuments.fileId, ids));
    await tx.delete(files).where(inArray(files.id, ids));
  });
  await touchWorkspace(file.workspaceId);
  await recordActivity({
    workspaceId: file.workspaceId,
    actorId,
    type: "file_deleted",
    targetType: file.type,
    targetId: file.id,
    metadata: { name: file.name, count: ids.length },
  });
  await broadcastWorkspaceEvent(file.workspaceId, {
    type: "activity",
    kind: "file_deleted",
    actorId,
    targetId: file.id,
    metadata: { name: file.name },
  });
  return { ok: true, role: membership.role };
}

export async function saveFile(input: {
  fileId: string;
  actorId: string;
  content: string;
}) {
  const { file, membership } = await getFileForWrite(input.fileId, input.actorId);
  if (file.content === input.content) {
    return { savedAt: file.updatedAt, changed: false };
  }
  const savedAt = new Date();
  await db.transaction(async (tx) => {
    // Keep the shared CRDT snapshot in lockstep with the saved plain text.
    // Otherwise the next realtime open would restore the older snapshot and
    // silently undo this save or a history restore.
    const [existingDoc] = await tx
      .select({ state: fileDocuments.state })
      .from(fileDocuments)
      .where(eq(fileDocuments.fileId, file.id))
      .limit(1)
      .for("update");
    const baseState = existingDoc?.state || seedDocumentFromText(file.content).state;
    const replaced = replaceTextInState(baseState, input.content);
    await tx
      .update(files)
      .set({ content: input.content, updatedAt: savedAt })
      .where(eq(files.id, file.id));
    await tx.insert(fileRevisions).values({
      id: crypto.randomUUID(),
      fileId: file.id,
      actorId: input.actorId,
      content: input.content,
      createdAt: savedAt,
    });
    await tx
      .insert(fileDocuments)
      .values({
        fileId: file.id,
        state: replaced.state,
        version: 1,
        updatedAt: savedAt,
      })
      .onConflictDoUpdate({
        target: fileDocuments.fileId,
        set: {
          state: replaced.state,
          version: sql`${fileDocuments.version} + 1`,
          updatedAt: savedAt,
        },
      });
  });
  await touchWorkspace(file.workspaceId);

  // SQLite rejects OFFSET without LIMIT, which made every save fail after the
  // pruning query. Keeping a bounded window is also clearer than -1.
  const oldRevisions = await db
    .select({ id: fileRevisions.id })
    .from(fileRevisions)
    .where(eq(fileRevisions.fileId, file.id))
    .orderBy(desc(fileRevisions.createdAt))
    .limit(50)
    .offset(50);
  if (oldRevisions.length > 0) {
    await db.delete(fileRevisions).where(inArray(fileRevisions.id, oldRevisions.map((row) => row.id)));
  }

  await recordActivity({
    workspaceId: file.workspaceId,
    actorId: input.actorId,
    type: "file_saved",
    targetType: "file",
    targetId: file.id,
    metadata: { name: file.name },
  });
  await broadcastWorkspaceEvent(file.workspaceId, {
    type: "activity",
    kind: "file_saved",
    actorId: input.actorId,
    targetId: file.id,
    metadata: { name: file.name },
  });
  return { savedAt, changed: true, role: membership.role };
}

/**
 * Saves are already recorded as revisions, so the history exists the moment a
 * file is edited. This reads it back so a bad edit can be undone instead of
 * living forever in the database.
 */
export async function getFileHistory(fileId: string, userId: string) {
  // Viewers may read history; only restoring it requires editor rights.
  await getFileDetail(fileId, userId);
  const rows = await db
    .select({
      id: fileRevisions.id,
      content: fileRevisions.content,
      createdAt: fileRevisions.createdAt,
      actorId: fileRevisions.actorId,
      actorName: user.name,
    })
    .from(fileRevisions)
    .innerJoin(user, eq(fileRevisions.actorId, user.id))
    .where(eq(fileRevisions.fileId, fileId))
    .orderBy(desc(fileRevisions.createdAt))
    .limit(50);

  return rows.map((row) => ({
    id: row.id,
    createdAt: row.createdAt,
    actorName: row.actorName,
    bytes: new TextEncoder().encode(row.content).length,
    lines: row.content.length === 0 ? 0 : row.content.split("\n").length,
  }));
}

export async function getFileRevision(fileId: string, revisionId: string, userId: string) {
  await getFileDetail(fileId, userId);
  const [row] = await db
    .select({ content: fileRevisions.content, createdAt: fileRevisions.createdAt })
    .from(fileRevisions)
    .where(and(eq(fileRevisions.id, revisionId), eq(fileRevisions.fileId, fileId)))
    .limit(1);
  if (!row) throw new ApiError(404, "revision_not_found", "That version is gone.");
  return row;
}

export async function restoreFileRevision(input: {
  fileId: string;
  revisionId: string;
  actorId: string;
}) {
  const revision = await getFileRevision(input.fileId, input.revisionId, input.actorId);
  // saveFile already records the save and broadcasts it, so restoring is one
  // write, not two. A missing change means the file already held this text.
  const result = await saveFile({
    fileId: input.fileId,
    actorId: input.actorId,
    content: revision.content,
  });
  return { ...result, content: revision.content };
}

export async function getWorkspaceMembers(workspaceId: string, userId: string) {
  await requireMembership(workspaceId, userId);
  return db
    .select({
      userId: user.id,
      name: user.name,
      email: user.email,
      role: workspaceMembers.role,
      joinedAt: workspaceMembers.createdAt,
    })
    .from(workspaceMembers)
    .innerJoin(user, eq(workspaceMembers.userId, user.id))
    .where(eq(workspaceMembers.workspaceId, workspaceId))
    .orderBy(asc(workspaceMembers.createdAt));
}

export async function updateMemberRole(input: {
  workspaceId: string;
  actorId: string;
  targetUserId: string;
  role: "editor" | "viewer";
}) {
  const actor = await requireMembership(input.workspaceId, input.actorId, "owner");
  if (input.targetUserId === actor.userId) {
    throw new ApiError(400, "cannot_change_owner", "You cannot change the owner's role.");
  }
  const target = await getMembership(input.workspaceId, input.targetUserId);
  if (!target) throw new ApiError(404, "member_not_found", "That person is not in this workspace.");
  if (target.role === "owner") {
    throw new ApiError(400, "cannot_change_owner", "Transfer of ownership is not available yet.");
  }
  await db
    .update(workspaceMembers)
    .set({ role: input.role })
    .where(eq(workspaceMembers.id, target.id));
  await touchWorkspace(input.workspaceId);
  await recordActivity({
    workspaceId: input.workspaceId,
    actorId: input.actorId,
    type: "role_changed",
    targetType: "member",
    targetId: input.targetUserId,
    metadata: { role: input.role },
  });
  return { ok: true };
}

export async function removeMember(input: {
  workspaceId: string;
  actorId: string;
  targetUserId: string;
}) {
  await requireMembership(input.workspaceId, input.actorId, "owner");
  const target = await getMembership(input.workspaceId, input.targetUserId);
  if (!target) throw new ApiError(404, "member_not_found", "That person is not in this workspace.");
  if (target.role === "owner") {
    throw new ApiError(400, "cannot_remove_owner", "The owner cannot be removed.");
  }
  await db.delete(workspaceMembers).where(eq(workspaceMembers.id, target.id));
  await touchWorkspace(input.workspaceId);
  await recordActivity({
    workspaceId: input.workspaceId,
    actorId: input.actorId,
    type: "member_removed",
    targetType: "member",
    targetId: input.targetUserId,
  });
  return { ok: true };
}

/**
 * Lets someone waiting at the door find out they were let in without a reload.
 * Only reports their own state, never the room's contents.
 */
export async function getJoinState(workspaceId: string, userId: string) {
  const membership = await getMembership(workspaceId, userId);
  if (membership) return { status: "member" as const, role: membership.role };
  const [existing] = await db
    .select({ status: joinRequests.status })
    .from(joinRequests)
    .where(and(eq(joinRequests.workspaceId, workspaceId), eq(joinRequests.userId, userId)))
    .orderBy(desc(joinRequests.createdAt))
    .limit(1);
  return { status: existing?.status ?? "none" };
}

export async function requestAccess(input: {
  workspaceId: string;
  userId: string;
  message?: string;
}) {
  const workspace = await db
    .select({ id: workspaces.id, name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.id, input.workspaceId))
    .limit(1);
  if (!workspace[0]) throw new ApiError(404, "workspace_not_found", "Workspace not found.");
  const membership = await getMembership(input.workspaceId, input.userId);
  if (membership) return { status: "member" as const };

  const [existing] = await db
    .select()
    .from(joinRequests)
    .where(
      and(
        eq(joinRequests.workspaceId, input.workspaceId),
        eq(joinRequests.userId, input.userId),
        eq(joinRequests.status, "pending"),
      ),
    )
    .limit(1);
  if (existing) return { status: "pending" as const };

  await db.insert(joinRequests).values({
    id: crypto.randomUUID(),
    workspaceId: input.workspaceId,
    userId: input.userId,
    status: "pending",
    message: input.message?.trim() || null,
  });
  await recordActivity({
    workspaceId: input.workspaceId,
    actorId: input.userId,
    type: "access_requested",
    targetType: "workspace",
    targetId: input.workspaceId,
    metadata: { name: workspace[0].name },
  });
  await broadcastWorkspaceEvent(input.workspaceId, {
    type: "activity",
    kind: "access_requested",
    actorId: input.userId,
    targetId: input.workspaceId,
  });
  return { status: "pending" as const };
}

export async function resolveJoinRequest(input: {
  workspaceId: string;
  actorId: string;
  requestId: string;
  action: "approve" | "reject";
}) {
  await requireMembership(input.workspaceId, input.actorId, "owner");
  const [request] = await db
    .select()
    .from(joinRequests)
    .where(
      and(
        eq(joinRequests.id, input.requestId),
        eq(joinRequests.workspaceId, input.workspaceId),
      ),
    )
    .limit(1);
  if (!request) throw new ApiError(404, "request_not_found", "That request no longer exists.");
  if (request.status !== "pending") {
    throw new ApiError(409, "request_resolved", "That request was already handled.");
  }

  await db.transaction(async (tx) => {
    await tx
      .update(joinRequests)
      .set({
        status: input.action === "approve" ? "approved" : "rejected",
        resolvedAt: new Date(),
      })
      .where(eq(joinRequests.id, request.id));
    if (input.action === "approve") {
      const existing = await tx
        .select({ id: workspaceMembers.id })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, input.workspaceId),
            eq(workspaceMembers.userId, request.userId),
          ),
        )
        .limit(1);
      if (!existing[0]) {
        await tx.insert(workspaceMembers).values({
          id: crypto.randomUUID(),
          workspaceId: input.workspaceId,
          userId: request.userId,
          role: "editor",
        });
      }
    }
  });
  await touchWorkspace(input.workspaceId);
  await recordActivity({
    workspaceId: input.workspaceId,
    actorId: input.actorId,
    type: input.action === "approve" ? "member_joined" : "access_rejected",
    targetType: "member",
    targetId: request.userId,
  });
  await broadcastWorkspaceEvent(input.workspaceId, {
    type: "activity",
    kind: input.action === "approve" ? "member_joined" : "access_rejected",
    actorId: input.actorId,
    targetId: request.userId,
  });
  return { ok: true };
}

export async function updateWorkspace(input: {
  workspaceId: string;
  actorId: string;
  name?: string;
  visibility?: "public" | "private";
}) {
  await requireMembership(input.workspaceId, input.actorId, "owner");
  await db
    .update(workspaces)
    .set({
      ...(input.name === undefined ? {} : { name: input.name }),
      ...(input.visibility === undefined ? {} : { visibility: input.visibility }),
      updatedAt: new Date(),
    })
    .where(eq(workspaces.id, input.workspaceId));
  await recordActivity({
    workspaceId: input.workspaceId,
    actorId: input.actorId,
    type: "workspace_updated",
    targetType: "workspace",
    targetId: input.workspaceId,
    metadata: {
      ...(input.name === undefined ? {} : { name: input.name }),
      ...(input.visibility === undefined ? {} : { visibility: input.visibility }),
    },
  });
  return { ok: true };
}

export async function deleteWorkspace(workspaceId: string, actorId: string) {
  await requireMembership(workspaceId, actorId, "owner");
  await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
  return { ok: true };
}

export async function getFileForWrite(fileId: string, userId: string) {
  const detail = await getFileDetail(fileId, userId);
  if (!canEdit(detail.role)) {
    throw new ApiError(403, "insufficient_role", "Your role does not allow editing.");
  }
  return { file: detail.file, membership: { role: detail.role } };
}

export async function getRecentActivity(workspaceId: string, userId: string, limit = 50) {
  await requireMembership(workspaceId, userId);
  const rows = await db
    .select({
      id: activityEvents.id,
      type: activityEvents.type,
      actorId: activityEvents.actorId,
      actorName: user.name,
      targetType: activityEvents.targetType,
      targetId: activityEvents.targetId,
      metadata: activityEvents.metadata,
      createdAt: activityEvents.createdAt,
    })
    .from(activityEvents)
    .innerJoin(user, eq(activityEvents.actorId, user.id))
    .where(eq(activityEvents.workspaceId, workspaceId))
    .orderBy(desc(activityEvents.createdAt))
    .limit(limit);
  return rows.map((row) => ({ ...row, metadata: parseMetadata(row.metadata) }));
}

async function touchWorkspace(workspaceId: string) {
  await db.update(workspaces).set({ updatedAt: new Date() }).where(eq(workspaces.id, workspaceId));
}

async function assertSiblingName(
  workspaceId: string,
  parentId: string | null,
  name: string,
  excludeId?: string,
) {
  const conditions = [
    eq(files.workspaceId, workspaceId),
    sql`lower(${files.name}) = lower(${name})`,
  ];
  if (parentId) conditions.push(eq(files.parentId, parentId));
  else conditions.push(isNull(files.parentId));
  if (excludeId) conditions.push(ne(files.id, excludeId));
  const [existing] = await db
    .select({ id: files.id })
    .from(files)
    .where(and(...conditions))
    .limit(1);
  if (existing) {
    throw new ApiError(409, "name_taken", "Something with that name already exists here.");
  }
}

async function getDescendantIds(workspaceId: string, folderId: string): Promise<string[]> {
  const all = await db
    .select({ id: files.id, parentId: files.parentId, type: files.type })
    .from(files)
    .where(eq(files.workspaceId, workspaceId));
  const byParent = new Map<string, typeof all>();
  for (const file of all) {
    if (!file.parentId) continue;
    const list = byParent.get(file.parentId) ?? [];
    list.push(file);
    byParent.set(file.parentId, list);
  }
  const result: string[] = [];
  const stack = [folderId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const child of byParent.get(current) ?? []) {
      result.push(child.id);
      if (child.type === "folder") stack.push(child.id);
    }
  }
  return result;
}

function parseMetadata(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function sortFiles<T extends { type: "file" | "folder"; name: string }>(rows: T[]) {
  return [...rows].sort((a, b) => {
    if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
}
