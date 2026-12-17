/**
 * Fire-and-forget events for the realtime service. Activity is already persisted;
 * a failed broadcast only means connected clients wait for the next refresh.
 */
export async function broadcastWorkspaceEvent(
  workspaceId: string,
  payload: Record<string, unknown>,
) {
  const secret = process.env.REALTIME_SECRET;
  const base =
    process.env.REALTIME_INTERNAL_URL ??
    process.env.NEXT_PUBLIC_REALTIME_URL?.replace(/^ws/, "http");
  if (!secret || !base) return;
  // A leftover localhost URL from a copied .env.example must not make every
  // write on Vercel wait 1.5s for a socket service that is not there. HTTP sync
  // and the polling fallbacks already cover serverless deployments.
  if (
    process.env.VERCEL &&
    /localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]/i.test(base)
  ) {
    return;
  }

  try {
    await fetch(`${base.replace(/\/$/, "")}/internal/broadcast`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-realtime-secret": secret,
      },
      body: JSON.stringify({
        document: `workspace:${workspaceId}`,
        payload,
      }),
      signal: AbortSignal.timeout(1500),
    });
  } catch {
    // The UI has polling/refresh fallbacks; do not fail a write because presence
    // could not be notified.
  }
}
