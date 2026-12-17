# Qubit Build Plan

V1 is Stage 01 + Stage 02, with a thin Stage 03 slice (activity + saved revisions). Comments, follow mode, and code execution are deferred.

## Milestone 0 — foundation

- [x] Project docs, skill inventory, threat model
- [x] Accept stack ADR; write platform spec
- [ ] Scaffold Next.js 16 + TypeScript + Tailwind 4
- [ ] Drizzle + libSQL schema and local DB
- [ ] Better Auth email/password; session helpers
- [ ] Design tokens, app shell, landing page
- [ ] Git init, remote, first commit

Exit: `npm run dev` renders landing and auth; `npm run typecheck` passes.

## Milestone 1 — workspace foundation

- [ ] Workspace create/rename/visibility
- [ ] Workspace dashboard + empty state
- [ ] Public join; private request; owner inbox approve/reject
- [ ] Members list + role management + removal
- [ ] Nested file tree CRUD
- [ ] Workspace layout: sidebar, top bar, right rail
- [ ] Server-side authorization helpers and API tests

Exit: two accounts can create/join a workspace and manage files; viewer is read-only.

## Milestone 2 — editor

- [ ] Monaco dynamic import + custom Qubit theme
- [ ] File tabs, language detection, save status
- [ ] Ctrl/Cmd+S manual save API
- [ ] File revision checkpoint on save
- [ ] Loading/empty/error states

Exit: a user can create a file, edit it, save it, refresh, and get the same text.

## Milestone 3 — multiplayer

- [ ] Hocuspocus server with JWT auth + workspace/file authorization
- [ ] Realtime token endpoint
- [ ] Yjs provider lifecycle + connection states
- [ ] y-monaco binding; remote named cursors/selections
- [ ] Workspace presence provider; online users, active file, editing state
- [ ] Activity broadcast + refetch after mutations
- [ ] Viewer write rejection server-side
- [ ] Reconnect test

Exit: two browsers converge, cursors/presence work, reconnect preserves text, cross-workspace token fails.

## Milestone 4 — production

- [ ] Activity feed + revision list
- [ ] Error boundaries, 404, permission-denied
- [ ] Security headers/CSP, origin checks, rate limiting
- [ ] Playwright multi-user smoke test
- [ ] Build + deploy web to Vercel
- [ ] Deploy realtime to Render; set envs
- [ ] README with setup/deploy instructions
- [ ] Final commit + push

Exit: public URLs work with two real users.

## Deferred backlog

Comments, follow mode, code execution, drag-and-drop file moves, image upload, AI assistance, billing, orgs, self-hosting.
