# Forestask student identity boundary

The resolver in `apps/server/src/student_identity/principal.ts` is intentionally
not wired to any route. It does not issue credentials, choose an identity
provider, open a datastore, or enable legacy account operations. The public
demo still runs without an account.

## Integration contract

1. **Trust a dedicated access-token verifier.** Configure a single trusted HTTPS
   issuer, an audience unique to Forestask's student API, and a supported signing
   algorithm allowlist in a maintained verifier. Resolve signing keys only through
   trusted issuer configuration. Configure a verifier for the expected signed
   access-token type (such as `at+jwt`), not ID tokens or generic JWTs. Never
   return decoded payloads without signature and token-type validation. Treat
   malformed/invalid tokens as rejected and provider unavailability as an outage.
   See [RFC 8725](https://www.rfc-editor.org/rfc/rfc8725.html) and
   [RFC 9068](https://www.rfc-editor.org/rfc/rfc9068.html).
2. **Require a short-lived session.** The resolver requires exact `iss`, a
   single exact `aud`, a nonempty opaque `sub` and `sid`, integer epoch
   seconds for `iat` and `exp`, and a valid `nbf` if present. The credential
   cannot live longer than 15 minutes, with no grace period at expiry. A provider
   that lacks a stable session ID must be adapted by a trusted Forestask token
   issuer; use distinct verified sessions rather than inferring one from email.
3. **Resolve enrollment through server-owned records.** Look up the exact
   `(issuer, subject, session ID)` in the session store. Enforce an immutable,
   unique mapping from `(issuer, subject)` to a Forestask account ID; never
   auto-link by email or any legacy username. The session must reference that
   same account. Check server-recorded session expiry/revocation and current
   student enrollment on every resolution. Do not use browser-selected roles,
   token role claims, or the retired API's legacy role fields. Teacher/admin
   enrollments do not produce a student principal.
4. **Treat the result as request-scoped.** Only the frozen internal
   `{ accountId, role: "student" }` principal crosses into assignment access;
   the service must use that ID for every owner-scoped read or write and must not
   take an owner from request fields. Keep session and membership changes
   authoritative so sign-out, disabled enrollment and account unlinking
   invalidate new requests. Do not cache or persist principals or token claims.
   Define revocation behavior for in-flight writes before enabling the API.
5. **Fail closed.** Denied credentials resolve to no principal. Adapter failure
   throws a sanitized unavailability error. Map these to an appropriate generic
   denial or service-unavailable response, without logging credentials, raw
   claims, subject/session identifiers or internal adapter errors. Verify that
   both paths prevent assignment access.

Before enabling an API, pick the provider and session store, secure sign-in
and refresh, and run API integration tests using signed fixtures and two
isolated synthetic accounts. Confirm type/issuer separation, revocation,
expired-session behavior, and owner isolation at the actual persistence
boundary. A passing test here does not certify any future provider adapter.

## Run the standalone tests

```sh
corepack pnpm@8.15.9 --filter forestask-server exec node --import tsx --test src/student_identity/__tests__/principal.test.ts
```

Tests use synthetic claim and enrollment fixtures only. The [private-read
rehearsal](../apps/server/src/student_progress_read/README.md) verifies signed
fixture reads over loopback. Its adapter is not a live API or authentication
provider.
