# Private student progress: server contract

This defines the domain contract for signed-in students. No production GraphQL
fields or public routes, real account storage, or browser-demo connectivity are
introduced here.

## Proposed GraphQL interface

- `myStudentProgress` returns the signed-in student's current assignments,
  XP, and tree count. An assignment includes its title, optional subject,
  optional calendar date, current version, and completion timestamp.
- `createMyAssignment(id, details)` inserts a personal assignment at version
  1. The client generates a UUID once per create intent. The store enforces
  uniqueness on `(ownerId, id)` and never overwrites an existing row on retry;
  a duplicate returns a conflict and the client can refresh.
- `editMyAssignment(id, expectedVersion, details)`,
  `setMyAssignmentCompleted(id, expectedVersion, completed)`,
  `deleteMyAssignment(id, expectedVersion)` and
  `restoreMyAssignment(id, expectedVersion)` mutate one assignment. A
  successful mutation returns the authoritative assignment version. A deleted
  row isn't in the default view; the delete response returns its version so
  only a matching undo can restore it. When the action can address the record,
  a stale version is a conflict: refresh and let the student decide what to do;
  don't replay over a newer edit. A nonexistent ID, another student's ID,
  or a deleted record used outside restore returns the same not-found error.

Request input contains no owner ID, role, XP, or completion timestamp. The
transport normalizes an omitted subject to an empty string and an omitted due
date to `null`. The domain trims text and enforces the demo limits of 120
characters for titles and 60 for subjects. A due date is an ISO calendar date,
not a timestamp. The server sets completion
time and XP. Each visible assignment has at most one active completion;
reopening or deleting it removes its XP, and restoring a deletion restores
its existing completion. Re-completing never accumulates the old award.
Tree count is derived from current XP using the legacy thresholds. No separate
XP or tree counter can drift during a retry.

## Isolated HTTP prototype

The test harness mounts a private handler on loopback with signed fixture
sessions and a fresh MongoDB database. It exercises GET and POST for the
assignment collection and PATCH for editing, setting completion, deleting, or
restoring an assignment. This does not select a production transport or mount
a route on the public service. Responses are not cacheable. A stale version
returns 409, absent and cross-account IDs return the same 404, and unavailable
identity/storage returns a generic 503. The browser demo is unchanged.

## Isolated browser trial

The unmounted Vite trial exercises reading and completing or reopening an
assignment. One in-memory client is created per fixture session. It has no
local-storage cache or queued writes, uses only the same-origin prototype API,
and renders XP from a server read after an acknowledged write. On 401 it clears
the old assignments. A stale or uncertain write requires a fresh read instead
of replaying it. Offline progress is read-only until the student reconnects
and refreshes. Switching sessions discards old responses immediately. The
public app and browser-only demo do not import this trial.

### Browser-to-database acceptance test

The opt-in smoke test drives a mobile Chromium view, the same private HTTP
handler, and a disposable local MongoDB instance. A completion commits, but
the mobile client never receives the response. Another browser session reads
the saved completion. Refreshing the mobile view restores the server state
without a second XP award, and the other student’s same-ID assignment stays
unchanged. The test also checks expiry, offline recovery and sign-in through
navigation and reload. Switching accounts before a delayed read returns never
renders the previous student’s assignments. Revoking one session clears its
progress on the next read without signing out that student’s other session.
Signing out stays signed out after reload. All accounts, signing keys and
records are generated fixtures. The fixture stores only a synthetic account
selector in session storage; it is not a production sign-in implementation.

After the locked workspace install, install Python Playwright with Chromium
and start a **fresh, disposable** MongoDB on loopback. From the workspace root:

```sh
FORESTASK_TEST_MONGO_PORT=37017 python apps/vite/e2e/private_progress_smoke.py
```

The test will refuse an already populated fixture database. It starts its
own loopback Vite server, never uses deployment credentials, and does not
expose the fixture in the public build.

## Gates before exposing this interface

1. Establish a verified server-side session with an immutable account ID and
   a server-verified student role. Deny absent, expired, revoked, and non-student
   sessions. The legacy GraphQL role handling is not a student session and
   must not be used as one. Resolve actor identity before any repository call.
2. Use separate storage for the new flow. Every read is constrained by owner;
   every write is an atomic compare-and-set on owner, assignment ID, and
   version. Enforce uniqueness in the datastore. Verify the version even for
   a no-op and translate a failed comparison to a conflict. Return the same
   not-found behavior for absent and other students' records. Run simultaneous
   mutation and two-account isolation tests at the API and database boundary.
3. Use the [retention and recovery draft](student-progress-retention.md) to
   agree on a short undo window for deleted assignments and expire them
   after undo is no longer offered. Set account deletion and backup/restore
   policy before storing real records. Do not upload demo assignments or
   import legacy school data by default.
4. Connect the Vite client only after those gates pass. Check same-account
   progress on two devices, expired session, offline and failed-save states,
   stale edits, and no duplicate XP after a retry.

### Hosted review preview

The protected Vercel preview for this draft has a separate page at
`/student-preview.html`. It uses the private trial screens with two synthetic
accounts and tab-local fixture progress. It does not connect to the private
API, a real sign-in provider or MongoDB. Vercel workspace authentication
protects access to the deployment; the names on the page are not credentials.
The page is excluded from production and other branch builds. Do not promote
this deployment or remove its access protection.

The hosted review preview also includes the ported student workspace and profile
editor. Its assignment, grove placement, and profile changes remain scoped to one sample account
in the current tab. The browser-to-database fixture exercises the real private
API separately; it is not used by the hosted preview.
