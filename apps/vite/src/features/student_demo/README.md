# Student demo

The public home page links to the standalone workspace at `/demo`. Former
`/#student-demo` bookmarks replace their location with `/demo` before the landing
shell mounts. Going between pages does not change the browser origin. This feature owns
browser-only data under the existing
forestask.student-demo.v1 key. It has no account session, network cache, or
relationship to the legacy task store.

## Read and write paths

The [service](service.ts) validates browser storage and owns its key. The
[assignment hook](hooks/use-assignments.ts) owns reads/writes; the
[browser hook](hooks/use-assignment-browser.ts) selects the visible slice,
and the [editor hook](hooks/use-assignment-editor.ts) coordinates actions and
focus. [Pure selectors](entities/assignment-view.ts) compose status, subject,
activity and deadline filters, then sort and paginate without mutating the
saved list. The deadlines summary, XP and grove use the whole assignment list.

## States and invariants

| Current state | Event and guard | Next state | Effect and owner |
| --- | --- | --- | --- |
| Uninitialized | Browser data is readable and the core list validates | Loaded | Service returns parsed cards. Missing or invalid optional metadata is dropped; a saved empty list stays empty. |
| Uninitialized | No data, denied storage, invalid JSON or invalid core shape | Loaded with defaults | Service uses fresh sample cards. The assignment hook reports a storage warning if writing fails. |
| Closed | Edit a currently visible card | Editing that card | Editor hook mounts its uncontrolled form and focuses the title. |
| Editing or adding | Submit with invalid details | Editing or adding | Entity rejects details. Editor hook leaves the assignment untouched, shows a localized message and focuses the title. |
| Editing | Submit valid details for the active card | Closed | Reducer updates only card details. The editor hook announces the update and returns focus to the edit button on its new page. |
| Editing | Cancel, change page/filter/sort, or delete | Closed | No unsaved details are stored. Cancel restores edit-button focus; deletion focuses Undo. |
| Loaded | Add, edit, complete, reopen, delete or undo an assignment | Loaded | The reducer updates memory; the assignment hook attempts one storage write per committed task-list change. |
| Loaded | Complete an open card and cross one or more XP thresholds | Reward shown | The editor announces newly earned trees; the grove meter targets the next threshold. Visiting the grove is optional and focuses its heading. |
| Reward shown | Reopen, delete, undo deletion, or complete another card without reaching a threshold | Loaded | Clear the temporary reward. Derive the grove and meter from the current full task list. |
| Browsing | Open a card from Next assignment or Deadlines | Target visible and focused | Keep existing filters if the card matches. Otherwise reset filters, preserve sort, and open the page containing that card. No storage write. |
| Browsing | Toggle the focused card so it no longer matches Open or Completed | Focus follows the remaining results | Keep the active filters. Move focus to the nearest visible card, or the Assignments heading if none remain. Only the toggled card changes completion and XP. |
| Browsing | Filter or sort changes | First results page | Browse changes are temporary. No task or XP data changes. |
| Browsing | Add, delete, edit or undo changes the results | Valid page | Add clears the form. Add, save and undo reveal the affected card on its sorted page, keeping matching filters and clearing filters only if they would hide that card. Deletion clamps by result count. Undo restores focus to the restored card’s edit action. |
| Loaded | Storage write fails or succeeds after a subsequent edit | Loaded | The hook shows or clears the storage warning. Failure never erases current in-memory tasks. |

- Completion, XP, assignment ID, and earned-tree slots are independent of
  editing details. Deleting and undoing restores the card only once.
- A malformed optional field must not reset older cards or drop XP. A malformed
  core list cannot reach the view.
- The overview prioritizes the oldest overdue open task, then the nearest upcoming task, then the first open task without a deadline. It ignores active filters and never completes a task on its own.\n- The grove reward notice is never saved or replayed on reload; the meter is derived from saved tasks and disappears after the last threshold. No separate award is written and no bonus XP is added.\n- Activity labels translate; user-authored instructions do not. Instructions
  are rendered as text, collapsed by default, and independently keyboard operable.
- An edited card is identified by ID, not list index. A submit for a stale
  editor cannot save to a different card.

## Verify

On a narrow screen, activate **Add an assignment** in the demo navigation.
Focus moves to the form heading, then Tab reaches the name field. The jump
never changes assignments, filters or earned XP. In Deadlines, activate a title
that is on another assignment page. The demo reveals and focuses that card's
checkbox without completing it, keeps the sort, and clears filters only if
they hide the card. This does not write task data or award XP.

Run `corepack pnpm@8.15.9 --filter vite exec vitest run --maxWorkers=2`.
Use six disposable cards, navigate to page two, apply a status or detail
filter, and verify the result resets to page one without changing saved cards
or XP. Clear filters, delete the last card on page two, then undo and verify
the restored card is visible and focused. Repeat with a completed card, change
the status filter to Open before undoing, and verify the status filter resets
but sorting remains unchanged, the restored card is still complete, and its XP
is restored exactly once. With title sorting and a subject filter, rename a
completed assignment so it moves to the next page; change its subject so it
would be filtered out. Verify the edited card stays visible and focused, sort
and completion are unchanged, and the edit survives reload. The built public
app test in [public-app.integration.ts](../../../e2e/public-app.integration.ts)
uses fictional tasks at 360px. This covers only browser-local parity; sign-in
and cross-device isolation are tracked separately.

Boundary, reducer and storage cases are in
[assignment.test.ts](__tests__/assignment.test.ts). The add/edit, persistence,
focus/undo, localization and grove flows are in
[student-demo.test.tsx](../../test/features/student-demo.test.tsx).

## Presentation

The editor and filters use Tessellate Field to wire each label to its own
control. The editor also associates its localized validation message on error.
Forestask owns field layout, filter choices, validation, focus, and storage.

The demo reuses the original Florestarefa meadow artwork (legacy backgrounds
`4.png` and `0.png`, resized as WebP) for the day and night palettes. The scene
is decorative and scoped to `/demo`. CSS handles staggered card entrances,
instruction reveals, and a brief completion bounce. Reduced motion keeps the
same controls and feedback without the movement. No animation controls state.
