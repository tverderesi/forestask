import assert from "node:assert/strict";
import test from "node:test";
import { viewProgress, changeAssignment, type StudentActor } from "../student-progress/assignments";
import { dryRunMigration, planMigration, type LegacySnapshot, type Ownership } from "./legacy-plan";
import { applyMigration, rollbackMigration, type MigrationState, type AtomicMigrationStore } from "./migration-batch";

const alice: StudentActor = { accountId: "fixture-student-1", role: "student" };
const bob: StudentActor = { accountId: "fixture-student-2", role: "student" };
const mapping: readonly Ownership[] = [
  { legacyOwnerId: "fixture-legacy-1", accountId: alice.accountId },
  { legacyOwnerId: "fixture-legacy-2", accountId: bob.accountId },
];
const observedAt = "2026-05-01T00:00:00.000Z";
const open = {
  id: "fixture-a", legacyOwnerId: "fixture-legacy-1", title: "Private fixture title",
  subject: "Fiction", deadline: "2026-05-01", checked: false, xp: 22,
};
const completed = { ...open, id: 20, legacyOwnerId: "fixture-legacy-2", checked: true, xp: "100" };
const emptyState: MigrationState = { assignments: [], receipts: [], batches: [] };
const snapshot = (records: readonly unknown[], options: Partial<LegacySnapshot> = {}): LegacySnapshot => ({
  source: "fixture-export", snapshotId: "fixture-snapshot", observedAt, records, ...options,
});

function memoryStore(): AtomicMigrationStore & { state: MigrationState } {
  // Each callback runs synchronously; a thrown step cannot persist anything.
  return {
    state: emptyState,
    async transaction<T>(step: (current: MigrationState) => { next: MigrationState; result: T }) {
      const { next, result } = step(this.state);
      this.state = next;
      return result;
    },
  };
}

test("reports only aggregate counts and never infers an owner from a user-shaped field", () => {
  const report = dryRunMigration(snapshot([
    open, { ...completed, xp: 73 }, { ...open, id: "dupe" }, { ...open, id: "dupe" },
    { ...open, id: "orphan", legacyOwnerId: undefined, user: "fixture-legacy-1" },
    { ...open, id: "bad-date", deadline: "2026-02-30" },
    { ...open, id: "timestamp", deadline: "2026-05-01T23:30:00.000Z" },
  ], { observedCompletionConfirmed: true }), mapping, emptyState);
  assert.equal(report.wouldImport, 1);
  assert.equal(report.quarantined["xp-mismatch"], 1);
  assert.equal(report.quarantined.duplicate, 2);
  assert.equal(report.quarantined["owner-unmatched"], 1);
  assert.equal(report.quarantined.invalid, 1);
  assert.equal(report.quarantined["deadline-unverified"], 1);
  assert.equal(report.wouldImport + Object.values(report.quarantined).reduce((a, b) => a + b, 0), report.received);
  assert.doesNotMatch(JSON.stringify(report), /Private fixture title|fixture-legacy|fixture-student|bad-date/);
});

test("quarantines many-to-one and one-to-many owner mappings", () => {
  assert.equal(dryRunMigration(snapshot([open]), [...mapping, { ...mapping[0]!, accountId: bob.accountId }], emptyState)
    .quarantined["owner-ambiguous"], 1);
  assert.equal(dryRunMigration(snapshot([open]), [...mapping, { legacyOwnerId: "third", accountId: alice.accountId }], emptyState)
    .quarantined["owner-ambiguous"], 1);
});

test("timestamp date and observed completion transformations require independent policy checks", () => {
  const dated = { ...completed, deadline: "2026-05-01T23:30:00.000Z" };
  assert.equal(dryRunMigration(snapshot([dated]), mapping, emptyState).quarantined["deadline-unverified"], 1);
  assert.equal(dryRunMigration(snapshot([dated], { utcDateConfirmed: true }), mapping, emptyState)
    .quarantined["completion-unverified"], 1);
  const plan = planMigration(snapshot([dated], { utcDateConfirmed: true, observedCompletionConfirmed: true }), mapping, emptyState);
  assert.equal(plan.candidates[0]!.assignment.due, "2026-05-01");
  assert.equal(plan.candidates[0]!.assignment.completion?.at, observedAt);
});

test("replays neither assignments nor XP; survives a new snapshot of unchanged source rows", async () => {
  const store = memoryStore();
  const input = snapshot([open, completed], { observedCompletionConfirmed: true });
  const { planId } = dryRunMigration(input, mapping, store.state);
  assert.deepEqual(await applyMigration(store, input, mapping, planId), { status: "applied", imported: 2 });
  assert.deepEqual(await applyMigration(store, input, mapping, planId), { status: "already-applied", imported: 0 });
  const resumed = dryRunMigration({ ...input, snapshotId: "second", observedAt: "2026-06-01T01:00:00.000Z" }, mapping, store.state);
  assert.equal(resumed.alreadyImported, 2);
  assert.equal(resumed.wouldImport, 0);
  assert.equal(viewProgress(alice, store.state.assignments).assignments.length, 1);
  assert.equal(viewProgress(alice, store.state.assignments).xp, 0);
  assert.equal(viewProgress(bob, store.state.assignments).assignments.length, 1);
  assert.equal(viewProgress(bob, store.state.assignments).xp, 100);
  assert.equal(viewProgress(bob, store.state.assignments).trees, 1);
});

test("blocks changed mappings, a colliding target, and any unreconciled batch", async () => {
  const store = memoryStore();
  const input = snapshot([open]);
  const first = planMigration(input, mapping, store.state);
  await assert.rejects(applyMigration(store, input, [{ ...mapping[0]!, accountId: bob.accountId }], first.planId), /STALE_PLAN/);
  const collidingAssignment = { ...first.candidates[0]!.assignment, ownerId: bob.accountId };
  store.state = { ...store.state, assignments: [collidingAssignment] };
  const next = dryRunMigration(input, mapping, store.state);
  assert.equal(next.quarantined["target-conflict"], 1);
  await assert.rejects(applyMigration(store, input, mapping, next.planId), /UNRECONCILED_RECORDS/);
  assert.deepEqual(store.state.assignments, [collidingAssignment]);
});

test("rollback removes only untouched owned batch rows, never another owner with the same ID", async () => {
  const store = memoryStore();
  const input = snapshot([open]);
  const { planId } = dryRunMigration(input, mapping, store.state);
  await applyMigration(store, input, mapping, planId);
  const own = store.state.assignments[0]!;
  const unrelated = { ...own, ownerId: bob.accountId };
  store.state = { ...store.state, assignments: [own, unrelated] };
  assert.deepEqual(await rollbackMigration(store, planId), { status: "rolled-back", removed: 1 });
  assert.deepEqual(store.state.assignments, [unrelated]);
  assert.deepEqual(await rollbackMigration(store, planId), { status: "already-rolled-back", removed: 0 });
  await assert.rejects(applyMigration(store, input, mapping, planId), /BATCH_ROLLED_BACK/);
});

test("a later edit prevents any partial rollback", async () => {
  const store = memoryStore();
  const input = snapshot([open, completed], { observedCompletionConfirmed: true });
  const { planId } = dryRunMigration(input, mapping, store.state);
  await applyMigration(store, input, mapping, planId);
  const [own, other] = store.state.assignments;
  const edited = changeAssignment(alice, own!, own!.version,
    { type: "edit", details: { title: "Edited after import", subject: "", due: null } }, new Date(observedAt));
  store.state = { ...store.state, assignments: [edited, other!] };
  await assert.rejects(rollbackMigration(store, planId), /BATCH_CHANGED/);
  assert.deepEqual(store.state.assignments, [edited, other]);
  assert.equal(store.state.batches[0]?.status, "applied");
});

test("rollback refuses ambiguous receipts and duplicate owned rows without deleting any data", async () => {
  const store = memoryStore();
  const input = snapshot([open]);
  const { planId } = dryRunMigration(input, mapping, store.state);
  await applyMigration(store, input, mapping, planId);
  const applied = store.state;
  const receipt = applied.receipts[0]!;
  const assignment = applied.assignments[0]!;
  const collisions = [
    { ...applied, receipts: [{ ...receipt, ownerId: bob.accountId }, ...applied.receipts] },
    { ...applied, assignments: [...applied.assignments, assignment] },
  ];
  for (const collision of collisions) {
    store.state = collision;
    await assert.rejects(rollbackMigration(store, planId), /BATCH_CHANGED/);
    assert.deepEqual(store.state, collision);
  }
});
