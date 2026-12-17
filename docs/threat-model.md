# Threat Model — Baseline

- **Status:** Baseline, written before implementation. Expand with `security-threat-model` after `spec/SPEC-platform.md` and before the first auth, WebSocket, or executor PR.
- **Scope:** Web app, realtime service, executor, Postgres, sandbox provider, OAuth callback.
- **Out of scope:** Corporate SSO, billing, mobile apps, on-prem deployment (all cut from V1).

## Assets

1. Source code and files inside rooms — users' intellectual property.
2. Room membership, roles, and invite tokens.
3. Session cookies and OAuth tokens.
4. Execution provider credentials and any secrets mounted into the executor.
5. Run output, which may contain sensitive data the user printed.
6. Audit events and room metadata.
7. Availability of the realtime service and the run queue.

## Trust boundaries

| Boundary | Trusted side | Untrusted side |
| --- | --- | --- |
| Browser ↔ web/realtime | Server code and database | Everything in the browser, including the UI and the WebSocket client |
| Realtime ↔ database | Realtime service | User-supplied document updates and presence payloads |
| Executor ↔ sandbox | Executor, provider credentials | User code, files, commands, and output |
| Sandbox ↔ network | Allowlisted destinations only | Arbitrary internet egress |
| OAuth provider ↔ web | Verified provider response | Callback parameters and state |
| External docs/content ↔ agent | Repository code and approved specs | Pasted code, web pages, API responses, issue text |

## Attacker capabilities

- Can create an account and a room; can invite or be invited.
- Can control the browser, modify JavaScript, replay or forge WebSocket messages, and call HTTP endpoints directly.
- Can guess or spray room IDs and invite tokens.
- Can submit code designed to escape, exhaust resources, scan the network, or exfiltrate secrets.
- Can paste malicious content into code, filenames, chat, or docs to attack other users or an AI agent.
- Can open many sockets, send oversized updates, or spam runs.
- Cannot read server memory, the database, or provider credentials unless a vulnerability gives access.

## Abuse paths and controls

| # | Abuse path | Impact | Controls | Verification |
| --- | --- | --- | --- | --- |
| 1 | Outsider opens a room by ID or guesses an invite token | Data disclosure | Opaque room IDs; hashed, single-use, expiring invites; server-side membership check on every route and WS message | Outsider E2E test; direct API/WS test |
| 2 | Viewer or demoted editor sends edits | Integrity loss | Role check on every document update; role changes pushed to live sockets; server rejects unauthorized ops | Role-revocation E2E test |
| 3 | Socket joins room A and receives room B events | Cross-tenant leak | One channel per room; room ID bound to socket; no global broadcast; fanout filters by membership | Two-room isolation test |
| 4 | Stolen session cookie or WebSocket hijack | Account takeover | httpOnly/secure/sameSite cookie; origin check; session rotation on privilege change; short-lived WS ticket | Auth/WS integration test; manual cookie theft check |
| 5 | User code reads host files, env, or provider credentials | Full compromise | Separate executor; one sandbox per run; no host mounts/env; minimal image; read-only root where possible | Escape test: read `/etc/passwd`, env, host paths; expect denial |
| 6 | User code scans the network or exfiltrates data | Data exfiltration / abuse | Network deny by default; allowlist only when required; DNS and egress logging; output caps | Egress test to a known endpoint; expect blocked |
| 7 | Fork bomb, memory bomb, infinite loop, huge output | DoS | CPU/memory/PID/wall-clock/disk/output limits; process-tree kill; per-user run quota; queue backpressure | Limit tests; verify kill and queue recovery |
| 8 | XSS via markdown, filename, code output, or chat | Account takeover / worm | Escape by default; sanitize markdown with a strict schema; CSP; render output as text; no unsanitized HTML | XSS payload suite; CSP report check |
| 9 | Huge CRDT update, duplicate op, or reconnect storm | Realtime DoS / corruption | 64 KB message cap; Zod validation; op dedupe; state-vector sync; rate limits; slow-consumer close | Fuzz/oversize test; reconnect storm test |
| 10 | Run spam or queue flooding | Cost / DoS | Per-user and per-room run quotas; queue depth alarm; cancellation; provider spend cap | Quota test; queue saturation test |
| 11 | Malicious dependency or postinstall script | Supply-chain compromise | Lockfile; audit; pinned versions; no unreviewed postinstall; isolated CI | Dependency review; audit gate |
| 12 | Prompt injection through pasted code or docs (if AI features are added) | Agent takes destructive action | Treat content as data; isolate tool calls; require human approval for destructive actions; least-privilege tools | Red-team prompt suite |

## Security invariants

- Authorization is server-side and deny-by-default.
- A socket is bound to exactly one user and one room before any document byte flows.
- User code has no path to the host, the database, or another tenant's sandbox.
- Secrets never enter the browser, the sandbox, or logs.
- Every run is bounded in time, memory, CPU, disk, processes, and output.
- Every rendered string is escaped unless it passed a strict sanitizer.
- Every dependency and skill install is audited and pinned.

## Verification plan

- [ ] Authz matrix: owner/editor/viewer/outsider × HTTP/WS actions.
- [ ] Two-room isolation: socket A never receives B's doc, presence, or run output.
- [ ] Role revocation: demoted editor's next op is rejected.
- [ ] Reconnect: state-vector sync converges; no overwrite.
- [ ] Sandbox: host file/env read denied; network egress denied; limits enforced; process tree killed.
- [ ] XSS: markdown, filename, output, chat payloads escaped; CSP active.
- [ ] DoS: oversized message rejected; reconnect storm recovers; run quota enforced.
- [ ] Supply chain: lockfile clean; audit has no high/critical; no unreviewed postinstall.
- [ ] Secrets: scan repo and logs; no tokens, cookies, or code content.

## Open questions

1. Which sandbox provider and region are selected in ADR-0004?
2. Is outbound network required for V1 (package installs, API calls), or can it be fully denied?
3. Are AI features in V1? If yes, add a prompt-injection and tool-permission section before implementation.
4. What is the retention window for run output and deleted rooms?
5. Is there a public demo URL, and what rate limits protect it?
