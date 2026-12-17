import { assertSameOrigin, handleApiError, json, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { updateWorkspaceSchema } from "@/lib/validation";
import {
  deleteWorkspace,
  getWorkspaceDetail,
  updateWorkspace,
} from "@/lib/workspace-data";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser(request);
    const { id } = await params;
    return json(await getWorkspaceDetail(id, user.id));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await params;
    const input = updateWorkspaceSchema.parse(await readJson(request));
    return json(await updateWorkspace({ workspaceId: id, actorId: user.id, ...input }));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await params;
    return json(await deleteWorkspace(id, user.id));
  } catch (error) {
    return handleApiError(error);
  }
}
