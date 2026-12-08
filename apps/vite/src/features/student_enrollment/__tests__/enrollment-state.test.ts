import { describe, expect, it } from "vitest";
import { enrollmentSchema } from "../entities/enrollment";
import { enrollmentReducer, initialEnrollment, type EnrollmentEvent } from "../entities/enrollment-state";

const reduce = (...events: EnrollmentEvent[]) => events.reduce(enrollmentReducer, initialEnrollment());

describe("enrollment capability boundary", () => {
  it("rejects out-of-order edits and never turns an admin string into a role", () => {
    const initial = initialEnrollment();
    expect(reduce({ type: "choose-avatar", value: "pine" }, { type: "change-name", value: "Fake" })).toEqual(initial);
    expect(reduce({ type: "choose-role", value: "admin" }, { type: "advance" }))
      .toMatchObject({ status: "editing", step: "role", error: "role", draft: { roleIntent: null } });
    expect(enrollmentSchema.safeParse({ roleIntent: "teacher", displayName: "Fake", avatar: "oak", privilegeLevel: "ADMIN" }).success)
      .toBe(false);
  });

  it("keeps valid values across back navigation and rejects avatar URLs", () => {
    const state = reduce(
      { type: "choose-role", value: "teacher" }, { type: "advance" },
      { type: "change-name", value: "  Sample  " }, { type: "advance" },
      { type: "choose-avatar", value: "sprout" }, { type: "back" }, { type: "advance" },
      { type: "choose-avatar", value: "https://example.invalid/avatar.png" },
    );
    expect(state).toMatchObject({
      status: "editing", step: "avatar", error: "avatar",
      draft: { roleIntent: "teacher", displayName: "Sample", avatar: "sprout" },
    });
  });

  it("blocks missing and oversized names and discards cancelled or restarted drafts", () => {
    expect(reduce({ type: "choose-role", value: "student" }, { type: "advance" },
      { type: "change-name", value: "x".repeat(49) }, { type: "advance" }))
      .toMatchObject({ status: "editing", step: "profile", error: "profile" });
    const state = reduce({ type: "choose-role", value: "student" }, { type: "advance" },
      { type: "change-name", value: "Sample" }, { type: "cancel" }, { type: "advance" });
    expect(state).toEqual({ status: "cancelled" });
    expect(enrollmentReducer(state, { type: "restart" })).toEqual(initialEnrollment());
  });

  it("returns a pure result limited to intent, display name and selected avatar", () => {
    expect(reduce({ type: "choose-role", value: "teacher" }, { type: "advance" },
      { type: "change-name", value: "Sample" }, { type: "advance" },
      { type: "choose-avatar", value: "oak" }, { type: "advance" })).toEqual({
      status: "done",
      result: { roleIntent: "teacher", displayName: "Sample", avatar: "oak" },
    });
  });
});
