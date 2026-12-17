import { assertSameOrigin, handleApiError, json, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { getFileHistory, getFileRevision, restoreFileRevision } from "@/lib/workspace-data";
import { z } from "zod";

type Context = { params: Promise<{ id: string }> };

const restoreSchema = z.object({ revisionId: z.string().min(1) });

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser(request);
    const { id } = await params;
    const url = new URL(request.url);
    const revisionId = url.searchParams.get("revisionId");
    if (revisionId) {
      return json({ revision: await getFileRevision(id, revisionId, user.id) });
    }
    return json({ revisions: await getFileHistory(id, user.id) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await params;
    const input = restoreSchema.parse(await readJson(request));
    return json(
      await restoreFileRevision({ fileId: id, revisionId: input.revisionId, actorId: user.id }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
