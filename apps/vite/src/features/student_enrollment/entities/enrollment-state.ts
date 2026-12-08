import { avatarSchema, displayNameSchema, enrollmentSchema, roleIntentSchema, type Avatar, type Enrollment, type RoleIntent } from "./enrollment";

export const steps = ["role", "profile", "avatar"] as const;
export type Step = (typeof steps)[number];
type Draft = { roleIntent: RoleIntent | null; displayName: string; avatar: Avatar | null };
type Editing = { status: "editing"; step: Step; draft: Draft; error: Step | null };
export type EnrollmentState = Editing | { status: "done"; result: Enrollment } | { status: "cancelled" };
export type EnrollmentEvent =
  | { type: "choose-role"; value: unknown }
  | { type: "change-name"; value: string }
  | { type: "choose-avatar"; value: unknown }
  | { type: "advance" }
  | { type: "back" }
  | { type: "cancel" }
  | { type: "restart" };

export function initialEnrollment(): EnrollmentState {
  return { status: "editing", step: "role", error: null, draft: { roleIntent: null, displayName: "", avatar: null } };
}

function move(state: Editing, step: Step): Editing {
  return { ...state, step, error: null };
}

export function enrollmentReducer(state: EnrollmentState, event: EnrollmentEvent): EnrollmentState {
  if (event.type === "restart") return initialEnrollment();
  if (state.status !== "editing") return state;

  switch (event.type) {
    case "cancel":
      return { status: "cancelled" };
    case "choose-role": {
      if (state.step !== "role") return state;
      const value = roleIntentSchema.safeParse(event.value);
      return value.success ? { ...state, error: null, draft: { ...state.draft, roleIntent: value.data } } : { ...state, error: "role" };
    }
    case "change-name":
      if (state.step !== "profile") return state;
      return { ...state, error: null, draft: { ...state.draft, displayName: event.value } };
    case "choose-avatar": {
      if (state.step !== "avatar") return state;
      const value = avatarSchema.safeParse(event.value);
      return value.success ? { ...state, error: null, draft: { ...state.draft, avatar: value.data } } : { ...state, error: "avatar" };
    }
    case "back":
      return state.step === "avatar" ? move(state, "profile") : state.step === "profile" ? move(state, "role") : state;
    case "advance": {
      if (state.step === "role") {
        return state.draft.roleIntent ? move(state, "profile") : { ...state, error: "role" };
      }
      if (state.step === "profile") {
        const name = displayNameSchema.safeParse(state.draft.displayName);
        return name.success ? move({ ...state, draft: { ...state.draft, displayName: name.data } }, "avatar") : { ...state, error: "profile" };
      }
      const result = enrollmentSchema.safeParse(state.draft);
      return result.success ? { status: "done", result: result.data } : { ...state, error: "avatar" };
    }
  }
}
