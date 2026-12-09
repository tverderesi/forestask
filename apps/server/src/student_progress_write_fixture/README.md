# Private progress write rehearsal

This adapter is **fixture only**. It is not imported by the public server.
The integration uses an explicitly disposable database name, a loopback-only
replica set and freshly generated test signatures. It does not connect to
school data, issue real credentials or mount a deployed mutation endpoint.

[The fixture store](mongo-store.ts) resolves a verified user before every
operation. Reads include the owner; writes compare the exact owner, card ID
and expected revision at replacement time. A binary-collation owner/card
index permits two different owners to use the same ID. The assignment domain
sets completion and XP; clients cannot supply owner, XP or event timestamps.
Duplicate creation and competing edits conflict instead of overwriting.

[The fixture HTTP adapter](http.ts) owns the request/response contract and depends
on a progress port, not MongoDB. It rejects arbitrary fields and oversized or
invalid inputs, hides internal errors and leaves responses uncached.

[Unit tests](__tests__/mongo-store.test.ts) check the adapter with disposable
objects. The [loopback integration](__tests__/signed-reconnect.integration.ts)
covers two fake users, two sessions for one user, concurrent completion, retries
and conflict, reconnect, delete/restore, failed credentials and owner isolation.

```sh
corepack pnpm@8.15.9 --filter forestask-server exec node --import tsx --test src/student_progress_write_fixture/__tests__/mongo-store.test.ts
```

CI supplies the fresh replica set for the second test. Production provider,
membership, approved datastore, privacy and retention review and data cutover
remain separate decisions.
