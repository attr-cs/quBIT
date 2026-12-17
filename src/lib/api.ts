import { z } from "zod";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function json(data: unknown, init?: ResponseInit) {
  return Response.json(data, {
    ...init,
    headers: {
      "Cache-Control": "no-store",
      ...(init?.headers ?? {}),
    },
  });
}

export function fail(status: number, code: string, message: string) {
  return json({ error: { code, message } }, { status });
}

export function handleApiError(error: unknown) {
  if (error instanceof ApiError) {
    return fail(error.status, error.code, error.message);
  }
  if (error instanceof z.ZodError) {
    return json(
      {
        error: {
          code: "invalid_input",
          message: "Check the highlighted fields and try again.",
          fields: z.flattenError(error).fieldErrors,
        },
      },
      { status: 400 },
    );
  }
  console.error("[api] unhandled", error);
  return fail(500, "internal_error", "Something went wrong on our side.");
}

export async function readJson(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new ApiError(415, "unsupported_media_type", "Send JSON.");
  }
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "invalid_json", "The request body is not valid JSON.");
  }
}

/**
 * Reject cross-site writes. The check compares the Origin header against the
 * host the request actually arrived on, plus any explicitly configured origin.
 *
 * Comparing only against NEXT_PUBLIC_APP_URL breaks every write whenever the
 * app is served from a port or host the env file does not know about (a dev
 * server on :3100, a preview deployment, a tunnel). The request's own host is
 * the correct baseline, because a cross-site caller cannot forge it.
 */
export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;

  const allowed = new Set<string>();
  const requestUrl = new URL(request.url);
  allowed.add(requestUrl.origin);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwardedHost) {
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const proto = forwardedProto ?? requestUrl.protocol.replace(":", "");
    allowed.add(`${proto}://${forwardedHost}`);
  }
  for (const configured of [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.BETTER_AUTH_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
  ]) {
    if (!configured) continue;
    try {
      const origin = new URL(configured).origin;
      if (
        process.env.VERCEL &&
        (origin.includes("localhost") || origin.includes("127.0.0.1"))
      ) {
        continue;
      }
      allowed.add(origin);
    } catch {
      // A malformed env value must not widen the allowlist.
    }
  }

  if (!allowed.has(origin)) {
    throw new ApiError(403, "invalid_origin", "This request came from an unknown origin.");
  }
}

const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit = 30, windowMs = 60_000) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    throw new ApiError(429, "rate_limited", "Too many requests. Wait a moment and try again.");
  }
}

export function clientKey(request: Request, scope: string) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "local";
  return `${scope}:${ip}`;
}
