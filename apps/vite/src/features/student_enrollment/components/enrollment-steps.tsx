import { useTranslation } from "react-i18next";
import { useEnrollmentContext } from "../context";
import { stepLabels } from "./labels";

export function EnrollmentSteps() {
  const { t } = useTranslation();
  const { state, steps } = useEnrollmentContext();
  if (state.status !== "editing") return null;
  return (
    <ol aria-label={t("enrollmentSteps")} className="grid grid-cols-3 gap-2 text-sm">
      {steps.map((step, index) => (
        <li
          key={step}
          aria-current={step === state.step ? "step" : undefined}
          className="min-w-0 break-words rounded-lg border border-base-300 p-2 aria-[current=step]:border-primary aria-[current=step]:font-semibold"
        >
          {t("enrollmentStepLabel", { number: index + 1, label: t(stepLabels[step]) })}
        </li>
      ))}
    </ol>
  );
}
