import { Stepper } from "@tverderesi/tessellate/stepper";
import { useTranslation } from "react-i18next";
import { useEnrollmentContext } from "../context";
import { stepLabels } from "./labels";

export function EnrollmentSteps() {
  const { t } = useTranslation();
  const { state, steps } = useEnrollmentContext();
  if (state.status !== "editing") return null;
  return (
    <Stepper
      label={t("enrollmentSteps")}
      className="grid grid-cols-3 gap-2 text-sm"
      stepClassName="min-w-0 break-words rounded-lg border border-base-300 p-2 aria-[current=step]:border-primary aria-[current=step]:font-semibold"
      steps={steps}
      currentStep={state.step}
      renderStep={(step, index) => t("enrollmentStepLabel", { number: index + 1, label: t(stepLabels[step]) })}
    />
  );
}
