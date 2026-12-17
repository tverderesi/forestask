# Teacher and admin direct-entry rehearsal

Tracks [#242](https://github.com/tverderesi/forestask/issues/242). This module
is exercised only by a test-created HTTP server bound to localhost. No route is
mounted by either production app, no credentials are reused, and authorized
responses display only fixed labels, not class, account or student data.

| Direct link | Server-owned membership on a verified, active session | Result |
| --- | --- | --- |
| Candidate `/teacher` | Active teacher | Teacher placeholder only |
| Existing `/admin` bookmark | Active admin | Admin placeholder only |
| Either route | Signed out, expired, revoked, inactive, wrong role, or lookup unavailable | Same non-cacheable not-found response as an unknown link |

The current Vite `/app/home` and `/admin` bookmarks still serve public safe
notices, not staff or classroom pages. The candidate teacher path is separate
from the shared legacy `/app/home` path. The old admin profiles, subjects and
cards were placeholders; leave them unported unless specific workflows and
permissions are approved. Neither exact role inherits the other. Actual
classroom authorization requires its own class membership check after entry.
Account, enrollment, storage and legacy cutover are independently gated.

The identity boundary validates the signed access-token claims and rereads the
server's session membership on every request. Token-supplied roles are
ignored. Changing an account's role or disabling its membership moves the
next request from admitted to denied even while its token remains valid.
The transport only decides whether to render the matching fixed placeholder.
Denial is intentionally static and contains no account IDs, redirects, backend
errors or role names. Nothing writes or stages data.

Run from the repo root:

```sh
corepack pnpm@8.15.9 --filter forestask-server exec node --import tsx --test src/staff_entry_fixture/__tests__/http.test.ts src/student_identity/__tests__/principal.test.ts src/publicApp.test.ts
```

The rehearsal exercises both entry points over actual localhost HTTP with
signed fictional sessions, wrong-role attempts, expiry, downgrade, disabled
membership and an identity outage. The public boundary separately stays closed.
This does not establish live provider configuration, UI profile parity,
or any production staff access.
