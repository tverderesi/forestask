# Private assignment storage: Mongo draft

The unused adapter in `apps/server/src/student-progress-storage/mongo-assignments.ts`
implements the existing assignment domain with the Mongo driver shipped with
Mongoose. It is not mounted by either frontend or backend. It does not open a
connection, read environment variables, or use legacy databases or credentials.

## Data and ownership

- Use a fresh, dedicated database named `forestask_student_progress` and collection
  `assignments_v1`; the factory rejects any other database name. Before accepting
  operations, it requires a unique, binary-collation index on `(ownerId, id)`.
  Keep that index under schema migration control before activation.
- Wire the adapter to the verified, request-scoped student identity resolver,
  not to decoded claims, legacy roles, request body, or test fixtures. A caller
  supplies a credential and never specifies a database owner. The service
  returns a progress view or an assignment ID and version, not a raw record.
- Read each record by the verified owner and assignment ID. A missing or
  foreign assignment yields the same not-found response. Read active records
  from the primary and derive XP/trees from completion state; do not persist
  an independent XP balance. Removing a completed task removes its XP;
  the owner can restore it at the current revision.
- Insert creates under the unique key and returns a conflict on duplicate.
  Changes read one owned record and atomically replace it only if owner, ID
  and expected version still match. Use a majority-acknowledged write, no
  upsert, and `matchedCount` (not `modifiedCount`) even for no-ops. On conflict
  refresh and let the user decide; never replay on a newly read version.
- Separate future schema/data migration privileges from routine API access.
  Bind only a new credential scoped to the new database. Do not use this
  adapter to connect to the retired account backend.

See [MongoDB's atomic write semantics](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/)
and the [Node driver replacement contract](https://www.mongodb.com/docs/drivers/node/current/crud/update/replace/).

## Verification and rollout gate

Run the synthetic contract tests without a database:

```sh
corepack pnpm@8.15.9 --filter forestask-server exec node --import tsx --test src/student-progress-storage/mongo-assignments.test.ts
```

The tests model two synthetic owner sessions and check the exact Mongo filter,
duplicate handling, stale writes (including racing no-ops), revocation boundary
denials, and XP/remove/restore. They use a deterministic collection stub, not a
Mongo daemon. Before enabling access, repeat these cases on a disposable Mongo
replica set with synthetic data only; prove the index, durable process restart
and replication behavior, and signed-session denial before persistence access.
Define a bounded per-owner workload, account deletion and tombstone retention,
backup and verified recovery, and behavior when a write outcome is unknown.
Do not log credentials, internal index errors, owner IDs or record contents.
