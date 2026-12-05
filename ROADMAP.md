# Forestask product roadmap

Forestask helps students make progress on their work and see that progress become
a forest. The original growing-tree animation and woodland sprites are part of
that experience, not interchangeable loading art.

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

The student demo is not connected to school accounts or MongoDB. The legacy CRA
client and server remain untouched. The old client’s task cards and XP were
served by a separate JSON-server-style backend (`REACT_APP_FAKE_SERVER`),
not by the user/account GraphQL API. No accounts or task records were imported
or modified. Sign-in and profile routes remain in the separate
[legacy deployment](https://florestarefa.vercel.app/); the
[Vite deployment](https://forestask-vite.vercel.app/) is not an account cutover.

## Next: Make student progress durable

- Specify the assignments and completion GraphQL contract against the existing
  server. Derive account XP from completion history; retries must not award a
  second tree or duplicate XP. See the [private progress contract](docs/student-progress-contract.md)
  for the first server-side slice and the remaining session and storage gates.
- Port sign-in, onboarding, and profile to Vite with real server-side role checks.
  Handle loading, expired sessions, empty assignments, and save failures.
- Check whether a separately hosted legacy task store contains real records. If
  it does, require an owner-approved export, map records to verified accounts,
  and validate counts, deadlines and earned XP in a dry run before importing.
  Verify rollback and never import the sample CRA JSON as real student data.
- Launch when signed-in students can resume the same assignments and grove across
  devices, and unauthorised accounts cannot access them.

## Later: Pilot classroom workflows

- Deliver a narrow teacher loop first: create one assignment, publish it to one
  class, and see its completion status. Add class membership and audit access
  before real student records are used.
- Add reminders, offline viewing, and more forest customisation only after the
  core loop is reliable. Consider optional species and decorations before coins,
  shops, or timed reward pressure.
- Treat grades, analytics, real-time chat, and admin tools as separate decisions
  with clear student and teacher needs. They are not currently shipped.

## Release checks

- Run Vite tests and production build in CI; keep the legacy build and schema
  smoke test until the old deployment can be retired.
- Keep the original tree art credits with the assets. Verify visibly animated,
  paused, and reduced-motion states on desktop and on a small touchscreen.
- Replace the legacy deployment only after equivalent everyday flows, a backup,
  and a tested rollback path are in place.
