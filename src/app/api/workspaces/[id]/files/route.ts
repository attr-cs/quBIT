import { assertSameOrigin, handleApiError, json, rateLimit, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { createFileSchema } from "@/lib/validation";
import { createFile } from "@/lib/workspace-data";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await params;
    rateLimit(`file:create:${user.id}`, 60, 60_000);
    const input = createFileSchema.parse(await readJson(request));
    const result = await createFile({
      workspaceId: id,
      actorId: user.id,
      name: input.name,
      type: input.type,
      parentId: input.parentId ?? null,
    });
    return json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
