import { assertSameOrigin, handleApiError, json, rateLimit, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { createWorkspaceSchema } from "@/lib/validation";
import { createWorkspace, listPublicWorkspaces, listWorkspacesForUser } from "@/lib/workspace-data";

export async function GET(request: Request) {
  try {
    const user = await requireApiUser(request);
    const url = new URL(request.url);
    if (url.searchParams.get("discover") === "1") {
      return json({ workspaces: await listPublicWorkspaces(user.id) });
    }
    return json({ workspaces: await listWorkspacesForUser(user.id) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    rateLimit(`workspace:create:${user.id}`, 10, 60_000);
    const input = createWorkspaceSchema.parse(await readJson(request));
    const id = await createWorkspace({
      ownerId: user.id,
      name: input.name,
      visibility: input.visibility,
    });
    return json({ workspace: { id } }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
