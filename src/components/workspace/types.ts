export type WorkspaceRole = "owner" | "editor" | "viewer";

export type WorkspaceFileSummary = {
  id: string;
  name: string;
  type: "file" | "folder";
  parentId: string | null;
  language: string;
  updatedAt: string | Date;
};

export type WorkspaceFile = WorkspaceFileSummary & {
  workspaceId: string;
  content: string;
};

export type WorkspaceMember = {
  userId: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  joinedAt: string | Date;
};

export type WorkspaceActivity = {
  id: string;
  type: string;
  actorId: string;
  actorName: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string | Date;
};

export type WorkspaceRequest = {
  id: string;
  userId: string;
  name: string;
  email: string;
  message: string | null;
  status: "pending" | "approved" | "rejected";
  createdAt: string | Date;
};

export type WorkspaceData = {
  workspace: {
    id: string;
    name: string;
    visibility: "public" | "private";
    ownerId: string;
    createdAt: string | Date;
    updatedAt: string | Date;
  };
  role: WorkspaceRole;
  members: WorkspaceMember[];
  files: WorkspaceFileSummary[];
  activity: WorkspaceActivity[];
  requests: WorkspaceRequest[];
};

export type Peer = {
  clientId: number;
  id: string;
  name: string;
  color: string;
  activeFileId?: string;
  activeFileName?: string;
};

export type ConnectionState = "connecting" | "connected" | "reconnecting" | "offline" | "local";

export type SaveState = "saved" | "unsaved" | "saving" | "error" | "local";
