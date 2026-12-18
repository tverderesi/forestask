import { useTranslation } from "react-i18next";
import { Button } from "@/ui/button";
import { useStudentDemo } from "../context";
import { formatDeadline } from "./deadline-display";

export function WorkspaceOverview() {
  const { t, i18n } = useTranslation();
  const { nextAssignment, showNextAssignment } = useStudentDemo();
  return (
    <>
      <section aria-labelledby="demo-next-assignment" className="mb-3 flex flex-wrap items-center justify-between gap-3 student-meadow-panel rounded-3xl p-4 sm:p-5">
        <div className="min-w-0">
          <h2 id="demo-next-assignment" className="mb-1 text-sm font-semibold text-primary">{t("demoNextHeading")}</h2>
          <p className="break-words text-xl font-semibold">{nextAssignment?.title ?? t("demoNextCaughtUp")}</p>
          {nextAssignment?.due && <p className="mt-1 text-sm">
            {t("demoDue")} <time dateTime={nextAssignment.due}>{formatDeadline(nextAssignment.due, i18n.resolvedLanguage ?? "en")}</time>
          </p>}
        </div>
        {nextAssignment && <Button type="button" intent="primary" className="min-h-11" onClick={showNextAssignment}>{t("demoNextShow")}</Button>}
      </section>
      <nav aria-label={t("demoSections")} className="student-meadow-nav mb-5 flex w-fit flex-wrap gap-x-5 rounded-2xl px-4">
        <a href="#tasks-title" className="link inline-flex min-h-11 items-center">{t("demoAssignments")}</a>
        <a href="#demo-add-assignment" className="link inline-flex min-h-11 items-center">{t("demoAddForm")}</a>
        <a href="#grove-title" className="link inline-flex min-h-11 items-center">{t("demoForest")}</a>
        <a href="#deadlines-title" className="link inline-flex min-h-11 items-center">{t("demoJump")}</a>
      </nav>
    </>
  );
}
