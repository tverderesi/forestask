# Student progress retention rehearsal

This feature has no schedule, database, deletion operation, or public route.
The [report](retention-report.ts) classifies caller-provided tombstone times
and returns only aggregate counts. A malformed or future timestamp always
needs review. Expired undo eligibility is not authorization to purge.

The [backup rehearsal](__tests__/backup-rehearsal.test.ts) restores a synthetic
snapshot and replays an ordered deletion ledger. A missing or out-of-order
event fails closed. Replay never resurrects deleted XP or removes a second
owner's card with the same ID. This is not a production restore adapter.

```sh
corepack pnpm@8.15.9 --filter forestask-server exec node --import tsx --test src/student_progress_retention/__tests__/retention-report.test.ts src/student_progress_retention/__tests__/backup-rehearsal.test.ts
```

Decisions about the Undo window, account deletion, backups, and a recovery
drill remain in the [retention policy draft](../../../../docs/student-progress-retention.md).
