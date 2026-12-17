import { assertSameOrigin, handleApiError, json, rateLimit, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { getWorkspaceMessages, postWorkspaceMessage } from "@/lib/workspace-data";
import { z } from "zod";

type Context = { params: Promise<{ id: string }> };

const messageSchema = z.object({ body: z.string().min(1).max(2000) });

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser(request);
    const { id } = await params;
    return json({ messages: await getWorkspaceMessages(id, user.id) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await params;
    // One person cannot flood the room even if a script is driving them.
    rateLimit(`workspace:message:${user.id}`, 30, 60_000);
    const input = messageSchema.parse(await readJson(request));
    return json(
      await postWorkspaceMessage({ workspaceId: id, actorId: user.id, body: input.body }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
