import { db } from "@/db";
import { activityEvents } from "@/db/schema";

type ActivityInput = {
  workspaceId: string;
  actorId: string;
  type: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
};

export async function recordActivity({
  workspaceId,
  actorId,
  type,
  targetType,
  targetId,
  metadata = {},
}: ActivityInput) {
  await db.insert(activityEvents).values({
    id: crypto.randomUUID(),
    workspaceId,
    actorId,
    type,
    targetType,
    targetId,
    metadata: JSON.stringify(metadata),
  });
}
