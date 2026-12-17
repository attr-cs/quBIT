import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccessGate } from "@/components/workspace/access-gate";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { requireUser } from "@/lib/session";
import {
  getFileDetail,
  getWorkspaceDetail,
  getWorkspaceGate,
  getWorkspaceMessages,
} from "@/lib/workspace-data";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ file?: string | string[] }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const session = await requireUser();
  const { id } = await params;
  const gate = await getWorkspaceGate(id, session.user.id);
  return { title: gate?.workspace.name ?? "Workspace" };
}

export default async function WorkspacePage({ params, searchParams }: PageProps) {
  const session = await requireUser();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const gate = await getWorkspaceGate(id, session.user.id);
  if (!gate) notFound();

  if (!gate.role) {
    return (
      <AccessGate
        workspace={{
          id: gate.workspace.id,
          name: gate.workspace.name,
          visibility: gate.workspace.visibility,
          ownerName: gate.workspace.ownerName,
          memberCount: gate.memberCount,
          updatedAt: gate.workspace.updatedAt,
        }}
        request={gate.request}
        signedInName={session.user.name}
      />
    );
  }

  const detail = await getWorkspaceDetail(id, session.user.id);
  const messages = await getWorkspaceMessages(id, session.user.id);
  const requestedId = typeof query.file === "string" ? query.file : null;
  const requestedFile = requestedId
    ? detail.files.find((file) => file.id === requestedId && file.type === "file")
    : null;
  const firstFile = requestedFile ?? detail.files.find((file) => file.type === "file");
  const initialFile = firstFile ? await getFileDetail(firstFile.id, session.user.id) : null;

  return (
    <WorkspaceShell
      initialDetail={detail}
      initialFile={initialFile?.file ?? null}
      initialMessages={messages}
      currentUser={{
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
      }}
    />
  );
}
