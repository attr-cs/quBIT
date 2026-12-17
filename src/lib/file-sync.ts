import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { ApiError } from "./api";
import { canEdit } from "./permissions";
import {
  isValidBase64State,
  mergeClientUpdate,
  seedDocumentFromText,
} from "./yjs-state";

const PRESENCE_TTL = sql`interval '15 seconds'`;
const MAX_WAIT_MS = 8_000;
const PROBE_INTERVAL_MS = 140;
const EMPTY_STATE = "";

export type SyncPeer = {
  clientId: string;
  userId: string;
  state: Record<string, unknown>;
};

type SqlExecutor = { execute(query: SQL): Promise<unknown> };

async function queryRows<T>(executor: SqlExecutor, query: SQL): Promise<T[]> {
  const result = (await executor.execute(query)) as { rows?: T[] } | T[];
  return Array.isArray(result) ? result : (result.rows ?? []);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type PullRow = {
  type: "file" | "folder";
  workspace_id: string;
  role: "owner" | "editor" | "viewer";
  content: string;
  doc_state: string | null;
  doc_version: number | string | null;
  doc_updated_at: Date | string | null;
  peer_count: number | string;
  peer_tick: Date | string | null;
  peers: unknown;
};

function pullFileQuery(input: {
  fileId: string;
  userId: string;
  clientId: string | null;
}) {
  return sql`
    select
      f.type as type,
      f.workspace_id as workspace_id,
      m.role as role,
      f.content as content,
      d.state as doc_state,
      d.version as doc_version,
      d.updated_at as doc_updated_at,
      (select count(*)::int
         from file_presence p
        where p.file_id = f.id
          and p.updated_at > now() - ${PRESENCE_TTL}
          and (${input.clientId}::text is null or p.client_id <> ${input.clientId})
      ) as peer_count,
      (select max(p.updated_at)
         from file_presence p
        where p.file_id = f.id
          and p.updated_at > now() - ${PRESENCE_TTL}
          and (${input.clientId}::text is null or p.client_id <> ${input.clientId})
      ) as peer_tick,
      coalesce((
        select json_agg(json_build_object(
          'clientId', p.client_id,
          'userId', p.user_id,
          'state', p.state
        ))
        from (
          select p.client_id, p.user_id, p.state
            from file_presence p
           where p.file_id = f.id
             and p.updated_at > now() - ${PRESENCE_TTL}
             and (${input.clientId}::text is null or p.client_id <> ${input.clientId})
           order by p.updated_at desc
           limit 50
        ) p
      ), '[]'::json) as peers
    from files f
    join workspace_members m
      on m.workspace_id = f.workspace_id and m.user_id = ${input.userId}
    left join file_documents d on d.file_id = f.id
    where f.id = ${input.fileId}
    limit 1
  `;
}

function parsePeers(raw: unknown): SyncPeer[] {
  if (!Array.isArray(raw)) return [];
  const peers: SyncPeer[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const peer = item as { clientId?: unknown; userId?: unknown; state?: unknown };
    if (typeof peer.clientId !== "string" || typeof peer.userId !== "string") continue;
    try {
      const state = typeof peer.state === "string" ? JSON.parse(peer.state) : peer.state;
      if (!state || typeof state !== "object" || Array.isArray(state)) continue;
      peers.push({ clientId: peer.clientId, userId: peer.userId, state: state as Record<string, unknown> });
    } catch {
      // Ignore one malformed presence row instead of failing the whole pull.
    }
  }
  return peers;
}

async function pullOnce(input: {
  fileId: string;
  userId: string;
  clientId: string | null;
}) {
  const [row] = await queryRows<PullRow>(db, pullFileQuery(input));
  if (!row) throw new ApiError(404, "file_not_found", "File not found.");
  if (row.type !== "file") {
    throw new ApiError(400, "not_a_file", "Only files can be synchronized.");
  }

  let state = row.doc_state ?? EMPTY_STATE;
  let version = Number(row.doc_version ?? 0);
  let updatedAt: Date | string | null = row.doc_updated_at;

  // First open of a file: persist the seed snapshot once so every later client
  // (and every server push) builds on the same CRDT history.
  if (!state) {
    const seeded = seedDocumentFromText(row.content ?? "");
    const [seededRow] = await queryRows<{
      state: string;
      version: number | string;
      updated_at: Date | string;
    }>(
      db,
      sql`
        with ins as (
          insert into file_documents (file_id, state, version, updated_at)
          values (${input.fileId}, '', 0, now())
          on conflict (file_id) do nothing
        )
        update file_documents
           set state = ${seeded.state},
               version = greatest(version, ${seeded.version}),
               updated_at = now()
         where file_id = ${input.fileId}
           and (state is null or state = '')
        returning state, version, updated_at
      `,
    );
    if (seededRow) {
      state = seededRow.state;
      version = Number(seededRow.version);
      updatedAt = seededRow.updated_at;
    } else {
      // Someone else seeded between our read and write; read it back once.
      const [again] = await queryRows<PullRow>(db, pullFileQuery(input));
      if (again) {
        state = again.doc_state ?? seeded.state;
        version = Number(again.doc_version ?? seeded.version);
        updatedAt = again.doc_updated_at;
      } else {
        state = seeded.state;
        version = Math.max(version, seeded.version);
      }
    }
  }

  return {
    row,
    version,
    state,
    updatedAt,
    peers: parsePeers(row.peers),
  };
}

/**
 * Reads the shared document state and presence. When `waitMs` is set and the
 * caller already has the current version, the request is held open (long-poll)
 * and returns as soon as the document version or any peer's presence changes,
 * or after the wait expires. This is what makes HTTPS sync feel live on Vercel.
 */
export async function pullFileSync(input: {
  fileId: string;
  userId: string;
  since: number | null;
  clientId: string | null;
  waitMs?: number | null;
}) {
  const first = await pullOnce(input);
  const waitMs = Math.min(Math.max(input.waitMs ?? 0, 0), MAX_WAIT_MS);
  const canWait =
    waitMs > 0 &&
    input.since !== null &&
    input.since >= first.version &&
    first.row.type === "file";

  if (canWait) {
    const deadline = Date.now() + waitMs;
    const initialCount = Number(first.row.peer_count ?? 0);
    const initialTick = first.row.peer_tick ? new Date(first.row.peer_tick).getTime() : 0;

    while (Date.now() < deadline) {
      await sleep(PROBE_INTERVAL_MS);
      const [probe] = await queryRows<{
        version: number | string | null;
        peer_count: number | string;
        peer_tick: Date | string | null;
      }>(
        db,
        sql`
          select
            coalesce(d.version, 0) as version,
            (select count(*)::int
               from file_presence p
              where p.file_id = f.id
                and p.updated_at > now() - ${PRESENCE_TTL}
                and (${input.clientId}::text is null or p.client_id <> ${input.clientId})
            ) as peer_count,
            (select max(p.updated_at)
               from file_presence p
              where p.file_id = f.id
                and p.updated_at > now() - ${PRESENCE_TTL}
                and (${input.clientId}::text is null or p.client_id <> ${input.clientId})
            ) as peer_tick
          from files f
          join workspace_members m
            on m.workspace_id = f.workspace_id and m.user_id = ${input.userId}
          left join file_documents d on d.file_id = f.id
          where f.id = ${input.fileId}
          limit 1
        `,
      );
      if (!probe) throw new ApiError(404, "file_not_found", "File not found.");
      const probeVersion = Number(probe.version ?? 0);
      const probeCount = Number(probe.peer_count ?? 0);
      const probeTick = probe.peer_tick ? new Date(probe.peer_tick).getTime() : 0;
      if (
        probeVersion !== first.version ||
        probeCount !== initialCount ||
        probeTick !== initialTick
      ) {
        break;
      }
    }

    const next = await pullOnce(input);
    return buildPullResponse(next, input.since);
  }

  return buildPullResponse(first, input.since);
}

function buildPullResponse(
  data: Awaited<ReturnType<typeof pullOnce>>,
  since: number | null,
) {
  const needsState = since === null || since < data.version;
  return {
    version: data.version,
    state: needsState ? data.state : null,
    updatedAt: data.updatedAt,
    role: data.row.role,
    peers: data.peers,
  };
}

/**
 * Applies a client CRDT update (and/or presence) with as few round-trips as
 * possible. Document writes run in one transaction that locks the document row
 * so concurrent editors serialise; everything else is a single upsert.
 */
export async function pushFileSync(input: {
  fileId: string;
  actor: { id: string; name: string };
  clientId: string | null;
  update: string | null;
  awareness: Record<string, unknown> | null;
}) {
  if (input.update !== null && !isValidBase64State(input.update)) {
    throw new ApiError(400, "invalid_update", "That document update is not valid.");
  }
  if (input.clientId !== null && !/^[A-Za-z0-9_-]{1,64}$/.test(input.clientId)) {
    throw new ApiError(400, "invalid_client", "That client id is not valid.");
  }

  const presence =
    input.clientId && input.awareness ? sanitizePresence(input.awareness, input.actor) : null;

  // Presence-only push (cursor/selection moves, heartbeat): one statement.
  if (input.update === null) {
    if (input.clientId && presence) {
      const [result] = await queryRows<{ version: number | string | null; upserted: number }>(
        db,
        sql`
          with up as (
            insert into file_presence (file_id, client_id, user_id, state, updated_at)
            select f.id, ${input.clientId}, m.user_id, ${presence}, now()
              from files f
              join workspace_members m
                on m.workspace_id = f.workspace_id and m.user_id = ${input.actor.id}
             where f.id = ${input.fileId} and f.type = 'file'
            on conflict (file_id, client_id) do update
              set state = excluded.state,
                  user_id = excluded.user_id,
                  updated_at = excluded.updated_at
            returning file_id
          )
          select
            (select coalesce(d.version, 0) from file_documents d where d.file_id = ${input.fileId}) as version,
            (select count(*)::int from up) as upserted
        `,
      );
      if (!result || result.upserted === 0) {
        throw new ApiError(404, "file_not_found", "File not found.");
      }
      return { version: Number(result.version ?? 0), state: null, changed: false, updatedAt: new Date() };
    }

    const [access] = await queryRows<{ version: number | string | null }>(
      db,
      sql`
        select coalesce(d.version, 0) as version
          from files f
          join workspace_members m
            on m.workspace_id = f.workspace_id and m.user_id = ${input.actor.id}
          left join file_documents d on d.file_id = f.id
         where f.id = ${input.fileId} and f.type = 'file'
         limit 1
      `,
    );
    if (!access) throw new ApiError(404, "file_not_found", "File not found.");
    return { version: Number(access.version ?? 0), state: null, changed: false, updatedAt: new Date() };
  }

  type AccessRow = {
    type: "file" | "folder";
    role: "owner" | "editor" | "viewer";
    content: string;
    workspace_id: string;
    doc_state: string | null;
    doc_version: number | string | null;
  };

  const result = await db.transaction(async (tx) => {
    const lockSql = sql`
      select f.type, m.role, f.content, f.workspace_id,
             d.state as doc_state, d.version as doc_version
        from files f
        join workspace_members m
          on m.workspace_id = f.workspace_id and m.user_id = ${input.actor.id}
        join file_documents d on d.file_id = f.id
       where f.id = ${input.fileId}
       for update of d
    `;
    let [access] = await queryRows<AccessRow>(tx, lockSql);

    if (!access) {
      // Either the caller has no access, the file is a folder, or its document
      // row was never seeded. Distinguish those with one read.
      const [meta] = await queryRows<{ type: "file" | "folder"; role: AccessRow["role"] }>(
        tx,
        sql`
          select f.type, m.role
            from files f
            join workspace_members m
              on m.workspace_id = f.workspace_id and m.user_id = ${input.actor.id}
           where f.id = ${input.fileId}
           limit 1
        `,
      );
      if (!meta) throw new ApiError(404, "file_not_found", "File not found.");
      if (meta.type !== "file") {
        throw new ApiError(400, "not_a_file", "Only files can be synchronized.");
      }
      await tx.execute(sql`
        insert into file_documents (file_id, state, version)
        values (${input.fileId}, '', 0)
        on conflict (file_id) do nothing
      `);
      [access] = await queryRows<AccessRow>(tx, lockSql);
      if (!access) throw new ApiError(404, "file_not_found", "File not found.");
    }

    if (access.type !== "file") {
      throw new ApiError(400, "not_a_file", "Only files can be synchronized.");
    }
    if (!canEdit(access.role)) {
      throw new ApiError(403, "insufficient_role", "Your role does not allow editing.");
    }

    let state = access.doc_state ?? EMPTY_STATE;
    let version = Number(access.doc_version ?? 0);
    let seeded = false;
    if (!state) {
      const seed = seedDocumentFromText(access.content ?? "");
      state = seed.state;
      version = Math.max(version, seed.version);
      seeded = true;
    }

    const merged = mergeClientUpdate(state, input.update!);
    if (!merged.valid) {
      throw new ApiError(400, "invalid_update", "That document update could not be applied.");
    }

    let changed = false;
    let text: string | null = null;
    if (merged.changed) {
      state = merged.state;
      text = merged.text;
      version += 1;
      changed = true;
    }

    const now = new Date();
    const hasPresence = Boolean(input.clientId && presence);

    if (seeded || changed || hasPresence) {
      const ctes: SQL[] = [];
      if (seeded || changed) {
        ctes.push(
          sql`d as (
            update file_documents
               set state = ${state}, version = ${version}, updated_at = ${now}
             where file_id = ${input.fileId}
          )`,
        );
      }
      if (changed && text !== null) {
        ctes.push(
          sql`f as (update files set content = ${text}, updated_at = ${now} where id = ${input.fileId})`,
          sql`w as (update workspaces set updated_at = ${now} where id = ${access.workspace_id})`,
        );
      }
      if (hasPresence) {
        ctes.push(
          sql`p as (
            insert into file_presence (file_id, client_id, user_id, state, updated_at)
            values (${input.fileId}, ${input.clientId}, ${input.actor.id}, ${presence}, ${now})
            on conflict (file_id, client_id) do update
              set state = excluded.state,
                  user_id = excluded.user_id,
                  updated_at = excluded.updated_at
          )`,
        );
      }
      await tx.execute(sql`with ${sql.join(ctes, sql`, `)} select 1`);
    }

    return { version, state: changed || seeded ? state : null, changed, updatedAt: now };
  });

  return {
    version: result.version,
    state: result.state,
    changed: result.changed,
    updatedAt: result.updatedAt,
  };
}

function sanitizePresence(
  raw: Record<string, unknown>,
  actor: { id: string; name: string },
) {
  const next: Record<string, unknown> = {};
  const rawUser = raw.user;
  if (rawUser && typeof rawUser === "object" && !Array.isArray(rawUser)) {
    const user = rawUser as Record<string, unknown>;
    next.user = {
      id: actor.id,
      name: actor.name,
      ...(typeof user.color === "string" && /^#[0-9a-f]{6}$/i.test(user.color)
        ? { color: user.color }
        : {}),
    };
  }
  if (raw.selection !== undefined) next.selection = raw.selection;
  const serialized = JSON.stringify(next);
  if (serialized.length > 20_000) {
    throw new ApiError(400, "presence_too_large", "Presence payload is too large.");
  }
  return serialized;
}
