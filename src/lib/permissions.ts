import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { files, workspaceMembers, workspaces } from "@/db/schema";
import { ApiError } from "./api";

export type Role = "owner" | "editor" | "viewer";

const rank: Record<Role, number> = { viewer: 0, editor: 1, owner: 2 };

export function canEdit(role: Role) {
  return role === "owner" || role === "editor";
}

export function atLeast(role: Role, minimum: Role) {
  return rank[role] >= rank[minimum];
}

export async function getMembership(workspaceId: string, userId: string) {
  const [row] = await db
    .select()
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, userId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function requireMembership(
  workspaceId: string,
  userId: string,
  minimum: Role = "viewer",
) {
  const membership = await getMembership(workspaceId, userId);
  if (!membership) {
    throw new ApiError(403, "not_a_member", "You do not have access to this workspace.");
  }
  if (!atLeast(membership.role, minimum)) {
    throw new ApiError(403, "insufficient_role", "Your role does not allow this action.");
  }
  return membership;
}

export async function getWorkspaceForUser(workspaceId: string, userId: string) {
  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  if (!workspace) throw new ApiError(404, "workspace_not_found", "Workspace not found.");
  const membership = await requireMembership(workspaceId, userId);
  return { workspace, membership };
}

export async function getFileForUser(fileId: string, userId: string) {
  const [file] = await db.select().from(files).where(eq(files.id, fileId)).limit(1);
  if (!file) throw new ApiError(404, "file_not_found", "File not found.");
  const membership = await requireMembership(file.workspaceId, userId);
  return { file, membership };
}
