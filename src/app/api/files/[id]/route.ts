import { assertSameOrigin, handleApiError, json, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { updateFileSchema } from "@/lib/validation";
import { deleteFile, getFileDetail, updateFile } from "@/lib/workspace-data";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser(request);
    const { id } = await params;
    return json(await getFileDetail(id, user.id));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await params;
    const input = updateFileSchema.parse(await readJson(request));
    return json(
      await updateFile({
        fileId: id,
        actorId: user.id,
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.parentId === undefined ? {} : { parentId: input.parentId }),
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
    const { id } = await params;
    return json(await deleteFile(id, user.id));
  } catch (error) {
    return handleApiError(error);
  }
}
