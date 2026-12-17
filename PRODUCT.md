# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Small groups who are already in the same conversation and now need the same file open: two developers pairing on one function, a mentor and a student working through an error, a three-person team dividing a migration, an interviewer watching a candidate write. They meet on a call or in a chat, they are not in the same room, and they are tired of screen sharing, pasting snippets, and asking "can you scroll up?".

## Product Purpose

Open one workspace, hand someone the link, and type in the same file at the same time. Everyone sees the same tree, the same text, and where the other person's cursor sits, within a few hundred milliseconds. Work survives a dropped connection and a closed laptop because the shared text is a CRDT, not a last write wins document. Success means two people edit a file for a minute and neither reaches for screen sharing again.

## Positioning

Rooms are organised around a shared project tree rather than a single browser-tab document, and access is negotiated per person: outsiders request a seat, the owner approves them as an editor, and can demote anyone to viewer later. Nothing else is required to start: no extension, no terminal, no self-hosting.

## Operating Context

Used in a browser during a call or a pairing session, usually next to a chat window. Sessions last minutes to a few hours. The editor is the product, so chrome stays small and the connection state, who is here, and who is typing where are always visible. Some rooms are opened once and abandoned; some are kept for a week of work.

## Capabilities and Constraints

- Email and password accounts. Workspaces are public (listed for discovery, access still requested) or private (link only).
- Roles are owner, editor, and viewer. The server enforces every read, write, save, and websocket auth check; hiding a button is never the check.
- Files and folders live in a tree. Files can be created, renamed, deleted, and saved with a history of the last 50 revisions.
- Live text, named cursors, selections, and presence run on Yjs over Hocuspocus. The editor is Monaco.
- The web app deploys to Vercel; websockets need a separate always-on Node service.
- Code execution in a sandbox, comments, and follow mode are not built yet.

## Brand Commitments

Name: Qubit. The lockup is an acid square holding two opposed carets that face each other across a single line, joined to the word `qubit` set in Bricolage Grotesque at tight tracking. The owner has rejected three earlier looks by name: the bordered mono label with a dot, a dark rounded-square mark with a bracket glyph, and a generic dark "IDE" window with traffic lights and a green LIVE pill. Those must not return in any form.

The palette is a near-black ground (`#0c0f0d`) with an off-white ink (`#eceee8`) and one signal green (`#ccf54e`) reserved for actions and for the caret of the person whose seat you are watching. There is no second accent, no status pill, and no words like "live" or "synced" used as decoration.

Type: Bricolage Grotesque for display and Familjen Grotesk for text, both self-hosted from `public/fonts`. JetBrains Mono only for code and for measured labels.

## Evidence on Hand

No customer quotes, logos, benchmarks, or press exist. Numbers shown in the interface must come from the working product or be labelled as sample data.

## Product Principles

1. The file is the hero. Interface that competes with the text is a bug.
2. Show the truth of the connection, the people, and the permissions instead of decorating around them.
3. Every screen answers "what do I do next" for a first-time visitor within one glance.
