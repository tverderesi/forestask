# Legacy progress migration rehearsal

There is no importer CLI, HTTP route, production connection or automatic
migration. Use disposable records and approved fictional owner mappings.
Only the existing assignment domain can assign progress and XP.

- [Planner](legacy-plan.ts): validates source rows and one-to-one ownership,
  classifies conflicts, and reports aggregate counts without writes.
- [Batch coordinator](migration-batch.ts): accepts the exact reviewed plan,
  applies new rows, receipts and the batch manifest together on an atomic
  store, and refuses rollback if any imported row or receipt is ambiguous,
  edited, or no longer belongs to the batch.
- [Replica-set test](replica-set-rehearsal.integration.ts): connects only to the
  runner's disposable loopback replica set and generates a random fixture
  database. Its test adapter is not suitable for production.

```sh
corepack pnpm@8.15.9 --filter forestask-server exec node --import tsx --test src/student-progress-migration/legacy-migration.test.ts
```

CI rehearses transaction failure, reconnect, two fake owners, replay and
rollback. No real database or export is opened. Request separate review for
the production adapter, export, pilot and cutover; follow the
[runbook](../../../../docs/legacy-assignment-migration.md).
