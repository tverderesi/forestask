import { Disclosure } from "@tverderesi/tessellate/disclosure";
import { Select } from "@tverderesi/tessellate/select";
import { useTranslation } from "react-i18next";
import { Button } from "@/ui/button";
import { useStudentDemo } from "../context";
import { activityTypes } from "../entities/assignment";
import { assignmentSorts, deadlineFilters } from "../entities/assignment-view";
import { activityLabels } from "./activity-labels";

const sortLabels = {
  original: "demoSortOriginal",
  deadline: "demoSortDeadline",
  title: "demoSortTitle",
} as const;

const deadlineLabels = {
  any: "demoFilterAnyDeadline",
  overdue: "deadlineOverdue",
  upcoming: "deadlineUpcoming",
  undated: "demoFilterUndated",
} as const;

export function AssignmentBrowserControls() {
  const { t } = useTranslation();
  const { query, subjects, changeQuery, clearFilters } = useStudentDemo();
  const availableSubjects = query.subject && !subjects.includes(query.subject) ? [query.subject, ...subjects] : subjects;

  return (
    <Disclosure
      className="group mb-4 rounded-lg border border-base-300 p-2"
      summary={<>{t("demoSortAndFilter")}<span aria-hidden="true" className="group-open:rotate-180">⌄</span></>}
      summaryProps={{ className: "flex min-h-11 cursor-pointer items-center justify-between gap-2 px-2 font-medium" }}
    >
      <div className="grid grid-cols-1 gap-2 px-2 pb-2 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm">
          {t("demoSort")}
          <Select className="select select-bordered min-h-11 w-full min-w-0" value={query.sort} onChange={(e) => {
            const value = assignmentSorts.find((option) => option === e.currentTarget.value);
            if (value) changeQuery("sort", value);
          }}>
            {assignmentSorts.map((sort) => <option key={sort} value={sort}>{t(sortLabels[sort])}</option>)}
          </Select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm">
          {t("demoFilterSubject")}
          <Select className="select select-bordered min-h-11 w-full min-w-0" value={query.subject} onChange={(e) => changeQuery("subject", e.currentTarget.value)}>
            <option value="">{t("demoFilterAnySubject")}</option>
            {availableSubjects.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
          </Select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm">
          {t("demoFilterActivity")}
          <Select className="select select-bordered min-h-11 w-full min-w-0" value={query.activity} onChange={(e) => {
            const value = activityTypes.find((option) => option === e.currentTarget.value);
            changeQuery("activity", value ?? "");
          }}>
            <option value="">{t("demoFilterAnyActivity")}</option>
            {activityTypes.map((activity) => <option key={activity} value={activity}>{t(activityLabels[activity])}</option>)}
          </Select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm">
          {t("demoFilterDeadline")}
          <Select className="select select-bordered min-h-11 w-full min-w-0" value={query.deadline} onChange={(e) => {
            const value = deadlineFilters.find((option) => option === e.currentTarget.value);
            if (value) changeQuery("deadline", value);
          }}>
            {deadlineFilters.map((deadline) => <option key={deadline} value={deadline}>{t(deadlineLabels[deadline])}</option>)}
          </Select>
        </label>
        {(query.status !== "All" || query.subject || query.activity || query.deadline !== "any") && (
          <Button type="button" intent="outline" size="sm" className="min-h-11 sm:col-span-2" onClick={clearFilters}>{t("demoFilterClear")}</Button>
        )}
      </div>
    </Disclosure>
  );
}

export function AssignmentPagination() {
  const { t, i18n } = useTranslation();
  const { page, pageCount, selectPage } = useStudentDemo();
  if (pageCount === 1) return null;
  const { format } = new Intl.NumberFormat(i18n.resolvedLanguage ?? "en");

  return (
    <nav aria-label={t("demoPages")} className="mb-5 flex flex-wrap items-center justify-between gap-2">
      <Button type="button" size="sm" intent="outline" className="min-h-11" aria-label={t("demoPagePrevious")} disabled={page === 1} onClick={() => selectPage(page - 1)}>
        <span aria-hidden="true">←</span>
      </Button>
      <span role="status" className="text-sm">{t("demoPagePosition", { page: format(page), total: format(pageCount) })}</span>
      <Button type="button" size="sm" intent="outline" className="min-h-11" aria-label={t("demoPageNext")} disabled={page === pageCount} onClick={() => selectPage(page + 1)}>
        <span aria-hidden="true">→</span>
      </Button>
    </nav>
  );
}
