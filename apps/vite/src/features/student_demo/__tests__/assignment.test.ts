import { afterEach, describe, expect, it, vi } from "vitest";
import { assignmentDetailsSchema, formLimits, storedAssignmentsSchema } from "../entities/assignment";
import { assignmentReducer } from "../entities/assignment-state";
import { completedXp } from "../entities/assignment-view";
import { readAssignments, saveAssignments, storageKey } from "../service";

const card = { id: "a", title: "Sketch a leaf", subject: "Art", due: "", completed: true, xp: 100 };

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("student demo assignment boundaries", () => {
  it("rejects invalid progress at the stored boundary but salvages unknown optional metadata", () => {
    expect(storedAssignmentsSchema.safeParse([{ ...card, xp: -1 }]).success).toBe(false);
    expect(storedAssignmentsSchema.safeParse([{ ...card, completed: "true" }]).success).toBe(false);
    expect(storedAssignmentsSchema.parse([
      { ...card, instructions: { wrong: true }, activity: "constructor", unknown: true },
    ])).toEqual([card]);
  });

  it("normalizes authored metadata without changing its internal line breaks", () => {
    expect(assignmentDetailsSchema.safeParse({ ...card, title: "  " }).success).toBe(false);
    expect(assignmentDetailsSchema.parse({ ...card, activity: "test", instructions: "  A\nB  " }))
      .toEqual({ title: card.title, subject: card.subject, due: card.due, activity: "test", instructions: "A\nB" });
    expect(assignmentDetailsSchema.parse({ ...card, instructions: "a".repeat(formLimits.instructions + 2) }).instructions)
      .toHaveLength(formLimits.instructions);
  });

  it("distinguishes an empty saved list from malformed or unavailable storage", () => {
    expect(saveAssignments([])).toBe(true);
    expect(readAssignments()).toEqual([]);
    localStorage.setItem(storageKey, "not json");
    expect(readAssignments()).toHaveLength(2);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    expect(saveAssignments([card])).toBe(false);
  });

  it("edits details without changing completion, XP, or stable assignment identity", () => {
    const updated = assignmentReducer({ tasks: [card], lastDeleted: null }, {
      type: "edit",
      id: card.id,
      details: { title: "Sketch a branch", subject: "Art", due: "", activity: "homework", instructions: "Label the bark." },
    });
    expect(updated.tasks).toEqual([{ ...card, title: "Sketch a branch", activity: "homework", instructions: "Label the bark." }]);
    expect(completedXp(updated.tasks)).toBe(100);
  });
});
