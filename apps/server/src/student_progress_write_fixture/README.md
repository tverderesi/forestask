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


### Optional phone-width signed browser proof

Run the usual disposable loopback replica-set setup (see the CI workflow), then
start Vite separately with `corepack pnpm@8.15.9 --filter vite dev --host 127.0.0.1 --port 4175 --strictPort`.
Use an isolated tools directory containing `playwright-core@1.56.1` and the
absolute path of a compatible local Chromium executable. No browser packages
are added to the application lockfile.

```sh
MIGRATION_REHEARSAL_PORT=37017 FORESTASK_VITE_FIXTURE_PORT=4175 \
  FORESTASK_BROWSER_TOOLS=/absolute/path/to/browser-tools \
  FORESTASK_CHROMIUM=/absolute/path/to/chromium \
  corepack pnpm@8.15.9 --filter forestask-server exec node --import tsx --test \
  src/student_progress_write_fixture/__tests__/signed-reconnect.integration.ts
```

The optional step opens the existing Vite fixture at 390px. Only this disposable
browser gets generated test tokens in memory; intercepted progress requests
are forwarded to the actual local HTTP adapter with no cross-origin fallback.
It verifies completion and reopen, a new signed session, expiry, separate
records with the same card ID, and no extra write. This does not test a real
sign-in provider, add a production route, or connect a student database.
