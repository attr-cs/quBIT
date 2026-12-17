# ADR-0001: Qubit V1 stack and runtime boundaries

- **Status:** Accepted for build
- **Date:** 2026-12-13
- **Deciders:** Dhruv (owner), implementation agent
- **Related:** [`AGENTS.md`](../../AGENTS.md), [`spec/SPEC-platform.md`](../../spec/SPEC-platform.md)

## Context

Qubit is a production-bound, browser-based collaborative coding workspace. The core loop is: sign in, enter a workspace, open a file, edit with other people, and see their cursors, presence, and project changes. The app must deploy on Vercel and survive reconnect without losing edits.

The original proposed stack assumed CodeMirror, Auth.js, Postgres, and a hand-rolled Fastify/`ws` service. Two requirements changed the decision:

1. The owner explicitly wants **Monaco**, not CodeMirror.
2. The product is a collaboration product first. A hand-rolled Yjs socket layer is avoidable engineering risk.

## Decision

| Layer | Decision | Why |
| --- | --- | --- |
| Runtime | Node.js 22+ on the server; Node 20+ for Vercel | Required by Next.js; Render supports a long-lived Node process |
| Web | Next.js 16 App Router + React 19 + TypeScript `strict` | Fast product surface; server components for data; client only for editor/presence |
| Styling | Tailwind CSS 4 + CSS custom properties | Fast, token-driven, no component-library sameness |
| UI primitives | Radix Dialog / Dropdown / Tooltip only | Accessible behavior without adopting a visual kit |
| Editor | Monaco via `@monaco-editor/react` + `y-monaco` | Owner requirement; VS Code familiarity; first-class text model |
| CRDT | Yjs | Mature text CRDT with awareness and offline merge |
| Realtime | Hocuspocus 4 (`@hocuspocus/server`, `@hocuspocus/provider`) | Yjs-native sync, auth hook, awareness, reconnect, persistence extension |
| Database | libSQL + Drizzle ORM; local file in dev, Turso in production | Same schema locally and on Vercel; no Postgres runtime to operate |
| Auth | Better Auth, email/password, Drizzle adapter | Sessions, password hashing, rate limiting, and cookies without a vendor |
| Web deploy | Vercel | Owner preference; static + serverless web surface |
| Realtime deploy | Render (or Fly/Railway) Node service | Vercel functions do not provide a durable WebSocket server |
| Tests | Vitest + Testing Library + Playwright | Unit, component, and real multi-user E2E |
| Observability | Structured server logs + Vercel/Render logs | Enough for V1; add Sentry after the demo path is stable |

### Runtime boundaries

- `apps/web` never opens a database socket from the browser and never trusts a client role.
- `realtime/` verifies a short-lived JWT, checks the workspace/file mapping, and owns Yjs documents and awareness.
- `libSQL` is the only durable store; Yjs binary state is stored per file, and plain text content is stored for save/revision/history.
- No code execution service in V1. Running untrusted code is a separate product and a separate threat model; it is deferred rather than half-built.

## Alternatives considered

| Alternative | Why not now |
| --- | --- |
| Liveblocks / managed collaboration | Excellent fit and fastest to ship, but it moves the core collaboration loop behind a vendor and hides Yjs persistence/authz. Keep as a fallback if self-hosting the realtime service becomes a deployment tax. |
| CodeMirror 6 | Lighter and easier to bind, but the owner explicitly wants Monaco and the VS Code feel. The cost is bundle size and worker setup, not correctness. |
| Hand-rolled Fastify + `ws` + `y-websocket` | More control, but reimplements auth, awareness, reconnect, debounce, and persistence that Hocuspocus already handles. Not a good use of a one-month build. |
| Postgres + Neon | Strong default for relational data, but adds a second local service and a different driver on Vercel. libSQL keeps local and production identical. |
| Auth.js v5 | Fine for OAuth, but email/password, sessions, and rate limiting still need work. Better Auth covers the credential flow directly. |
| Supabase (auth + DB + realtime) | Tempting all-in-one, but Supabase Realtime is not a Yjs document store; we would still need a CRDT sync service and persistence. |
| Cloudflare Durable Objects / PartyKit | Strong realtime fit, but couples the core to a second platform and complicates local development. Revisit if Render latency is poor. |
| E2B / Daytona / Cloudflare Sandbox | Deferred with code execution. Not part of V1. |
| Clerk | Faster auth UI, but a vendor and cost for a flow Better Auth handles. |

## Consequences

**Positive**

- The collaboration core is a proven Yjs stack, not a science project.
- The same SQLite/libSQL schema runs on a laptop and in production.
- Web and realtime scale independently; Vercel can be the public surface without pretending it hosts durable sockets.
- Every permission decision has one server-side home.

**Negative / costs**

- Two deployables (Vercel web + Render realtime); CORS, env, and token secrets must be configured correctly.
- Monaco adds bundle weight and worker configuration; it must be dynamically imported and kept off the landing page.
- Hocuspocus version upgrades need care; pin the major version.
- Turso is a managed dependency in production. A persistent-disk Render deployment is the fallback.
- Better Auth schema must stay in sync with the Drizzle schema; generate it, do not hand-wave it.

## Required environment

```text
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000
DATABASE_URL=file:./local.db
DATABASE_AUTH_TOKEN=
REALTIME_SECRET=
NEXT_PUBLIC_REALTIME_URL=ws://localhost:1234
```

Production replaces the local `DATABASE_URL` with a Turso `libsql://` URL, sets the public URLs, and uses the same `REALTIME_SECRET` on both services.

## Acceptance

This ADR is accepted by the owner's instruction to start building. Changes to the editor, CRDT, realtime runtime, auth, or database require a new ADR, not a silent drift. The spec's deferred list is the scope fence.
