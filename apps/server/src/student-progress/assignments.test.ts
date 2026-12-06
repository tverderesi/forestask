import assert from "node:assert/strict";
import { test } from "node:test";
import { AssignmentError, changeAssignment, createAssignment, viewProgress } from "./assignments";
import type { StudentActor } from "./assignments";

const alice = { accountId: "student-a", role: "student" } as const;
const bob = { accountId: "student-b", role: "student" } as const;
const now = new Date("2028-01-10T14:00:00Z");
const details = { title: " Read chapter 3 ", subject: " Literature ", due: "2028-02-29" };
const assignment = () => createAssignment(alice, "assignment-1", details);
const complete = { type: "setCompleted", completed: true } as const;
const fails = (code: AssignmentError["code"]) => (error: unknown) =>
  error instanceof AssignmentError && error.code === code;

test("assignment metadata is normalized and impossible calendar dates are rejected", () => {
  const record = assignment();
  assert.equal(record.title, "Read chapter 3");
  assert.equal(record.subject, "Literature");
  assert.equal(record.due, "2028-02-29");
  assert.equal(createAssignment(alice, "x", { ...details, subject: " ", due: null }).subject, "");
  assert.throws(() => createAssignment(alice, "x", { ...details, title: "x".repeat(121) }), fails("INVALID_INPUT"));
  assert.throws(() => createAssignment(alice, "x", { ...details, due: "2027-02-29" }), fails("INVALID_INPUT"));
  assert.throws(() => createAssignment(alice, "x", { ...details, title: " " }), fails("INVALID_INPUT"));
  assert.throws(() => createAssignment(alice, "x", { ...details, subject: "x".repeat(61) }), fails("INVALID_INPUT"));
});

test("only the verified student role can reach the domain; records are private by owner", () => {
  const record = assignment();
  const untrusted = { accountId: alice.accountId, role: "admin" } as unknown as StudentActor;
  assert.throws(() => viewProgress(untrusted, [record]), fails("FORBIDDEN"));
  assert.throws(() => createAssignment(undefined as unknown as StudentActor, "x", details), fails("FORBIDDEN"));
  assert.deepEqual(viewProgress(bob, [record]), { assignments: [], xp: 0, trees: 0 });
  assert.throws(() => changeAssignment(bob, record, 1, complete, now), fails("NOT_FOUND"));
  assert.throws(() => changeAssignment(bob, null, 1, complete, now), fails("NOT_FOUND"));
});

test("complete, replay, and repeat produce one completion, one XP award, and one tree", () => {
  const initial = assignment();
  const completed = changeAssignment(alice, initial, 1, complete, now);
  assert.throws(() => changeAssignment(alice, completed, 1, complete, now), fails("CONFLICT"));
  assert.equal(changeAssignment(alice, completed, 2, complete, new Date("2028-02-01")), completed);
  const { xp, trees, assignments } = viewProgress(alice, [completed]);
  assert.deepEqual({ xp, trees }, { xp: 100, trees: 1 });
  assert.deepEqual(assignments[0], {
    id: initial.id, title: initial.title, subject: initial.subject, due: initial.due,
    version: 2, completedAt: now.toISOString(),
  });
  assert.equal(initial.completion, null);
});

test("reopening clears XP, and retries from another device cannot silently re-complete", () => {
  const completed = changeAssignment(alice, assignment(), 1, complete, now);
  const reopened = changeAssignment(alice, completed, 2, { type: "setCompleted", completed: false }, now);
  assert.equal(viewProgress(alice, [reopened]).xp, 0);
  assert.throws(() => changeAssignment(alice, reopened, 2, complete, now), fails("CONFLICT"));
  const completedAgain = changeAssignment(alice, reopened, 3, complete, now);
  assert.equal(viewProgress(alice, [completedAgain]).xp, 100);
});

test("edit preserves completion and rejects a stale version", () => {
  const completed = changeAssignment(alice, assignment(), 1, complete, now);
  const edit = { type: "edit", details: { ...details, title: "Read chapter 4", due: null } } as const;
  assert.throws(() => changeAssignment(alice, completed, 1, edit, now), fails("CONFLICT"));
  const updated = changeAssignment(alice, completed, 2, edit, now);
  assert.equal(updated.title, "Read chapter 4");
  assert.equal(updated.completion, completed.completion);
});

test("deleting removes a record from the grove and only its owner can restore it", () => {
  const completed = changeAssignment(alice, assignment(), 1, complete, now);
  const deleted = changeAssignment(alice, completed, 2, { type: "delete" }, now);
  assert.deepEqual(viewProgress(alice, [deleted]), { assignments: [], xp: 0, trees: 0 });
  assert.throws(() => changeAssignment(alice, deleted, 3, complete, now), fails("NOT_FOUND"));
  assert.throws(() => changeAssignment(alice, deleted, 2, complete, now), fails("NOT_FOUND"));
  assert.throws(() => changeAssignment(alice, deleted, 2, { type: "restore" }, now), fails("CONFLICT"));
  assert.throws(() => changeAssignment(bob, deleted, 3, { type: "restore" }, now), fails("NOT_FOUND"));
  const restored = changeAssignment(alice, deleted, 3, { type: "restore" }, now);
  assert.equal(changeAssignment(alice, restored, 4, { type: "restore" }, now), restored);
  assert.equal(viewProgress(alice, [restored]).xp, 100);
});

test("grove thresholds use only the signed-in student's active completions", () => {
  const records = ["a", "b", "c"].map((id) =>
    changeAssignment(alice, createAssignment(alice, id, details), 1, complete, now));
  records.push(changeAssignment(bob, createAssignment(bob, "a", details), 1, complete, now));
  assert.deepEqual(
    [viewProgress(alice, records).xp, viewProgress(alice, records).trees],
    [300, 2],
  );
});

test("runtime field validation does not coerce untrusted scalar values", () => {
  assert.throws(() => createAssignment(alice, 7 as unknown as string, details), fails("INVALID_INPUT"));
  assert.throws(() =>
    createAssignment(alice, "x", { ...details, subject: null as unknown as string }), fails("INVALID_INPUT"));
  assert.throws(() =>
    changeAssignment(alice, assignment(), 1,
      { type: "setCompleted", completed: "false" as unknown as boolean }, now), fails("INVALID_INPUT"));
});
