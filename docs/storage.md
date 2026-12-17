# Where data lives, and what happens when you host this

Short answer: nothing is stored only in the browser. Every file, member, request,
revision, chat message and activity event is written to PostgreSQL (local Postgres
in development, Neon on Vercel), so hosting works and the data survives restarts
and redeploys.

## Storage map

| Data | Table | Notes |
| --- | --- | --- |
| Accounts / sessions | `user`, `session`, `account`, `verification` | Better Auth, email + password |
| Workspaces & roles | `workspaces`, `workspace_members`, `join_requests` | membership/roles enforced server-side |
| Files | `files` | tree + plain-text mirror in `content` |
| CRDT state | `file_documents` | Yjs binary state, monotonic `version` |
| Live cursors (HTTP sync) | `file_presence` | ephemeral, 15 s TTL, pruned |
| Save history | `file_revisions` | last 50 per file, restorable |
| Chat & activity | `activity_events` | messages are `type = 'message'` |

## Development vs Vercel

- **Local:** `DATABASE_URL=postgresql://postgres:admin@localhost:5432/qubit_app`
  and `node scripts/dev.mjs` (Next dev + Hocuspocus websocket on port 1234).
- **Vercel:** `DATABASE_URL` = Neon pooled URL. Leave `NEXT_PUBLIC_REALTIME_URL`,
  `REALTIME_INTERNAL_URL` and `REALTIME_SECRET` unset. The app then uses the
  built-in HTTPS sync routes (`/api/files/[id]/sync`, `/api/workspaces/[id]`),
  so collaboration, presence, chat and activity all work on serverless without a
  websocket host. Database access uses `@neondatabase/serverless` over HTTPS.

See [`docs/deploy-vercel.md`](deploy-vercel.md) for the exact deploy steps and env vars.

## Consistency

- Document updates are merged with Yjs on the server inside a transaction with
  `SELECT ... FOR UPDATE`, so two concurrent writers cannot lose each other's text.
- Saves (`POST /api/files/[id]/save`) rewrite `files.content` and replace the CRDT
  state in the same transaction, so a later realtime open cannot restore stale text.
- Role and membership checks happen on every pull/push/save, not in the UI.

## Known limits

| Missing | Consequence today | Next step |
| --- | --- | --- |
| HTTP sync polls at 650 ms | Remote text/cursor latency is up to ~1 s on Vercel | Run the realtime websocket service on an always-on host for < 250 ms |
| Workspace/chat poll at 3.5 s | Chat/activity appear within a few seconds | Same as above, or SSE |
| No compaction | `file_documents.state` grows without bound | Compact on 500 updates or 30 s |
| In-memory rate limit | Per-instance on Vercel serverless | Back with Redis/Upstash if needed |
| No code execution | There is no run sandbox yet | Separate executor service with a per-run sandbox |
