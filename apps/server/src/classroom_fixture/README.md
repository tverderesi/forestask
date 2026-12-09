# Classroom rehearsal (fictional data only)

Entry point: `classroomUseCases(store)`. The test composes it with the in-memory
class-scoped port. Nothing mounts this feature in the public app. The account
argument is assumed verified by delivery; fake accounts in the test do not
implement identity verification. Role and class membership come from the
server-side class snapshot, not the caller's role claim.

| State | Event and guard | Outcome and atomic effects |
| --- | --- | --- |
| Absent | Enrolled teacher creates with new ID and valid title | Draft, append creation audit |
| Draft | Enrolled teacher publishes | Published to this class, append publication audit |
| Published | Enrolled student completes for their own account | Mark only that student complete, append completion audit |
| Any | Same accepted operation retried | No state or audit change |
| Any | Existing ID with different creation title | Conflict, no state or audit change |
| Any | Wrong role, class, or draft completion | Unavailable, no state or audit change |

Students never see drafts, other students' status, or the audit. Teachers see
class completion totals and audit actions, not student identities. Updates
and audit entries share the same scoped snapshot. The pure use cases contain
no provider, transport or database calls beyond the port. The fixture doesn't
persist across processes; it does not prove live authentication, concurrent
database writes, data retention, or deployment.

Run `corepack pnpm@8.15.9 --filter forestask-server exec node --import tsx --test src/classroom_fixture/__tests__/classroom.test.ts`.
