import { z } from "zod";
import { assertSameOrigin, handleApiError, json, rateLimit, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/api-auth";
import { pullFileSync, pushFileSync } from "@/lib/file-sync";

type Context = { params: Promise<{ id: string }> };

// Long-poll requests are held open briefly so changes arrive without waiting
// for a fixed client poll interval. 30s gives plenty of headroom on Vercel.
export const maxDuration = 30;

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
    const rawWait = url.searchParams.get("wait");
    const wait = rawWait === null ? 0 : Number(rawWait);
    return json(
      await pullFileSync({
        fileId: id,
        userId: user.id,
        since: since !== null && Number.isFinite(since) ? Math.max(0, Math.floor(since)) : null,
        clientId: url.searchParams.get("clientId"),
        waitMs: Number.isFinite(wait) ? wait : 0,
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
    // Cursor moves and typing both land here; allow a healthy burst while the
    // per-request work stays one or two small queries.
    rateLimit(`file:sync:${user.id}`, 2_000, 60_000);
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
