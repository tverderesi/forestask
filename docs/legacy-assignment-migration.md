# Legacy assignment migration runbook

**Decision (2027-01-02): no legacy data migration required.** The project
owner confirmed the old app had no users. New accounts start fresh in a
separate store. The sample data remains sample data; do not access, import,
modify or delete legacy records. This is a product-owner decision, not an
independent inventory proving every legacy datastore empty.

The remaining runbook describes a conditional, historical migration path. It
is not active work or approval to export, import, delete, or contact anyone.

## What the repository establishes

- The [legacy client](../apps/client/src/context/AppFunctions.tsx) reads tasks
  from a separate HTTP service configured by `REACT_APP_FAKE_SERVER`. It also
  reads levels and a user-shaped record from that service. The code does not
  identify the configured host, confirm who owns it, or establish how a
  legacy task belongs to a particular person. Do not assume the user-shaped
  response identifies a task's owner.
- [The checked-in JSON](../apps/client/db.json) is the sample store. Its card
  keys include ID, title, content, subject, type, checked, XP and deadline,
  but no per-card account identifier. Never use it as a real export or
  create real accounts from it.
- The legacy account GraphQL service is separate and unavailable; it is not
  a source for the old cards, and must not be restored for this migration.

## Decision 1: Does a real source exist?

Ask Thomás: **“Was there a separate Forestask task service with real
assignments to preserve? If so, who controls it, and may I check only its
deployment and backup metadata to identify an export path?”**

Use only approved operator metadata, not public task URLs, logs containing
record bodies, credentials, or anonymous API requests. If the owner confirms
there is no real source, record “no data to migrate,” leave the sample data
out, and skip the rest of this runbook. If unknown, keep the item unresolved.
If a host exists but ownership or the retention obligation is unclear, stop.

## Decision 2: Can records be migrated safely?

Before handling actual records, get separate explicit approval for the exact
source/export, verified account mapping authority, permitted fields, secure
staging destination, retention window, and deletion of working copies. Ask the
operator to generate the minimum read-only, encrypted export in their own
approved storage; do not request records or credentials in chat. Leave the
original source unchanged. Keep old IDs scoped to their source and use a
verified, one-to-one ownership map. Never guess ownership from titles, emails,
names, or a global user record. Quarantine unmatched or ambiguous rows outside
the target. Exclude free text (`content`), type, and other nonessential fields
unless there is an explicit need and approval.

## Synthetic rehearsal and read-only dry run

1. First use made-up fixtures (including duplicate IDs, orphan owners,
   impossible dates, completed and open cards, and an existing target edit) in
   an isolated, non-production workspace. Use fictitious account mappings.
2. Inventory record counts and source versions without logging task titles,
   dates or identities. Validate, per approved account, unique scoped IDs,
   field lengths, calendar dates without timezone shifting, boolean completion,
   and mapping coverage. Separate imported, skipped, already imported and
   quarantined counts. The sums must reconcile to the source snapshot.
3. Agree on XP policy. Legacy XP was summed over checked cards. Compare source
   totals and forest thresholds with the new completion-derived model, flag
   nonnumeric or unexpected XP, and require a decision on discrepancies
   rather than inventing history or letting per-card XP bypass server rules.
4. Run twice against the same snapshot. The second pass would create zero
   additional assignments, completions or XP. Test two synthetic student
   accounts: neither can read or change the other's data. Respect existing
   target edits; never overwrite them silently.
5. For real data, run the same checks against the approved export with a
   read-only destination dry run. Share only counts and categorized exceptions;
   require approval of reconciliation and a specific pilot batch before writes.

## Cutover and rollback

Before a write, confirm healthy tested account authorization, a target backup
with a verified restore procedure, retention limits, an import manifest and a
rollback rehearsal. Tag every imported row for its batch. Keep the old source
read-only/unchanged and the public demo separate. Pause on unexpected counts,
access leakage, duplicate XP, failed restores or unmapped owners. Roll back
only untouched rows from that batch; if a row has a later edit, stop and
reconcile instead of erasing it. Check counts, dates, edits, access boundaries
and XP after rollback. Retire the old app only by separate approval after
equivalent flows, tested fallback and secure cleanup of working copies.

## Tested migration boundary

`apps/server/src/student-progress-migration` implements a synthetic-testable,
dry-run-first migration core. There is no HTTP route, implicit database, real
export reader, or production write command. The existing student progress
domain remains authoritative for validation, completion and XP. Run:

```sh
corepack pnpm@8.15.9 --filter forestask-server exec node --import tsx --test src/student-progress-migration/legacy-migration.test.ts
```

Normalize the source into bounded batches of at most 500 candidate cards with
operator-attested `legacyOwnerId` per card and a verified one-to-one mapping to an
active, eligible new student account. A generic user record, legacy JWT,
email/name match, demo contract or unverified browser state is not evidence.
The original export must be protected; only IDs and minimal fields approved
for the isolated importer are projected. Current fixture tests fabricate
their owner IDs and do not read the checked-in sample store.

The input accepts canonical date-only deadlines. For ISO timestamps, date
truncation is blocked unless the source owner establishes that the stored UTC
date represents the student's actual calendar deadline. Otherwise normalize
using independently verified timezone context before passing a date-only
string. The legacy card shape has a checked flag but does not establish a
completion instant. Completed rows are quarantined by default. The phase can
represent them as *observed complete as of the snapshot* only after explicit
policy approval; this does not claim the student completed it at that time.
Checked cards whose legacy XP differs from the new server award are
quarantined even if their completion state is confirmed; no silent pro-rating
or historical XP override is implemented. Open cards award nothing.

| State | Guard | Result |
| --- | --- | --- |
| Candidate / quarantined / already imported | Valid shape, unique ID within source, independently verified owner, accepted date/completion semantics, no target conflict | Aggregate-only report; no writes |
| Reviewed → applied | Exact current plan ID, zero quarantined rows, one atomic transaction | Only add assignments; attach source fingerprints and guarded rollback receipts |
| Applied → applied | Exact approved batch retried | No additional rows or XP |
| Applied → rolled back | Every row still matches the batch digest and receipt | Remove only those untouched owner/ID pairs in one atomic transaction |
| Applied → unchanged | Any later edit, ownership/receipt change, missing record, or conflict | Reject the entire rollback, reconcile manually |

Invariants: the assignments and receipts are committed together; source IDs
are namespaced and a remap cannot silently duplicate progress; XP is derived
from the target assignment completion exactly once; an existing target never
gets overwritten; reports contain no titles, dates, account IDs or legacy IDs.
Plan IDs and rollback digests are internal audit handles and not authorization
tokens. Keep them and the manifest private; retain only as long as required.
Future production infrastructure must honor the atomic store port, enforce
authoritative enrollment and export provenance, scope reads to the approved
batch keys, and test using an isolated replica set with the real persistence
adapter. Test migration and rollback against a safe copy only, and obtain the
separately reviewed exact pilot and cutover approvals.


### Persistence rehearsal

CI also starts a new loopback-only replica set with temporary storage and
runs `replica-set-rehearsal.integration.ts`. The fixture deliberately rejects
the final batch-manifest insert and checks that the earlier assignment and
receipt inserts were not committed. It then checks persistence after
reconnecting, isolated totals for two synthetic accounts, a fully rejected
rollback after an edit, and removal of only the unchanged batch. The fixture
uses [MongoDB session transactions](https://www.mongodb.com/docs/drivers/node/current/crud/transactions/).
The adapter is kept inside the test; its unscoped reads are **not** a
production import implementation.
