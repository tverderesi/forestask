# Synthetic legacy enrollment

The old registration UI asked for role, profile details, and an avatar, with
Back and Next controls. This implementation keeps those steps in an isolated
loopback test entry. It creates no account, reads no records, persists no
drafts, and never asks for email, date of birth, credentials, or a role key.
The application's ordinary entry does not include this fixture.

| State | Event and guard | Next state | Effect |
| --- | --- | --- | --- |
| Role | Select a supported intent and advance | Profile | Focus the new heading. Teacher is a preference, not a permission. |
| Profile | Input has a trimmed display name within the schema | Avatar | Keep chosen role and display name in memory. |
| Avatar | Select an allowlisted avatar and submit a complete draft | Done | Render the synthetic result in memory only. |
| Any editing step | Invalid or incomplete input | Same step | Announce the localized error and focus its input. |
| Profile or Avatar | Back | Prior step | Preserve values and focus the previous heading. |
| Any editing step | Cancel | Canceled | Discard every draft value. |
| Done or Canceled | Start over | Role | Start with an empty draft. Other events do not change terminal state. |

Invariants: out-of-order edits have no effect; no choice grants a privilege;
admin intent and arbitrary image URLs are invalid; completion has no transport
or local storage effect; Back preserves values while cancel/reload discards
them. The SVGs are new fixture art: legacy portraits have no identified
repository attribution and are not copied into the Vite app.
See the reducer and interactive tests in [__tests__](__tests__/).

To run it locally, start Vite on loopback with
`corepack pnpm@8.15.9 --filter vite dev --host 127.0.0.1`, then open
`http://127.0.0.1:5173/e2e/enrollment-fixture.html`. The regular production
build uses only the app entry and does not include the fixture HTML.
