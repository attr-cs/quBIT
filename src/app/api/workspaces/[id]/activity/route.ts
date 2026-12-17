import { handleApiError, json } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { getRecentActivity } from "@/lib/workspace-data";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser(request);
    const { id } = await params;
    return json({ activity: await getRecentActivity(id, user.id) });
  } catch (error) {
    return handleApiError(error);
  }
}
