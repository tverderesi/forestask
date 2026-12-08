# Student demo transitions and invariants

This feature owns browser-only data under the existing
forestask.student-demo.v1 key. It has no account session, network cache, or
relationship to the legacy task store.

| Current state | Event and guard | Next state | Effect and owner |
| --- | --- | --- | --- |
| Uninitialized | Browser data is readable and the core list validates | Loaded | Service returns parsed cards. Missing or invalid optional metadata is dropped; a saved empty list stays empty. |
| Uninitialized | No data, denied storage, invalid JSON or invalid core shape | Loaded with defaults | Service uses fresh sample cards. The assignment hook reports a storage warning if writing fails. |
| Closed | Edit a currently visible card | Editing that card | Editor hook mounts its uncontrolled form and focuses the title. |
| Editing or adding | Submit with invalid details | Editing or adding | Entity rejects details. Editor hook leaves the assignment untouched, shows a localized message and focuses the title. |
| Editing | Submit valid details for the active card | Closed | Reducer updates only card details. The editor hook announces the update and restores focus. |
| Editing | Cancel, hide through a filter, or delete | Closed | No unsaved details are stored. Cancel restores edit-button focus; deletion focuses Undo. |
| Loaded | Add, edit, complete, reopen, delete or undo an assignment | Loaded | The reducer updates memory; the assignment hook attempts one storage write per committed task-list change. |
| Loaded | Storage write fails or succeeds after a subsequent edit | Loaded | The hook shows or clears the storage warning. Failure never erases current in-memory tasks. |

- Completion, XP, assignment ID, and earned-tree slots are independent of
  editing details. Deleting and undoing restores the card only once.
- A malformed optional field must not reset older cards or drop XP. A malformed
  core list cannot reach the view.
- Activity labels translate; user-authored instructions do not. Instructions
  are rendered as text, collapsed by default, and independently keyboard operable.
- An edited card is identified by ID, not list index. A submit for a stale
  editor cannot save to a different card.

Boundary, reducer and storage cases are in
[assignment.test.ts](__tests__/assignment.test.ts). The add/edit, persistence,
focus/undo, localization and grove flows are in
[student-demo.test.tsx](../../test/features/student-demo.test.tsx).
