# Legacy-to-Vite parity

This is the acceptance checklist for porting the entire old app. A checked
roadmap milestone in the browser-only demo is not evidence that the equivalent
signed-in route works. Keep the legacy frontend available until the
[retirement checklist](legacy-retirement.md) is satisfied.

| Legacy entry or behavior | Where it stands | Evidence required for parity |
| --- | --- | --- |
| `/`: landing page, forest art and original growth animation | Tree animation, pause, reduced motion and translations shipped in Vite. Small-screen landing menu uses safe local destinations; it is not authenticated navigation. | Compare desktop and small-screen navigation, original layered timing, and art credits. |
| `/app/`: onboarding entry and back navigation | Verified public account notice; no live onboarding. | Open the old URL directly, navigate back, and reach the replacement sign-in and enrollment flows without losing the intended destination. |
| `/app/login`: sign-in and sign-out | Public account notice is live. Loopback-only fixtures cover profile session recovery and an isolated signed progress read; no live account provider is wired. | A verified account can sign in and sign out on two devices. Expired sessions recover cleanly. Client-side role or identity changes grant no access. |
| `/app/register`: identity details, role choice and avatar | Loopback-only enrollment fixture covers details, role intent and avatar. The public bookmark is a notice, not registration. | Preserve the three-step flow, back navigation, avatar selection and clear failure states. Role choice captures intent only; the server independently provisions elevated roles. |
| `/app/home/`: student cards, tags, deadlines, filters, completion, XP and forest | Core loop, instructions, Homework/Test labels, combined filters, sorting and pagination run on validated browser-local data. The demo previews the next tree threshold and supports earning, placing, swapping and undoing plot edits without changing XP. Two signed fixture sessions verify cross-client persistence, conflicts and exactly-once XP in a disposable replica set. [#257](https://github.com/tverderesi/forestask/pull/257) also verifies signed grove placement, reconnect, version conflicts and expiry in two isolated 390px browsers. No real accounts or data have moved. | Verify create, edit, complete, reopen, filter, delete/undo, expandable instructions, activity labels and grove placement against two fixture identities. Reload and reconnect, then repeat on a second device. |
| `/app/home/profile`: profile header, details editing and avatar | A loopback-only fixture verifies profile editing, retry, expiry and isolation; no live profile or account provider. | Verify loading, allowed edits, failed-save recovery, ownership, and safe account changes. Do not copy the old profile password field; send credential changes through the approved provider. |
| Teacher home selected by the account role | Legacy route renders a placeholder, not a classroom system. | Verified teacher roles can reach their own home; students cannot. Publishing to a class is the separate classroom milestone. |
| `/admin`: profiles, subjects and cards navigation | Legacy shell contains placeholders; there is no verified admin workflow to copy. | Implement a safe role-gated entry or document an approved retirement. Direct navigation as no session, student or teacher must not reveal privileged data. |
| `/loading`, unknown routes and bookmarks | The deployed Vite host shows safe notices for old account, admin and loading bookmarks. These do not restore old authentication or permissions. | Verify English, Brazilian Portuguese and Spanish fallbacks, reduced-motion loading and old bookmarks on the deployed Vite host before redirecting traffic. |
| Old task and XP records | **Not applicable to cutover.** On 2027-01-02 the owner confirmed the old app had no users and no migration is needed. [PR #216](https://github.com/tverderesi/forestask/pull/216) remains historical synthetic rehearsal evidence; no old data was imported. | Start fresh in a separate store. No legacy export, import or deletion; never treat the sample JSON as real student data. See the recorded [legacy data decision](legacy-assignment-migration.md). |

## State and invariants

- Signed-in route checks move from checking session to signed out, authorized,
  forbidden, or recovery after an error. A late response from the previous
  session must not change the active account's UI or data.
- Role and record ownership come from the verified server session. Onboarding
  UI, query parameters, browser storage and old URLs cannot confer privileges.
- Clearing assignment filters resets the page and status, subject, activity and deadline criteria, preserves sorting, and never writes assignment records. An empty collection is distinct from an empty filtered view.
- Assignment completion and undo are idempotent. A successful action updates
  progress only for its owner; layout changes never change earned XP.
- An old link can resolve to a safe equivalent or an explicit fallback, never
  to the retired account API. A dry run, a draft preview and a live equivalent
  are distinct milestones.

## Gate for a real pilot

The loopback fixtures and disposable replica-set tests establish safe
behavior for fictional data. They do not make any legacy account route
functional in the public Vite app. A real pilot still needs a dedicated
provider and datastore, review of account ownership and retention, and a
named set of separately approved pilot actions. The [HTTPS loopback OIDC rehearsal](../apps/server/src/student_oidc_fixture/README.md)
uses an isolated fixture issuer and fake accounts. It does not verify Keycloak
or authorize use of a hosted identity provider. Start any further pilot with synthetic
accounts. Do not reconnect the retired API, inspect a legacy export, use
existing school membership, or cut over live traffic until each scope is
reviewed. The [retention rehearsal](../apps/server/src/student_progress_retention/README.md)
reports counts only and does not enable a purge or real recovery procedure.


### Identity pilot acceptance (#241)

| Boundary | Verified with fictional accounts | Required before a hosted pilot |
| --- | --- | --- |
| Sign-in and session | The [OIDC rehearsal](../apps/server/src/student_oidc_fixture/README.md) covers a fresh session, callback replay, token expiry and revocation. | Choose an approved OIDC issuer and test tenant (Keycloak is a candidate, not a selection). Verify the actual callback, issuer, audience, token signing, sign-out and expiry on that tenant using synthetic identities. |
| Enrollment and roles | [#259](https://github.com/tverderesi/forestask/pull/259) denies assignment reads immediately after server-side role or enrollment changes, even with a valid token. The [signed HTTP regression](../apps/server/src/student_progress_write_fixture/__tests__/signed-reconnect.integration.ts) checks denied assignment and grove edits leave both students' saved records unchanged. | Approve how the server maps issuer/subject to an internal account and who may enroll, revoke, or grant roles. Verify signed-out, expired, deactivated, wrong-role, and cross-account cases; sign-in alone must not grant access. |
| Storage and recovery | [#257](https://github.com/tverderesi/forestask/pull/257) shows reconnect, stale-edit rejection, distinct accounts, and consistent XP and grove placement through disposable MongoDB. | Approve a separate pilot datastore, least-privilege access, retention and backup/restore owners. A dedicated MongoDB replica set is the candidate based on the fixture, not an authorization to reuse the legacy database. Recheck owner isolation and rollback there with synthetic records before inviting anyone. |

A hosted synthetic pilot and any later real-student pilot are separate
approvals. The public demo remains browser-local, and the legacy app stays
separate. The teacher/admin entry proof in [#242](https://github.com/tverderesi/forestask/issues/242)
has a [signed direct-entry rehearsal](../apps/server/src/staff_entry_fixture/README.md),
not a deployed staff UI;
neither this matrix nor the signed student tests prove privileged-route parity.
