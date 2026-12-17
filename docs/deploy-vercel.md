# Deploy on Vercel

Everything persistent lives in PostgreSQL (Neon). Realtime editing, presence,
chat and activity work on serverless Vercel through the built-in HTTPS sync
transport (`/api/files/[id]/sync` + `/api/workspaces/[id]`) - no websocket host
is required. When `NEXT_PUBLIC_REALTIME_URL` is absent, the editor uses HTTP
sync (650 ms poll) and the room polls workspace/chat state every 3.5 s.

## 1. Database (Neon)

1. Create a Neon project (free tier is fine). Copy the **pooled** connection
   string, e.g. `postgresql://user:pass@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require`.
2. Create the tables once, from your machine, pointing at Neon:

   ```powershell
   $env:DATABASE_URL = "postgresql://...pooler...neon.tech/neondb?sslmode=require"
   npm run db:push
   ```

   `drizzle-kit push --force` creates `user`, `session`, `account`,
   `verification`, `workspaces`, `workspace_members`, `join_requests`, `files`,
   `file_documents`, `file_presence`, `activity_events`, `file_revisions`.

## 2. Import the GitHub repo in Vercel

Vercel auto-detects Next.js. Leave the build settings at their defaults:

| Setting | Value |
| --- | --- |
| Framework Preset | Next.js |
| Root Directory | `./` |
| Install Command | `npm install` (runs `postinstall` -> copies Monaco to `public/monaco`) |
| Build Command | `npm run build` |
| Output Directory | `.next` |
| Node.js Version | 22.x (Project Settings -> General) |

## 3. Environment variables (Production + Preview)

| Name | Value | Required |
| --- | --- | --- |
| `DATABASE_URL` | Neon **pooled** URL (`...pooler...neon.tech/...?sslmode=require`) | yes |
| `BETTER_AUTH_SECRET` | random 32+ byte string (new one for production) | yes |
| `BETTER_AUTH_URL` | `https://<your-production-domain>` | yes |
| `NEXT_PUBLIC_APP_URL` | same `https://<your-production-domain>` | yes |
| `NEXT_PUBLIC_REALTIME_URL` | **leave empty / do not add** | no |
| `REALTIME_INTERNAL_URL` | **leave empty / do not add** | no |
| `REALTIME_SECRET` | **leave empty / do not add** | no |
| `EXTRA_TRUSTED_ORIGINS` | comma-separated extra origins (optional) | no |

Do not copy the localhost values from `.env.local` for the realtime variables.

Generate a secret in PowerShell:

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

## 4. What is persisted

- Files / folders (`files`), including plain-text mirror in `files.content`.
- Yjs CRDT binary state in `file_documents` (written on every accepted update;
  the server is authoritative and serialises writes with `SELECT ... FOR UPDATE`).
- Presence for HTTP sync in `file_presence` (15 s TTL).
- Saves and restore points in `file_revisions` (last 50 kept per file).
- Chat messages and activity in `activity_events`.
- Workspaces, members, roles, access requests in their tables.

Nothing relies on local disk. Restarting or redeploying Vercel loses nothing.
