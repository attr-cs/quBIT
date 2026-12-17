import { handleApiError, json } from "@/lib/api";
import { issueRealtimeToken, requireApiUser } from "@/lib/api-auth";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser(request);
    const { id } = await params;
    return json(await issueRealtimeToken(id, user.id, user.name));
  } catch (error) {
    return handleApiError(error);
  }
}
