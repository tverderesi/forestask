# Fresh student account UI (fixture only)

This local-only Vite page is not a production build entry or router destination. It reuses Tessellate buttons, typed same-origin cookie services and the existing private-progress fixture. The backend remains the sole decision maker for email verification, membership, role and second-factor session state. The public demo and legacy app stay unchanged.

| Entry point | State owner | Invariant | Observable proof |
| --- | --- | --- | --- |
| Create account / resend verification | Better Auth + email delivery | Do not grant a private page or let a client choose a role after signup. | Component journey exercises the real form and HTTP client with synthetic responses; backend signup/verification journey is independently tested with disposable Mongo. |
| Sign in / authenticator setup | Server session; ephemeral UI screen | Verified email, student membership and exact-session MFA required. Local QR, manual setup key and single-use recovery codes disappear after verification or sign-out; wrong codes do not unlock progress. | Click/typing regression for enrollment, bad code retry, three locale catalogs and no token in local/session storage. |
| Existing TOTP challenge / recovery | Better Auth challenge cookie | No trusted-device bypass or persistence of credentials. | Portuguese recovery-code path rejects bad code; independent service test denies stale session, wrong role and inactive membership. |
| Password reset / sign-out | Server revocation; temporary browser input | Reset token stays in memory; reset is not a shortcut into private progress. Sign-out immediately hides content even on failure. | Spanish reset form and return-to-login test; actual backend reset revokes sessions and still requires MFA. |
| Revoked/expired private request, reconnect | Verified server session and mounted progress provider | A denied request hides all old assignments, grove, drafts and undo; focus the reconnect heading. Explicit session recheck remounts from authoritative reads only, never replays a write; uncertain sign-out cannot resume progress. | Component regression plus real password-reset revocation and mobile reconnect in two independent contexts. |
| Verified private progress read and mutation | Existing account-scoped cookie transport | Same-origin cookie with exact non-secret session-record-ID precondition, no bearer or client owner ID; reject invalid/stale/revoked results. | Shared progress service tests and verified fixture read; real backend loopback HTTP tests cover separate owners, duplicate IDs, conflicts and revocation. |

`e2e/student-account-fixture.html` requires a local HTTPS rehearsal server
mounting the explicitly approved synthetic auth and progress handlers; the
Vite dev page alone does not provide authentication or create fake users.
Component tests verify the forms with controlled synthetic responses. The
[HTTPS browser rehearsal](../../../../server/src/student_password_auth/__tests__/browser-rehearsal.integration.ts)
also drives the actual UI, Better Auth and disposable Mongo stores in Chromium
with two fresh accounts and separate contexts. It uses a generated loopback
certificate, captured fictional mail, secure HttpOnly cookies, reload,
owner-isolated progress, completion, wrong-origin denial, invalid TOTP, recovery
replay, password-reset revocation and sign-out. No live endpoint is mounted.

Use the normal Vite unit/build checks and the existing CI opt-in browser
integration (disposable Mongo replica, Vite dev port, pinned Chromium tools).
The browser test verifies the real cookie/TLS path, not production ingress or
provider configuration. The authenticator QR is a local SVG with a white quiet
zone and manual-key fallback; the credential is never put in an external URL
or storage. `qrcode-generator` 2.0.4 (MIT) encodes the exact server-issued ASCII
URI, and test-only `jsqr` 1.4.0 (Apache-2.0) independently decodes rasterized
rendered pixels. The real browser verifies visibility and removal after MFA.
Private assignment creation/edit/confirm-delete/undo now use the existing
validated versioned cookie transport, with stable draft identity, explicit refresh
after uncertain writes, and XP from the server snapshot. The two-account browser
rehearsal verifies the real controls and cross-owner denial. Undo is a single
acknowledged tombstone receipt in memory only, not a historical trash view.
No real email, accounts, external QR service, production datastore or public
route should be used until the explicit rollout gate is satisfied.

The same-account second-device journey uses a separate 390px touch context,
reads the existing assignments and grove after MFA, moves a tree on one
device, and verifies the stale write on the other is denied and followed
only by an explicit refresh. Revocation from a password reset rejects the
next actual assignment or grove write on both devices; the account screen
hides private data and focuses the reconnect heading. The user checks the
session, signs in with MFA again, and observes the retained server state.
An uncertain sign-out leaves private UI hidden and offers sign-out retry
only. No automatic mutation replay occurs.

The verified workspace now captures the server-issued session record ID in
memory at login/MFA or initial session check. Every progress operation carries
that exact non-secret consistency precondition; it never grants authority or
selects an account. A stale tab cannot silently adopt another verified
session on retry. Its provider is unmounted on a mismatched session (401);
fresh explicit authentication is needed to adopt a different workspace.
The real browser rehearsal uses colliding assignment IDs and versions in
two accounts, changes the cookie jar through a separate tab, and exercises
the original tabs' denied read/write and reconnect. No write is replayed.

Revocation remains observed on the next private request, not as an instant
push notification; this does not prove simultaneous sign-in/challenge races,
production ingress or real mail, datastore and deployment configuration.

The verified workspace also has an opt-in **My profile** panel. Only first
name, last name and a fixed local avatar may be edited. It holds draft and
version in memory, sends the same session expectation as progress, accepts
only an exact versioned receipt, and requires an explicit reload (discarding
the old draft) after conflict or uncertain response. A profile 401 hides the
entire workspace. The profile lives in the disposable progress database,
separate from Better Auth credentials and identity.
