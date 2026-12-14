import { Input } from "@tverderesi/tessellate/input";
import { Field } from "@tverderesi/tessellate/field";
import { useTranslation } from "react-i18next";
import { useEnrollmentContext } from "../context";

export function ProfileField() {
  const { t } = useTranslation();
  const { state, dispatch, displayNameLimit } = useEnrollmentContext();
  if (state.status !== "editing") return null;
  const invalid = state.error === "profile";
  return (
    <Field
      className="grid gap-2 [&>label]:font-medium"
      label={t("enrollmentName")}
      controlId="enrollment-display-name"
      description={t("enrollmentNameHelp")}
      descriptionClassName="text-sm"
      describedBy={invalid ? "enrollment-error" : undefined}
      invalid={invalid}
      renderControl={(controlProps) => (
        <Input
          {...controlProps}
          className="input input-bordered w-full"
          autoComplete="off"
          spellCheck={false}
          required
          maxLength={displayNameLimit}
          value={state.draft.displayName}
          onChange={(event) => dispatch({ type: "change-name", value: event.currentTarget.value })}
        />
      )}
    />
  );
}
