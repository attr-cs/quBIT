/**
 * Returns the websocket URL only when the current browser can actually reach
 * it. A leftover `ws://localhost:1234` from a local .env must never be tried
 * from a deployed https:// site: the browser would hang for 7s before falling
 * back to HTTPS sync.
 */
export function resolveRealtimeUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_REALTIME_URL?.trim();
  if (!configured) return null;
  try {
    const url = new URL(configured);
    const loopbackHosts = ["localhost", "127.0.0.1", "::1", "[::1]"];
    if (url.protocol !== "ws:" && url.protocol !== "wss:") return null;
    const isLoopback = loopbackHosts.includes(url.hostname);
    if (typeof window === "undefined") {
      // Server render: pick HTTPS sync for loopback configs so SSR and the
      // deployed client agree.
      return isLoopback ? null : configured;
    }
    const page = window.location;
    if (page.protocol === "https:" && url.protocol !== "wss:") return null;
    if (isLoopback && !loopbackHosts.includes(page.hostname)) return null;
    return configured;
  } catch {
    return null;
  }
}
