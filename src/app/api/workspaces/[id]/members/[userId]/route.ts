import { assertSameOrigin, handleApiError, json, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { updateMemberSchema } from "@/lib/validation";
import { removeMember, updateMemberRole } from "@/lib/workspace-data";

type Context = { params: Promise<{ id: string; userId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id, userId } = await params;
    const input = updateMemberSchema.parse(await readJson(request));
    return json(
      await updateMemberRole({
        workspaceId: id,
        actorId: user.id,
        targetUserId: userId,
        role: input.role,
      }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id, userId } = await params;
    return json(
      await removeMember({
        workspaceId: id,
        actorId: user.id,
        targetUserId: userId,
      }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
