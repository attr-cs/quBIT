import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzleNode, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import { Pool as NodePool } from "pg";
import WebSocket from "ws";
import * as schema from "./schema";

export type AppDatabase = NodePgDatabase<typeof schema>;

export const LOCAL_DATABASE_URL =
  "postgresql://postgres:admin@localhost:5432/qubit_app";

export function resolveDatabaseUrl() {
  const raw =
    process.env.DATABASE_URL?.trim() ||
    (process.env.VERCEL ? "" : LOCAL_DATABASE_URL);
  if (!raw) {
    throw new Error("DATABASE_URL is required. Set it to your Neon Postgres URL on Vercel.");
  }
  if (/^(file|libsql|turso):/i.test(raw)) {
    throw new Error(
      "Qubit now uses PostgreSQL. Set DATABASE_URL to a postgresql:// URL (local Postgres or Neon).",
    );
  }
  return normalizeDatabaseUrl(raw);
}

/** Prisma-style `?schema=public` is harmless to strip for node-postgres. */
function normalizeDatabaseUrl(value: string) {
  try {
    const url = new URL(value);
    url.searchParams.delete("schema");
    return url.toString();
  } catch {
    return value;
  }
}

function isNeon(url: string) {
  return (
    process.env.DATABASE_DRIVER === "neon" ||
    /neon\.tech|neon\.build|vercel-storage\.com/i.test(url) ||
    Boolean(process.env.VERCEL)
  );
}

/**
 * One database layer for both worlds:
 * - local development / the realtime service: regular Postgres over TCP (`pg`)
 * - Vercel: Neon's serverless Pool over WebSocket (port 443), so a college or
 *   corporate network that blocks database ports does not take the app down.
 *
 * Both drivers speak the same Drizzle pg-core query builder and support
 * transactions, so repositories need no dialect branching.
 */
export function createDatabase(url?: string): AppDatabase {
  const connectionString = url ? normalizeDatabaseUrl(url) : resolveDatabaseUrl();

  if (isNeon(connectionString)) {
    neonConfig.webSocketConstructor = WebSocket as unknown as typeof globalThis.WebSocket;
    neonConfig.pipelineTLS = false;
    neonConfig.pipelineConnect = false;
    const pool = new NeonPool({ connectionString });
    return drizzleNeon(pool, { schema }) as unknown as AppDatabase;
  }

  const pool = new NodePool({ connectionString });
  return drizzleNode(pool, { schema });
}

const globalForDb = globalThis as unknown as {
  qubitDb?: AppDatabase;
};

export const db: AppDatabase = globalForDb.qubitDb ?? createDatabase();

if (process.env.NODE_ENV !== "production") {
  globalForDb.qubitDb = db;
}

export type Database = AppDatabase;
