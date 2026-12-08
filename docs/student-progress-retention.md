# Draft: retention and recovery for private student progress

Nothing in this draft scans or changes live student records. The dry-run
helper accepts supplied timestamps and returns counts only. The 24-hour
window in tests is a fixture, not a production setting.

## Assignment undo is not account deletion

- While an assignment is eligible for Undo, restoring it must use the same
  owner, assignment ID and current version. Show the expiry before relying
  on it in the UI, and enforce the same cutoff on the server.
- An elapsed undo window is not authorization to purge. First run a read-only
  inventory that exposes only aggregate counts. Set a retention schedule and
  exception process before enabling any worker. Unknown dates and future
  timestamps must go to review, not to a deletion queue.
- Test a restore racing a purge with synthetic records. A future purge must
  compare the same owner, assignment ID, revision and deletion timestamp so a
  restored or re-deleted row is never removed on the basis of an old read.
  Do not enable purging until purged IDs cannot be recreated as the same
  logical assignment and accept stale writes. No Mongo TTL index on the
  assignment collection while these requirements remain open.

## Decisions before rollout

- Agree on the Undo period, what qualifies for a hold, and how account
  deletion and a verified student export are requested and confirmed.
  Account deletion requires revoking all sessions before removing progress;
  a single expired session is not an account deletion request.
- Agree on backup access, distinct backup expiry, and a recovery check.
  Rehearse with synthetic accounts: an approved deletion must not silently
  reappear after a backup restore. Keep only the minimal protected metadata
  necessary to prevent resurrection and explicitly set its expiry.
- Keep the current demo and legacy service independent. This draft does not
  choose a production policy, activate retention jobs, or authorize import
  or inspection of legacy records.

## Synthetic backup rehearsal

The in-memory CI fixture snapshots completed assignments for two students.
After one student deletes an assignment or their account, the rehearsal
restores the earlier snapshot to an isolated view and replays deletion markers.
It verifies that removed XP does not return and that the second student's
same-ID assignment is unaffected. A gap, duplicate sequence or misordered
marker makes the rehearsal fail closed.

A real recovery must verify the backup's own coverage and the deletion
ledger's completeness independently, before serving recovered data. The
fixture trusts synthetic sequence boundaries supplied by the test. It does
not handle real backup files, guarantee durability, or decide how retention
markers are protected and expired. Keep recovered data isolated until those
checks and a separate recovery drill pass.
