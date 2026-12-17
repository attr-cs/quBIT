# SPEC-platform — Qubit V1

- **Status:** Draft for build
- **Owner:** Dhruv
- **Repo:** https://github.com/attr-cs/Qubit
- **Target:** production-quality public deployment; Vercel for web, one Node service for realtime

## 1. Product

Qubit is a browser-based collaborative coding workspace. A small team opens the same project, edits the same file, and sees each other's cursors, selections, presence, and project changes without passing files or screenshots around.

The product is not a general chat app and not a full IDE. The wedge is **a shared file that feels alive**: one workspace, one file tree, one editor, visible collaborators.

## 2. Jobs to be done

| User | Job |
| --- | --- |
| Pair programmer | Explore one file together with live edits and cursors |
| Remote team | See who is online, which file they are viewing, and what changed |
| Mentor / classroom | Guide a learner through code with shared context |
| Interviewer | Solve a problem with a candidate in one browser tab |
| Hackathon team | Create a project, add files, and start building together |
| Open-source maintainer | Walk a contributor through a tricky file without screenshots |

## 3. V1 scope

### Must ship

**Accounts and sessions**

- Register with name, email, password; sign in; sign out.
- Session is httpOnly, secure in production, and verified on the server for every protected page and API.
- Display name and deterministic avatar color.

**Workspaces**

- Create a workspace with a name; rename it later.
- Public or private visibility.
- Public workspace: anyone signed in can join as editor.
- Private workspace: anyone signed in can request access; owner approves or rejects.
- Owner sees a request inbox with pending requests.
- Members list with owner / editor / viewer roles.
- Remove a member (except the owner).
- Opaque workspace and file IDs; no sequential IDs in URLs.

**Files**

- Nested folders and files.
- Create folder, create file, rename, delete.
- File type inferred from extension; language shown in the editor.
- Empty, loading, error, and permission-denied states.
- Monaco editor with syntax highlighting, line numbers, minimap, and a custom Qubit theme.
- Tabs for open files; close a tab; unsaved/saved indicator.
- Ctrl/Cmd+S saves the current file; autosave is a later enhancement.

**Multiplayer**

- Yjs document per file, synchronized through a dedicated Hocuspocus WebSocket service.
- Remote cursor and selection rendering with collaborator name and color.
- Presence: who is online in the workspace, which file they are viewing, and whether they are editing.
- Project activity: file/folder creates, renames, deletes, membership changes, and saves appear without a manual refresh.
- Connection state: connecting, connected, reconnecting, offline, closed.
- Reconnect resyncs the latest state instead of overwriting the document.
- Viewer role is read-only in the UI and rejected by the realtime authorization path.
- Cross-workspace isolation: a token for workspace A cannot open a file in workspace B.

**Team workflow (thin V1)**

- Activity feed in the workspace rail.
- Revision history for a file's saved manual checkpoints; restore is deferred.
- Owner can approve/reject access requests from the UI.

**Landing and auth surfaces**

- Public landing page that explains the product with a real interactive-feeling editor preview.
- Sign-in and registration pages with useful errors.
- Responsive read-only mobile experience; editing is desktop-first.

### Deferred

- Code execution / sandbox runner.
- Comments and inline discussions.
- Follow mode.
- Voice/video.
- AI assistance.
- Billing, organizations, marketplace.
- Drag-and-drop file moves.
- Image/binary uploads.
- Self-hosted deployment.

Deferred items go in `tasks/plan.md`; they do not expand V1 in place.

## 4. Core flows

### First run

1. Land on `/`, understand the product in under 10 seconds, choose **Start a workspace**.
2. Register or sign in.
3. Create a workspace (name + visibility).
4. Land in the workspace with an empty file tree and a clear **New file** action.
5. Create `index.ts`; editor opens; write; press Ctrl/Cmd+S; see saved state.
6. Open a second browser, sign in as another user, join the public workspace, open the same file.
7. Both users see each other's name, color, cursor, selection, and presence.
8. Rename a file or create a folder; the other browser updates without a refresh.

### Private workspace

1. Owner creates a private workspace.
2. Visitor opens the public workspace URL, sees the locked state, and requests access.
3. Owner opens **Requests**, approves.
4. Visitor becomes an editor and can open files.
5. Owner changes the visitor to viewer; visitor's editor becomes read-only.

### Reconnect

1. Two users are editing. One loses network.
2. The editor shows `reconnecting`, preserves local edits, and stops claiming `connected`.
3. On return, the provider resyncs; both clients converge; no text is lost.
4. If the token expired, the client fetches a new token and reconnects.

## 5. UX states

Every surface must handle: loading, empty, error, permission denied, reconnecting, offline, read-only, and not-found.

- No spinner without a message after 2 seconds.
- Empty workspace has one primary action, not a dashboard of cards.
- Errors say what happened and what to do next.
- Destructive actions confirm and name the target.
- Keyboard: tabs, dialogs, and the editor are reachable; focus is visible; Escape closes overlays.
- Contrast meets WCAG AA; connection and save status use `aria-live`.
- Motion is 120–220 ms and respects `prefers-reduced-motion`.

## 6. Architecture

```text
apps/web (Next.js 16, Vercel)
  ├─ App Router pages, server components, API route handlers
  ├─ Better Auth (email/password, session cookie)
  ├─ Monaco + Yjs client
  └─ Drizzle + libSQL client

realtime/ (Hocuspocus 4, Render/Fly/Railway)
  ├─ verifies short-lived JWT on connect
  ├─ authorizes workspace/file membership
  ├─ loads/stores Yjs state in libSQL
  └─ fans out document + awareness updates

libSQL (local file in dev, Turso in production)
  ├─ auth tables
  ├─ workspaces, members, join requests
  ├─ files, file_documents, activity_events, file_revisions
```

### Trust boundaries

- Browser is untrusted. Every mutation re-checks session, workspace membership, and role on the server.
- Realtime token is signed and short-lived; it contains user, workspace, file, and role. The realtime service verifies it and checks the document name against the file.
- Database credentials and `REALTIME_SECRET` never reach the browser.
- Monaco renders text, not HTML. File names and activity metadata are rendered as text, never `dangerouslySetInnerHTML`.

### Data model

- `user`, `session`, `account`, `verification` (Better Auth)
- `workspaces` (id, name, visibility, ownerId, timestamps)
- `workspace_members` (workspaceId, userId, role, createdAt)
- `join_requests` (workspaceId, userId, status, message, timestamps)
- `files` (id, workspaceId, parentId, name, type, language, content, timestamps)
- `file_documents` (fileId, yjsState, updatedAt)
- `activity_events` (workspaceId, actorId, type, targetType, targetId, metadata, createdAt)
- `file_revisions` (fileId, actorId, content, createdAt)

### Realtime protocol

- Document name: `file:<fileId>`.
- Workspace presence name: `workspace:<workspaceId>`.
- Awareness state: `{ user: { id, name, color }, activeFileId, editing }`.
- Yjs updates are binary; the provider handles sync and reconnect.
- Workspace activity broadcasts are stateless JSON messages; clients refetch the tree/activity on receipt.

## 7. Security requirements

- Server-side authorization on every API and every realtime connect.
- No workspace data in a response unless the requester is a member.
- Viewer cannot write through the API, the UI, or the realtime provider.
- Join requests are unique per user/workspace and only the owner can resolve them.
- File names are validated (length, no path separators, no `.`/`..`).
- All SQL is parameterized through Drizzle.
- Auth rate limiting enabled; mutation routes check `Origin`.
- Cookies are httpOnly, `secure` in production, `sameSite=lax`.
- No secrets, tokens, or file contents in logs.
- CSP allows Monaco's worker/CDN only if required; otherwise self-host workers.

## 8. Performance budgets

| Path | Budget |
| --- | --- |
| Landing → auth | p95 < 1.5 s on a warm deployment |
| Workspace shell interactive | p95 < 2 s |
| File open → editor interactive | p95 < 1.5 s |
| Keystroke → remote cursor/text | p95 < 250 ms same-region |
| Presence heartbeat | 5 s |
| Reconnect + resync, 1 MB doc | p95 < 2 s |
| Initial JS for workspace route | < 450 KB gzip excluding Monaco workers |

## 9. Acceptance

- [ ] Register, sign out, sign in, and refresh preserve the session correctly.
- [ ] Create public and private workspaces; rename; toggle visibility.
- [ ] Public join works; private request appears in owner inbox; approve/reject works.
- [ ] Owner/editor/viewer enforced on the server; viewer is read-only.
- [ ] Nested folders/files create, rename, delete; refresh preserves them.
- [ ] Monaco opens, syntax highlights, saves with Ctrl/Cmd+S, and shows saved state.
- [ ] Two browsers edit the same file and converge; cursors and selections carry names/colors.
- [ ] Presence shows online users, active file, and editing state.
- [ ] File/folder/member changes appear in the other browser without a manual refresh.
- [ ] Disconnect/reconnect preserves edits and shows the correct status.
- [ ] A token for workspace A cannot open a file in workspace B.
- [ ] `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build` pass.
- [ ] A Playwright multi-user smoke test passes.
- [ ] Deployed web and realtime URLs work with production env vars.

## 10. Open decisions

- Production database: Turso vs. a persistent-disk libSQL deployment. Default: Turso.
- Realtime host: Render vs. Fly. Default: Render, because WebSockets and a simple Node service are first-class.
- Comments/follow mode: deferred until Stage 01 + 02 are stable.
