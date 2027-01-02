# Forestask product roadmap

Forestask helps students make progress on their work and see that progress become
a forest. The original growing-tree animation and woodland sprites are part of
that experience, not interchangeable loading art.

Track the complete migration in the [legacy-to-Vite parity checklist](docs/legacy-parity.md).

## Now: Make the student loop work in the new app

- [x] Bring the original layered tree animation to the Vite landing page. Keep
  the trunk-and-crown stagger, add a pause control, and show a complete tree
  when reduced motion is enabled.
- [x] Port the core legacy assignment flow into a clearly labelled, browser-only
  demo: assignment cards, subject and deadline tags, completion filters, XP
  thresholds, and a grove that grows as work is finished.
- [ ] Test the demo with students on mobile. Check whether they can add an
  assignment, find what is due, complete it, and explain why their forest grew
  without instructions. See the [mobile study guide](docs/student-demo-mobile-study.md).
- [x] Add assignment editing, deletion with undo, and an upcoming-deadlines
  view before expanding the reward system.
- [x] Localize the Vite landing page and navigation in English, Brazilian
  Portuguese and Spanish.
- [x] Bring the student demo into the same [localization boundary](docs/vite-localization.md),
  including form feedback, deadlines and accessible grove controls.

The student demo is not connected to school accounts or MongoDB. The legacy CRA frontend is still deployed separately. Its server now responds to
health checks but no longer serves the old account API. The old client’s task cards and XP were
served by a separate JSON-server-style backend (`REACT_APP_FAKE_SERVER`),
not by the user/account GraphQL API. No accounts or task records were imported
or modified. The old sign-in and profile pages remain visible in the separate
[legacy deployment](https://florestarefa.vercel.app/); the
[Vite deployment](https://forestask-vite.vercel.app/) is not an account cutover.

## Next: Make student progress durable

- [x] Specify the assignments and completion contract and test the isolated
  XP and retry rules. See the [private progress contract](docs/student-progress-contract.md).
- [ ] Add verified student identity and owner-scoped storage, then connect
  the approved API. The [signed browser rehearsal](apps/server/src/student_progress_write_fixture/README.md#phone-width-signed-browser-proof)
  covers assignments and grove placement for two fictional accounts in phone-width
  browser contexts through loopback HTTP and disposable MongoDB. Reconnect,
  stale-edit recovery, unchanged XP, and per-student layouts are verified by
  [#257](https://github.com/tverderesi/forestask/pull/257). No live account storage is connected yet.
- [ ] Port sign-in, onboarding, and profile to Vite with real server-side role checks.
  Handle loading, expired sessions, empty assignments, and save failures.
  The selected new-account method is verified email/password with authenticator-app
  TOTP 2FA and recovery codes. The [unmounted account candidate](apps/server/src/student_password_auth/README.md)
  verifies enrollment and per-session MFA before private access; real mail,
  deployment and signed-in UI/storage wiring remain separate gates.
- [x] Resolve the legacy data decision: on 2027-01-02 the project owner
  confirmed the old app had no users and migration is unnecessary. Launch
  new accounts with an empty, separate store; do not import the sample CRA
  JSON or access or delete legacy records. Retain the
  [legacy data runbook](docs/legacy-assignment-migration.md) as historical
  conditional guidance, not an active migration task.
- [ ] Launch when signed-in students can resume the same assignments and grove across
  devices, and unauthorised accounts cannot access them.

## Later: Pilot classroom workflows

- [ ] Deliver a narrow teacher loop first: create one assignment, publish it to one
  class, and see its completion status. Add class membership and audit access
  before real student records are used.
  The [synthetic classroom rehearsal](apps/server/src/classroom_fixture/README.md)
  exercises this loop with fictional memberships; no live route or datastore.
- [ ] Add reminders and offline viewing only after the core loop is reliable.
- [x] Let students arrange the trees they earn from finishing tasks. Keep the
  original growth animation. Start with moving trees and leaving clearings;
  make placement usable on touch and with a keyboard, and save positions across
  reloads. Moving a tree must not change task completion or earned progress.
  Keep saved positions by stable earned slot when a tree temporarily disappears.
  If its former spot is occupied, give the returning tree a free spot without
  moving any visible trees.
  - Implemented and deployed in [#189](https://github.com/tverderesi/forestask/pull/189); student usability validation remains open.
  - Acceptance: complete the 100 and 150 XP demo assignments, move the second
    tree, and reload. Reopen and re-complete the 150 XP assignment. The second
    tree returns to its saved spot if free and the first tree stays put. Repeat
    with deleting and undoing the completed assignment, and check the occupied
    spot fallback.
- [ ] Try decorative paths once arranging trees feels good. Keep harvesting,
  daily maintenance, shops, and timed rewards out of the first layout.
- [ ] Decide separately whether to ship grades, analytics, real-time chat, and
  admin tools based on clear student and teacher needs. They are not currently shipped.

## Release checks

- Run Vite tests and production build in CI; keep the legacy build and schema
  smoke test until the old deployment can be retired.
- Keep the original tree art credits with the assets. Verify visibly animated,
  paused, and reduced-motion states on desktop and on a small touchscreen.
- [ ] Retire the legacy deployment last, after verified workflow parity, a real
  data decision, backup where applicable, and a rehearsed safe rollback. See
  the [legacy retirement checklist](docs/legacy-retirement.md).
