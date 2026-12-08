import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import { useTranslation } from "react-i18next";
import { useEnrollmentContext } from "../context";
import { roleLabels } from "./labels";

export function RoleSelection() {
  const { t } = useTranslation();
  const { state, roleIntents, dispatch } = useEnrollmentContext();
  if (state.status !== "editing") return null;
  const invalid = state.error === "role";

  return (
    <fieldset className="grid gap-3">
      <legend id="enrollment-role-label" className="mb-2 font-medium">{t("enrollmentRoleLegend")}</legend>
      <p id="enrollment-role-help" className="text-sm">{t("enrollmentRoleHelp")}</p>
      <RadioGroup
        aria-labelledby="enrollment-role-label"
        aria-describedby={invalid ? "enrollment-role-help enrollment-error" : "enrollment-role-help"}
        className="grid gap-3"
        value={state.draft.roleIntent}
        onValueChange={(value) => {
          if (value !== null) dispatch({ type: "choose-role", value });
        }}
      >
        {roleIntents.map((role) => (
          <Radio
            key={role}
            value={role}
            className="enrollment-role-card flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-base-300 p-3"
            aria-invalid={invalid || undefined}
          >
            <span aria-hidden="true" className="radio radio-primary" />
            <span>{t(roleLabels[role])}</span>
          </Radio>
        ))}
      </RadioGroup>
    </fieldset>
  );
}
