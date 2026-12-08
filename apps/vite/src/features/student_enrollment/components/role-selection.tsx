import { useTranslation } from "react-i18next";
import { useEnrollmentContext } from "../context";
import { roleLabels } from "./labels";

export function RoleSelection() {
  const { t } = useTranslation();
  const { state, roleIntents, dispatch } = useEnrollmentContext();
  if (state.status !== "editing") return null;
  return (
    <fieldset className="grid gap-3" aria-describedby="enrollment-role-help">
      <legend className="mb-2 font-medium">{t("enrollmentRoleLegend")}</legend>
      <p id="enrollment-role-help" className="text-sm">{t("enrollmentRoleHelp")}</p>
      {roleIntents.map((role) => (
        <label key={role} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-base-300 p-3">
          <input
            className="radio radio-primary"
            type="radio"
            name="enrollment-role"
            value={role}
            checked={state.draft.roleIntent === role}
            aria-invalid={state.error === "role" || undefined}
            onChange={() => dispatch({ type: "choose-role", value: role })}
          />
          <span>{t(roleLabels[role])}</span>
        </label>
      ))}
    </fieldset>
  );
}
