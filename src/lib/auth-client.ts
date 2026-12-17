import { createAuthClient } from "better-auth/react";

/**
 * Requests go to the same origin that served the page (Next proxies
 * `/api/auth` itself), so preview deployments, custom domains, and local
 * ports never need a hardcoded absolute URL.
 */
export const authClient = createAuthClient({
  baseURL:
    typeof window === "undefined"
      ? (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000")
      : window.location.origin,
});
