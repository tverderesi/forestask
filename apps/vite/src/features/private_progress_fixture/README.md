# Private progress transport and browser rehearsal

This feature is fixture only. No public route, real identity provider, real account
data, or credential persistence. The public demo does not import it.

| State | Event | Result |
| --- | --- | --- |
| New fixture session | Connect or reconnect | Remount the provider and read current progress |
| Ready (cookie-account fixture only) | Add/edit | Validate title, subject and date; stable draft ID or exact displayed assignment version; no optimistic XP or automatic mutation replay |
| Ready (cookie-account fixture only) | Confirm delete → undo | Acknowledged tombstone receipt only; restore exact ID/version once; reread authoritatively, no guessed version |
| Ready | Complete or reopen | Send one assignment write, then read authoritative XP and earned plots |
| Ready | Choose a tree, then a destination | Send one versioned grove move. The fixture API resolves swaps; reread progress and layout. |
| Selected | Choose the same tree or press Escape | Clear selection without sending a write. |
| Saving | Conflict or unavailable outcome | Clear the old view; refresh only, never auto-replay the write |
| Loading or saving | Account changes | Cancel in-flight work and discard late results |
| Any request | Session expires or is revoked | Hide previous progress; on the cookie-account page return to account reconnect, unmount provider and discard draft/undo; no replay |

A dispatched write may still have committed even if the caller cancels or loses its reply.
Requests are same-origin and uncached. Only a validated snapshot determines displayed XP.

For a local browser rehearsal, start Vite bound to loopback, then open
`http://127.0.0.1:5173/e2e/private-progress-fixture.html`. Select a fictional
student, complete and reopen the task, switch students, expire the session and
reconnect. Both fixture students use the same assignment ID but have independent
progress. The fixture transport handles requests in memory; nothing is saved across
reload or sent to a server. The page only mounts in a loopback dev session and is
not a Vite production entry.

Vitest covers account switches with a delayed response, stale writes, expiry and
the validation boundary. The separately signed loopback rehearsal exercises the
same client service against disposable MongoDB. Neither proves live identity
integration or real student-data cutover.

The fixture transport also validates grove reads and versioned moves against
`/student/progress/grove`. It rejects duplicate/out-of-range plots, unexpected
fields and invalid move receipts. Grove versioning is independent of assignment
versions; the client sends no owner or XP. Conflicts and uncertain outcomes
are never automatically retried. The fixture page mounts localized keyboard-accessible plot controls only after
both reads succeed. Moving a tree cannot earn XP. Reopening an assignment can
hide a tree without removing its saved placement; completing it again restores
the placement. Changing accounts and expired sessions hide the complete old
view. The opt-in signed proof uses two isolated 390px browser contexts, verifies
reconnect, a stale write plus explicit refresh without replay, and reads the
final per-owner layouts from disposable MongoDB.

The signed and in-memory completion-only fixtures intentionally do not advertise
creation/editing. The separate cookie-account UI exposes add, edit, confirm
soft-delete and undo. New drafts keep a single locally generated UUID in memory
across unclear replies; a refresh never replays a write, and seeing that ID means
the existing server row is used instead of generating a replacement. Edit
retains the unsaved draft across a refresh but refuses a stale version until
the user closes/reopens the latest row. Undo is only the last acknowledged
deletion version in the current mounted session, not a historical recycle bin;
unknown deletion or restore replies require refresh and cannot be automatically
retried. A successful deletion of a completed task reduces XP, restore recovers
its original status. Session remount discards drafts and undo. The two-account
HTTPS browser rehearsal exercises actual forms/mutations, XP and owner denial
on isolated disposable Mongo storage; no real student account or public route.
