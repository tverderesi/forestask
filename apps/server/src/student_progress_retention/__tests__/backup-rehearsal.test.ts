import assert from "node:assert/strict";
import test from "node:test";
import { changeAssignment, createAssignment, viewProgress, type Assignment, type StudentActor } from "../../student-progress/assignments";

type Deletion =
  | { sequence: number; owner: string; kind: "account" }
  | { sequence: number; owner: string; kind: "assignment"; id: string };

// A synthetic, in-memory rehearsal. No backup loader, persistence client or production entry point.
function replayDeletions(snapshot: readonly Assignment[], backedUpThrough: number,
  requiredThrough: number, ledger: readonly Deletion[]) {
  if (!Number.isSafeInteger(backedUpThrough) || !Number.isSafeInteger(requiredThrough) ||
      backedUpThrough < 0 || requiredThrough < backedUpThrough ||
      ledger.length !== requiredThrough - backedUpThrough) {
    throw new Error("Deletion history does not cover the restore interval.");
  }
  const removedAccounts = new Set<string>();
  const removedAssignments = new Map<string, Set<string>>();
  for (const [offset, marker] of ledger.entries()) {
    if (marker.sequence !== backedUpThrough + offset + 1 || !marker.owner) {
      throw new Error("Ambiguous deletion history.");
    }
    if (marker.kind === "account") {
      removedAccounts.add(marker.owner);
    } else if (marker.kind === "assignment" && marker.id) {
      const ids = removedAssignments.get(marker.owner) ?? new Set<string>();
      ids.add(marker.id);
      removedAssignments.set(marker.owner, ids);
    } else {
      throw new Error("Invalid deletion marker.");
    }
  }
  return snapshot.filter((row) => !removedAccounts.has(row.ownerId) &&
    !removedAssignments.get(row.ownerId)?.has(row.id));
}

const alice: StudentActor = { role: "student", accountId: "fixture-alice" };
const bob: StudentActor = { role: "student", accountId: "fixture-bob" };
const completed = (actor: StudentActor, id: string) => changeAssignment(
  actor, createAssignment(actor, id, { title: "Fixture task", subject: "", due: null }), 1,
  { type: "setCompleted", completed: true }, new Date("2026-01-01T00:00:00.000Z"),
);
const snapshot = [completed(alice, "same"), completed(alice, "other"), completed(bob, "same")];

test("assignment deletion prevents old progress from returning and preserves another student's same-ID task", () => {
  const ledger: Deletion[] = [{ kind: "assignment", owner: alice.accountId, id: "same", sequence: 5 }];
  const recovered = replayDeletions(snapshot, 4, 5, ledger);
  assert.deepEqual(viewProgress(alice, recovered).assignments.map(({ id }) => id), ["other"]);
  assert.equal(viewProgress(alice, recovered).xp, 100);
  assert.deepEqual(viewProgress(bob, recovered), viewProgress(bob, snapshot));
  assert.equal(snapshot.length, 3);
});

test("account deletion keeps every old assignment and its XP and trees out of the restored view", () => {
  const recovered = replayDeletions(snapshot, 4, 5, [{ kind: "account", owner: alice.accountId, sequence: 5 }]);
  assert.deepEqual(viewProgress(alice, recovered), { assignments: [], xp: 0, trees: 0 });
  assert.deepEqual(viewProgress(bob, recovered), viewProgress(bob, snapshot));
});

test("refuses to produce a recoverable view with a missing or misordered deletion event", () => {
  const marker = { kind: "account", owner: alice.accountId, sequence: 6 } as const;
  assert.throws(() => replayDeletions(snapshot, 4, 6, [marker]), /cover/);
  assert.throws(() => replayDeletions(snapshot, 4, 6, [marker, { ...marker, sequence: 5 }]), /Ambiguous/);
  assert.throws(() => replayDeletions(snapshot, 4, 6, [{ ...marker, sequence: 5 }, { ...marker, sequence: 5 }]), /Ambiguous/);
});
