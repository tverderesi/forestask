import { Progress } from "@tverderesi/tessellate/progress";
import type { ComponentType, RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useStudentDemo } from "../context";

export function GroveProgress({ Grove, headingRef }: {
  Grove: ComponentType<{ count: number }>;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const { t, i18n } = useTranslation();
  const { groveProgress, trees, xp } = useStudentDemo();
  const format = new Intl.NumberFormat(i18n.resolvedLanguage ?? "en").format;

  return (
    <>
      <h2 id="grove-title" ref={headingRef} tabIndex={-1} className="mb-2 scroll-mt-24 text-xl font-semibold">
        {t("demoForest")}
      </h2>
      <p className="mb-2 font-medium">{t("demoProgress", { count: trees, trees: format(trees), xp: format(xp) })}</p>
      {groveProgress ? (
        <div className="mb-4">
          <p id="grove-progress-label" className="text-sm">{t("demoGroveNext", { xp: format(groveProgress.remaining) })}</p>
          <Progress className="progress progress-primary h-2 w-full" aria-labelledby="grove-progress-label"
            value={groveProgress.current} max={groveProgress.target} />
        </div>
      ) : <p className="mb-4 text-sm">{t("demoGroveFull")}</p>}
      <Grove count={trees} />
    </>
  );
}
