import { useEffect, useReducer, useRef, type FormEvent } from "react";
import { avatarSchema, displayNameLimit, roleIntentSchema } from "../entities/enrollment";
import { enrollmentReducer, initialEnrollment, steps } from "../entities/enrollment-state";

export function useEnrollment() {
  const [state, dispatch] = useReducer(enrollmentReducer, undefined, initialEnrollment);
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const screen = state.status === "editing" ? state.step : state.status;

  useEffect(() => {
    heading.current?.focus();
  }, [screen]);

  useEffect(() => {
    if (state.status === "editing" && state.error) {
      form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [state]);

  function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    dispatch({ type: "advance" });
  }

  return {
    state, dispatch, advance, heading, form, steps,
    roleIntents: roleIntentSchema.options,
    avatars: avatarSchema.options,
    displayNameLimit,
  };
}
