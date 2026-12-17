import { assertSameOrigin, handleApiError, json, rateLimit, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { joinRequestSchema } from "@/lib/validation";
import { requestAccess, getJoinState } from "@/lib/workspace-data";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser(request);
    const { id } = await params;
    return json(await getJoinState(id, user.id));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await params;
    rateLimit(`workspace:request:${user.id}`, 12, 60_000);
    const input = joinRequestSchema.parse(await readJson(request));
    return json(
      await requestAccess({
        workspaceId: id,
        userId: user.id,
        message: input.message,
      }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
