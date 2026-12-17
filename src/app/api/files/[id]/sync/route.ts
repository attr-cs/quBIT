import { z } from "zod";
import { assertSameOrigin, handleApiError, json, rateLimit, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { pullFileSync, pushFileSync } from "@/lib/file-sync";

type Context = { params: Promise<{ id: string }> };

const pushSchema = z.object({
  clientId: z.string().max(64).nullable().optional(),
  update: z.string().max(6_000_000).nullable().optional(),
  awareness: z.record(z.string(), z.unknown()).nullable().optional(),
});

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser(request);
    const { id } = await params;
    const url = new URL(request.url);
    const rawSince = url.searchParams.get("since");
    const since = rawSince === null ? null : Number(rawSince);
    return json(
      await pullFileSync({
        fileId: id,
        userId: user.id,
        since: since !== null && Number.isFinite(since) ? Math.max(0, Math.floor(since)) : null,
        clientId: url.searchParams.get("clientId"),
      }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser(request);
    const { id } = await params;
    rateLimit(`file:sync:${user.id}`, 600, 60_000);
    const input = pushSchema.parse(await readJson(request));
    return json(
      await pushFileSync({
        fileId: id,
        actor: { id: user.id, name: user.name },
        clientId: input.clientId ?? null,
        update: input.update ?? null,
        awareness: input.awareness ?? null,
      }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
