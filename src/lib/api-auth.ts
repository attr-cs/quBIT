import { SignJWT } from "jose";
import { ApiError } from "./api";
import { requireMembership } from "./permissions";
import { getSessionFromRequest } from "./session";

export async function requireApiUser(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session?.user) {
    throw new ApiError(401, "unauthorized", "Sign in to continue.");
  }
  return session.user;
}

export async function issueRealtimeToken(workspaceId: string, userId: string, name: string) {
  const membership = await requireMembership(workspaceId, userId);
  const secret = process.env.REALTIME_SECRET;
  if (!secret) {
    throw new ApiError(500, "realtime_not_configured", "Realtime is not configured.");
  }

  const token = await new SignJWT({
    workspaceId,
    role: membership.role,
    name,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("30m")
    .setJti(crypto.randomUUID())
    .sign(new TextEncoder().encode(secret));

  return {
    token,
    expiresIn: 1800,
    url: process.env.NEXT_PUBLIC_REALTIME_URL ?? "ws://localhost:1234",
  };
}
