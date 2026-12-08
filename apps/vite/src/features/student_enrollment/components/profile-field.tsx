import { useTranslation } from "react-i18next";
import { useEnrollmentContext } from "../context";

export function ProfileField() {
  const { t } = useTranslation();
  const { state, dispatch, displayNameLimit } = useEnrollmentContext();
  if (state.status !== "editing") return null;
  return (
    <div className="grid gap-2">
      <label htmlFor="enrollment-display-name" className="font-medium">{t("enrollmentName")}</label>
      <input
        id="enrollment-display-name"
        className="input input-bordered w-full"
        autoComplete="off"
        spellCheck={false}
        required
        maxLength={displayNameLimit}
        value={state.draft.displayName}
        aria-describedby={state.error === "profile" ? "enrollment-name-help enrollment-error" : "enrollment-name-help"}
        aria-invalid={state.error === "profile" || undefined}
        onChange={(event) => dispatch({ type: "change-name", value: event.currentTarget.value })}
      />
      <span id="enrollment-name-help" className="text-sm">{t("enrollmentNameHelp")}</span>
    </div>
  );
}
