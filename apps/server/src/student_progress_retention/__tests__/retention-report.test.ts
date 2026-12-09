import assert from "node:assert/strict";
import test from "node:test";
import { summarizeAssignmentRetention } from "../retention-report";

const options = { asOf: new Date("2026-01-02T00:00:00.000Z"), undoWindowMs: 86_400_000 };

test("separates active, undoable and elapsed records at the exact cutoff", () => {
  const fixtures = [
    { deletedAt: null, ownerId: "not in the report" },
    { deletedAt: "2026-01-01T00:00:00.001Z" },
    { deletedAt: "2026-01-01T00:00:00.000Z" },
    { deletedAt: "2025-12-31T23:59:59.999Z" },
  ];
  assert.deepEqual(summarizeAssignmentRetention(fixtures, options), {
    active: 1, undoable: 1, pastUndoWindow: 2, needsReview: 0,
  });
});

test("flags malformed and future dates instead of counting them as elapsed", () => {
  const fixtures = [undefined, 0, "2026-01-01", "2026-02-30T00:00:00.000Z",
    "2026-01-02T00:00:00.001Z"].map((deletedAt) => ({ deletedAt }));
  assert.deepEqual(summarizeAssignmentRetention(fixtures, options), {
    active: 0, undoable: 0, pastUndoWindow: 0, needsReview: 5,
  });
});

test("rejects clocks and windows that could mark records expired accidentally", () => {
  for (const undoWindowMs of [0, -1, 1.5, NaN, Infinity]) {
    assert.throws(() => summarizeAssignmentRetention([], { ...options, undoWindowMs }), RangeError);
  }
  assert.throws(() => summarizeAssignmentRetention([], { ...options, asOf: new Date(NaN) }), RangeError);
});
