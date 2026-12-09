# Student identity

The [resolver](principal.ts) turns independently verified, short-lived claims
and current server-owned enrollment into an immutable student principal.
Neither asserted roles nor guessed ownership establish access. A rejected or
expired session returns no principal; an adapter outage throws a sanitized
unavailability error. An enrollment lookup that finishes after expiry also
fails closed.

The resolver is not a provider configuration or a deployed sign-in route.
The production app has no access-token verifier, enrollment store or issuer
configured here. The neighboring [private-read rehearsal](../student_progress_read/README.md)
uses ephemeral test signatures and a disposable loopback server.

```sh
corepack pnpm@8.15.9 --filter forestask-server exec node --import tsx --test src/student_identity/__tests__/principal.test.ts
```
