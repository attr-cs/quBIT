import { assertSameOrigin, handleApiError, json, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { resolveRequestSchema } from "@/lib/validation";
import { resolveJoinRequest } from "@/lib/workspace-data";

type Context = { params: Promise<{ id: string; requestId: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id, requestId } = await params;
    const input = resolveRequestSchema.parse(await readJson(request));
    return json(
      await resolveJoinRequest({
        workspaceId: id,
        actorId: user.id,
        requestId,
        action: input.action,
      }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
