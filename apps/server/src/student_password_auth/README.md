# Fresh student account candidate

The approved method is email/password and authenticator-app TOTP 2FA with
single-use recovery codes. The old app has no migration requirement. Use
[Better Auth](https://better-auth.com/docs/authentication/email-password) and its
[2FA plugin](https://better-auth.com/docs/plugins/2fa); the app does not implement
password hashing, token/cookie signing, or TOTP verification itself. Library telemetry is disabled.

## PStack contract

Follow the [shared verification guide](https://github.com/tverderesi/arch_docs/blob/main/verification-pstack.md).

| Entry | State owner | Invariant | Observable proof |
| --- | --- | --- | --- |
| Register and verify email | Better Auth account + injected mail delivery | A supplied role or membership flag cannot elevate access; no verified email, no sign-in. | Synthetic signup attempts to specify admin, gets student, then cannot sign in until the captured verification link is used. |
| Password sign-in / TOTP enrollment | Better Auth session + server-owned `mfaVerified` | Private access needs both verified email and a successful second-factor challenge for this exact session. Enrollment cannot elevate earlier password-only sessions. | Actual library handler, two pre-enrollment sessions, enrollment verification, trusted-device rejection, sibling denial, second-device challenge and invalid TOTP rejection. |
| Recovery | Better Auth one-time backup codes and password-reset flow | A used backup code cannot be replayed; completed reset revokes sessions and invalidates the reset owner’s pending factor challenges. | Two simultaneous challenges using one backup code, same challenge replay, concurrent single-use password reset, reject pre-reset pending challenge, preserve a second owner, then authenticate with the new password + TOTP. |
| Private account authorization | `resolvePasswordStudent` | Only an active server-owned student role, verified email and MFA-verified session maps to an immutable account ID. No request-body identity, token in local storage, or legacy GraphQL role inference. | Session journey checks that denied and revoked sessions return null, and successful devices share the same internal account while a second student has a distinct account. |
| Same-origin private progress fixture | Cookie session, branded student principal and separate disposable Mongo progress store | Verify session and membership on every operation; a non-secret exact session-record-ID precondition must match the same cookie-authenticated principal before accessing progress. No bearer/owner injection, cross-origin writes, or cross-site fetches. | Actual loopback HTTP with two synthetic owners, two devices, denial before MFA, foreign origin denial, owner isolation, missing/mismatched session expectation, stale version conflicts, reset and sign-out revocation. |
| Local HTTPS browser rehearsal | Real Chromium cookies, verified loopback ingress, isolated auth/progress Mongo stores | Private access is denied before MFA; no cookie/token in script storage, owner isolation and revocation through actual TLS. | `browser-rehearsal.integration.ts` drives real localized UI entry, two accounts, reload, completion, wrong-origin mutation, sign-out, invalid TOTP, recovery replay and reset. |
| Durable auth store | Dedicated Mongo `forestask_auth_v1` with required unique indexes | No default/legacy database; fail readiness without full unique email/session/credential-account/rate-limit/factor-owner indices. | Same actual auth journey on disposable loopback replica set; rejects missing indices, verifies one durable factor per owner after concurrent enrolment, no external service. |

The account surface deliberately denies authenticator disabling, seed retrieval,
backup-code regeneration, and unrelated auth endpoints until those recovery
flows are explicitly designed. No trusted-device bypass in this first slice.
An email-verified password session can enroll a factor but cannot access private
progress. A successful TOTP or recovery-code challenge elevates only the new
session; the role and membership are server-owned. Sessions expire after eight
hours and are not extended by a cookie cache. The cookie-based progress fixture is now staged in `progress.ts`; localized authentication screens are staged in the Vite dev-only account rehearsal (see its [contract](../../../vite/src/features/student_account_fixture/README.md)); the public route and real provider configuration remain unmounted.

The cookie progress transport requires exactly one `X-Forestask-Session`
header carrying the verified session record ID (not the Better Auth token).
It is a consistency precondition only: the same request's cookie is still
verified for active membership and MFA, and only that verified principal
selects the account. Never use the supplied ID to look up an owner, grant
access, log it or persist it in browser storage. Missing, malformed, duplicate
or mismatched expectation returns 401 without a progress read/write. This
protects stale workspaces even when another tab changes the cookie jar.

## Checks and rollout boundary

```sh
corepack pnpm@8.15.9 --filter forestask-server exec \
  node --import tsx --test src/student_password_auth/__tests__/password-auth.test.ts
```

CI additionally runs this journey with the existing disposable loopback
replica set (`MIGRATION_REHEARSAL_PORT`). The Mongo case verifies the exact
fixture replica set name and requires an untouched auth database before any
fixture index is created. A separate disposable progress database runs through
the shared request validator and real Mongo owner-scoped store. Requests use
synthetic cookies against loopback HTTP with the configured HTTPS Origin;
this first test exercises authorization and CSRF rejection independently. The
existing opt-in signed progress browser integration additionally imports
`browser-rehearsal.integration.ts`, which runs the real Vite account UI behind
a loopback-only HTTPS assembler with generated certificate and captured
synthetic mail. The browser receives actual secure HttpOnly session cookies and
real responses rather than intercepted authentication stubs. The dev asset
proxy does not forward credentials; no external browser requests are allowed.
Both integrations require the explicit disposable replica-set identity and
fictional accounts. No production URI, actual user, or real email is used.

Before public enablement, provide a separate least-privilege auth datastore
and pre-provision the unique indices, a strong managed secret, approved
verification/reset email sender, exact HTTPS same-origin routing, verified
client IP at the trusted ingress (strip incoming copies of the internal
header before setting it), and an account-retention/backup and recovery policy.
Repeat the cookie/CSRF and private progress checks through the eventual deployed
transport; initial password proof/challenge binding, simultaneous pending
enrollment replacement versus confirmation, sanitized operational logging,
callback failure/transaction recovery and production rate limits remain launch
gates. Resets do not promise cancellation of private writes already admitted.
The completed-reset callback clears only verification rows matching the verified
user ID and the library’s `2fa-` challenge prefix. It runs after the library’s
password/session transaction, not atomically with every authentication operation.
The fixture checks concurrent reuse of one pending challenge, the same backup
code on distinct challenges, and a single reset token; it also checks that a
pre-reset unfinished challenge cannot grant access after the reset completes,
while another owner's session and challenge survive. When a factor request is
already in flight, the credential account now has an opaque revision created
with the account and rotated by the password update hook in the same database
write as the password. The factor middleware snapshots the revision using the
library's authoritative session or signed pending challenge; the library still
verifies and consumes the factor. A mismatch after verification denies the
new session, and every private principal resolution rereads the current
credential revision. A factor request that captured the old credential revision cannot create
usable private access after a completed credential update, even if session
creation was paused until after reset. The synthetic race test holds that
precise library boundary and asserts denied private access.

This is not a claim of complete reset serialization. A password sign-in
already in flight before the reset may still issue a new pending challenge;
the initial credential proof and challenge lifecycle need separate binding.
A first-enrollment replacement racing confirmation and the post-reset
challenge-cleanup failure/recovery path remain launch gates. The unique factor-owner
index prevents duplicate factor records; it does not serialize every
enrollment operation. The loopback test respects the factor rate-limit window with
its shared IP and does not spoof client IPs.
Provisioning and participant invitations require the selected environment and
approved email configuration. The existing public demo and old server remain
unchanged; this module is intentionally not mounted and does not authorize a
live rollout. No production records or credentials are required for tests.

### Own private profile (fixture)

The separate `/student/profile/own` GET/PUT handler is mounted only in the
disposable browser assembler. It selects exactly one owner from the freshly
verified bound cookie, never from a URL or body. The only editable fields are
first/last name and a fixed local avatar; no role, account ID, email, MFA,
membership or generic Better Auth user update is allowed. Reading an absent
profile returns version zero without writing a row. Insert-once and compare-
and-set updates on the owner-keyed Mongo document reject stale versions.
Responses project only profile fields and version; origin checks and no-store
headers match the private progress boundary. The whole private UI unmounts on
401 and explicit reload is required after uncertain or conflicting writes.
The actual two-account browser fixture covers independent profiles,
same-account edits and stale tab denial after a shared cookie switch.
