import { useTranslation } from "react-i18next";
import { Button } from "@/ui/button";
import { formatDeadline } from "./deadline-display";
import type { Task } from "../entities/assignment";
import { useStudentDemo } from "../context";

const groupText = {
  overdue: { label: "deadlineOverdue", empty: "deadlineNoneOverdue" },
  upcoming: { label: "deadlineUpcoming", empty: "deadlineNoneUpcoming" },
} as const;

function DeadlinesList({ group, tasks, today }: { group: keyof typeof groupText; tasks: Task[]; today: string }) {
  const { t, i18n } = useTranslation();
  const { showAssignment } = useStudentDemo();
  const label = t(groupText[group].label);
  const locale = i18n.resolvedLanguage ?? "en";

  return (
    <div>
      <h3 className="mb-1 text-base font-semibold">{label}</h3>
      {tasks.length === 0 ? (
        <p className="text-sm">{t(groupText[group].empty)}</p>
      ) : (
        <ul aria-label={label} className="space-y-2">
          {tasks.map(({ id, title, subject, due }) => (
            <li key={id} className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-base-100 px-3 py-2">
              <div className="min-w-0 max-w-full break-words">
                <Button type="button" intent="link" size="sm"
                  className="min-h-11 h-auto max-w-full whitespace-normal px-0 py-2 text-left font-semibold underline"
                  aria-label={t("deadlineShowAssignment", { title })}
                  onClick={() => showAssignment(id)}
                ><span className="min-w-0 [overflow-wrap:anywhere]">{title}</span></Button>
                {subject && <span className="block text-sm">{subject}</span>}
              </div>
              <time className="whitespace-nowrap text-sm" dateTime={due}>
                {due === today ? t("deadlineToday") : formatDeadline(due, locale)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Deadlines() {
  const { t } = useTranslation();
  const { today, deadlines: { overdue, upcoming } } = useStudentDemo();
  return (
    <section aria-labelledby="deadlines-title" className="rounded-2xl bg-base-200 p-4 sm:p-6">
      <h2 id="deadlines-title" tabIndex={-1} className="mb-2 scroll-mt-24 text-xl font-semibold">{t("deadlinesTitle")}</h2>
      <p className="mb-4 text-sm">{t("deadlineSummary")}</p>
      {!overdue.length && !upcoming.length ? (
        <p>{t("deadlineEmpty")}</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <DeadlinesList group="overdue" tasks={overdue} today={today} />
          <DeadlinesList group="upcoming" tasks={upcoming} today={today} />
        </div>
      )}
    </section>
  );
}
