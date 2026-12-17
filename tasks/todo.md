# Todo

## Done

- [x] Scaffold package.json/configs and install dependencies
- [x] Define Drizzle schema (auth + app) on PostgreSQL (pg locally, Neon serverless on Vercel)
- [x] Configure Better Auth and session helpers
- [x] Build design tokens and root layout
- [x] Build landing page
- [x] Build auth pages
- [x] Build workspace dashboard/create flow
- [x] Build workspace shell + file tree
- [x] Build Monaco editor + tabs + save + history restore
- [x] Build Hocuspocus realtime service (local / always-on hosts)
- [x] HTTPS Yjs sync transport for Vercel serverless (`/api/files/[id]/sync`) + workspace/chat polling
- [x] Persist files, CRDT state, revisions, presence, chat, activity, members/roles in Postgres
- [x] Add tests and checks (typecheck, lint, vitest 8/8, Playwright E2E in HTTP mode)
- [x] Vercel deploy docs + env fields (`docs/deploy-vercel.md`)

## Verified (2026-12-17)

- `npm run typecheck` - pass
- `npm run lint` - pass
- `npm test` - 2 files, 8 tests pass
- `npm run build` with `NEXT_PUBLIC_REALTIME_URL` unset - pass; 0 occurrences of ws URL in client bundle
- `npm run test:e2e` against `next start` (production build, HTTP sync only, no realtime process) - 1 passed (two browsers converge)
- DB check after E2E: both edits present in `files.content` and `file_documents` (CRDT state, version 5) - persistence proven

## Remaining before internet deploy

- Create Neon project, run `npm run db:push` with its pooled `DATABASE_URL`
- Import repo on Vercel, set env vars per `docs/deploy-vercel.md`, deploy

## Notes

- No comments/follow/code execution in V1.
- On Vercel leave `NEXT_PUBLIC_REALTIME_URL`, `REALTIME_INTERNAL_URL`, `REALTIME_SECRET` unset.
- Realtime websocket service is separate from Vercel (optional for lower latency).
