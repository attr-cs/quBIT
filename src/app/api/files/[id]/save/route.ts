import { assertSameOrigin, handleApiError, json, rateLimit, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { saveFileSchema } from "@/lib/validation";
import { saveFile } from "@/lib/workspace-data";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await params;
    rateLimit(`file:save:${user.id}`, 120, 60_000);
    const input = saveFileSchema.parse(await readJson(request));
    return json(
      await saveFile({
        fileId: id,
        actorId: user.id,
        content: input.content,
      }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
