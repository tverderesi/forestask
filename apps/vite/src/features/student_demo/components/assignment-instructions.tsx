import { Disclosure } from "@tverderesi/tessellate/disclosure";
import { useTranslation } from "react-i18next";

export function AssignmentInstructions({ title, instructions }: { title: string; instructions: string }) {
  const { t } = useTranslation();
  return (
    <Disclosure
      className="student-assignment-instructions mt-2"
      summary={t("demoInstructions")}
      summaryProps={{
        "aria-label": t("demoInstructionsFor", { title }),
        className: "min-h-11 cursor-pointer rounded px-1 py-3 text-sm font-medium focus-visible:outline focus-visible:outline-primary",
      }}
    >
      <p className="whitespace-pre-wrap break-words border-t border-base-300 px-1 pt-2 text-sm">{instructions}</p>
    </Disclosure>
  );
}
