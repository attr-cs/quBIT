import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import { account, session, user, verification } from "@/db/schema";

const secret = process.env.BETTER_AUTH_SECRET;
if (!secret) {
  throw new Error("BETTER_AUTH_SECRET is required. Copy .env.example to .env.local.");
}

function isLocalUrl(value: string) {
  try {
    const host = new URL(value).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "::1";
  } catch {
    return true;
  }
}

function resolveBaseUrl() {
  const configured = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL;
  const productionUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : undefined;
  const deploymentUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined;

  if (process.env.VERCEL) {
    // On production use the configured HTTPS domain when it is real, otherwise
    // the stable production URL. On previews always follow the deployment host
    // so cookies and callbacks stay on the deployment being tested.
    if (process.env.VERCEL_ENV === "production") {
      if (configured && configured.startsWith("https://") && !isLocalUrl(configured)) {
        return configured.replace(/\/$/, "");
      }
      return productionUrl ?? deploymentUrl ?? "http://localhost:3000";
    }
    if (deploymentUrl) return deploymentUrl;
    if (configured && configured.startsWith("https://") && !isLocalUrl(configured)) {
      return configured.replace(/\/$/, "");
    }
    return "http://localhost:3000";
  }

  return (configured ?? "http://localhost:3000").replace(/\/$/, "");
}

/**
 * Better Auth rejects requests from origins it does not trust, which would
 * break LAN demos, preview deploys, and custom domains. Allow the configured
 * app, localhost on any port, and explicit extras - never a wildcard.
 */
function resolveTrustedOrigins(baseURL: string) {
  const origins = new Set<string>([baseURL]);
  for (const value of [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.BETTER_AUTH_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
    ...(process.env.EXTRA_TRUSTED_ORIGINS ?? "").split(",").map((value) => value.trim()),
  ]) {
    if (!value) continue;
    // A leftover localhost value from .env.example must never shadow the real
    // deployment origin on Vercel.
    if (process.env.VERCEL && isLocalUrl(value)) continue;
    try {
      origins.add(new URL(value).origin);
    } catch {
      // Ignore malformed configured origins instead of widening the allowlist.
    }
  }
  const extras = [...origins, ...requestOrigins()];
  return [...new Set(extras)];
}

/**
 * Trust the host the request actually arrives on.
 *
 * Env-pinned URLs (localhost:3000) are wrong the moment the app runs on another
 * port, behind a tunnel, or on a preview deployment, and Better Auth answers
 * those requests with 403 Invalid origin. Reading the request's own host is the
 * only baseline a cross-site caller cannot forge.
 */
function requestOrigins() {
  const origins = new Set<string>();
  if (process.env.VERCEL_URL) origins.add(`https://${process.env.VERCEL_URL}`);
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    origins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  if (process.env.VERCEL) return [...origins];

  // Loopback ports this project is commonly served from, plus $PORT. These are
  // exact hosts, never a wildcard.
  const ports = new Set<string>([process.env.PORT ?? "3000", "3000", "3100", "3200"]);
  for (let port = 3001; port <= 3010; port += 1) ports.add(String(port));
  for (const port of ports) {
    origins.add(`http://localhost:${port}`);
    origins.add(`http://127.0.0.1:${port}`);
  }
  origins.add("http://localhost");
  origins.add("http://127.0.0.1");
  return [...origins];
}

export const auth = betterAuth({
  appName: "Qubit",
  baseURL: resolveBaseUrl(),
  secret,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 60 * 5 },
  },
  advanced: {
    cookiePrefix: "qubit",
    // Local production builds (`next start` on http://localhost) still need
    // the session cookie to work; only HTTPS origins get the Secure flag.
    useSecureCookies: resolveBaseUrl().startsWith("https://"),
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 30,
    customRules: {
      "/sign-up/email": { window: 60, max: 6 },
      "/sign-in/email": { window: 60, max: 10 },
    },
  },
  // Origin checks must follow the environment the app is actually served from.
  // Pinning this to one env URL is what produced "Invalid origin" on every
  // port but 3000, in development and in a production build alike.
  trustedOrigins: () => resolveTrustedOrigins(resolveBaseUrl()),
  plugins: [nextCookies()],
});

export type QubitAuth = typeof auth;
