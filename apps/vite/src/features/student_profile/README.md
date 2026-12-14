# Student profile fixture

The loopback-only `/e2e/profile-fixture.html` Vite page supports choosing a
synthetic account, editing its profile, switching accounts, and signing out.
Refresh clears the in-memory profiles. App, Routes, and the default Vite build
never load this fixture entry or enable real sign-in.

The [page](pages/ProfileFixturePage.tsx) owns the active synthetic session.
The [service](service.ts) validates requests and responses. The [fixture
adapter](fixture-service.ts) binds each session to only one made-up profile.
The [hook](hooks/use-profile.ts) owns read and write lifecycles, and the
[editor](components/profile-editor.tsx) renders already-validated state. It
uses Tessellate Field for native name labels and controls while owning the
fixture form layout, avatar selection and save feedback.

| Event | Transition and invariant |
|---|---|
| Choose account | Start loading in a fresh session. Never display another session's fields or draft. |
| Read fails | Show a retryable error. Only the current request may update the UI. |
| Edit or save | Accept only first name, last name and avatar. Suppress concurrent submits; keep the draft on retryable write failures. |
| Session expires | Hide profile and draft and ask the user to choose an account again. |
| Switch or sign out | Revoke the previous synthetic session, abort requests, and discard its draft. Late responses cannot enter the next account's UI. |

The adapter uses an in-memory Map with no network or browser storage.
This verifies UI isolation only, not production authentication, authorization,
data ownership, or persistence.

Verify with `corepack pnpm@8.15.9 --filter vite exec vitest run --maxWorkers=2`
and `corepack pnpm@8.15.9 --filter vite build`. Start Vite with
`corepack pnpm@8.15.9 --filter vite dev --host 127.0.0.1`, visit the fixture
HTML directly, save a made-up change for Alex, switch to Sam, then reopen Alex.
The production app and old account bookmarks must still show no profile.
