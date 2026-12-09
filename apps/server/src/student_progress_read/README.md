# Private student progress read rehearsal

The [use case](use-case.ts) reads assignments only after receiving a genuine
principal from the student identity boundary. The authenticated internal
account ID is the only owner key sent to the read port; the domain filters
again before the response projects approved fields. Progress reads never
modify assignment state or award XP.

The [HTTP adapter](http.ts) accepts only GET on an exact path, rejects
unverified credentials, returns a generic unavailable response for service
failures, and disables caching. The adapter is **not** registered on the
public server. Its [test](./__tests__/private-read.test.ts) starts a disposable
loopback server, verifies ephemeral test signatures, and uses an in-memory
assignment store. This does not configure a real token provider, prove
production datastore isolation, or enable a write route.

```sh
corepack pnpm@8.15.9 --filter forestask-server exec node --import tsx --test src/student_progress_read/__tests__/private-read.test.ts
```
