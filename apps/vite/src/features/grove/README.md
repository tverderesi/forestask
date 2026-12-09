# Grove

The student demo passes in how many trees are earned. The grove does not read
assignments or calculate XP. It owns only the arrangement of earned tree slots
in a 4×4 grid, under the existing browser-local key `forestask.demo-grove.v1`.

## Read path

The [service](service.ts) reads the existing key. The [entity](entities/layout.ts)
validates storage and resolves duplicates or missing positions into free plots.
The [hook](hooks/use-grove.ts) owns editing, persistence and focus. The [view](components/forest-grove.tsx)
renders labels and buttons. The storage shape is unchanged.

## States and invariants

| State | Event | Next state and effect |
| --- | --- | --- |
| Idle | Choose an earned tree | Selected; eligible plots can be activated. |
| Selected | Choose same tree or press Escape | Idle; restore focus to the selected tree’s plot. No write. |
| Selected | Choose an empty plot | Idle; move the tree, save once, announce the destination. |
| Selected | Choose an occupied plot | Idle; swap both trees in one change, save once, announce both. |
| Selected | Earned count drops below the selected slot | Idle; discard the selection. No write. |
| Idle after edit | Undo | Idle; restore the last layout, save once, return focus to the original plot if visible. |
| After edit or undo | A write fails | Keep the new in-memory layout; explain it will not persist. |

- Each visible plot holds at most one earned tree. An edit cannot create a tree
  or grant XP.
- Moves and swaps keep preferences for hidden slots. If a hidden tree returns
  to an occupied plot, choose a free plot instead of displacing a visible tree.
- Undo is one step and session-local. No servers, accounts or new storage keys.

Run the Vite tests and verify a move, an occupied-plot swap and undo using
keyboard controls. Reload and confirm the last saved layout, not the pending
selection or undo history, is restored.
