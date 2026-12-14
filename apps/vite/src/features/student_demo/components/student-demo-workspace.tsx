import { Checkbox } from "@tverderesi/tessellate/checkbox";
import { useRef, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/ui/button";
import type { Filter } from "../entities/assignment-view";
import { useStudentDemo } from "../context";
import { activityLabels } from "./activity-labels";
import { AssignmentBrowserControls, AssignmentPagination } from "./assignment-browser";
import { AssignmentForm } from "./assignment-form";
import { AssignmentInstructions } from "./assignment-instructions";
import { formatDeadline } from "./deadline-display";
import { GroveProgress } from "./grove-progress";
import { WorkspaceOverview } from "./workspace-overview";
import { Deadlines } from "./deadlines";
import "./student-demo-scenery.css";

const filterText = {
  All: { label: "demoFilterAll", empty: "demoEmptyAll" },
  Open: { label: "demoFilterOpen", empty: "demoEmptyOpen" },
  Completed: { label: "demoFilterCompleted", empty: "demoEmptyCompleted" },
} as const satisfies Record<Filter, { label: string; empty: string }>;

export function StudentDemoWorkspace({ Grove }: { Grove: ComponentType<{ count: number }> }) {
  const groveTitle = useRef<HTMLHeadingElement>(null);
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? "en";
  const formatNumber = new Intl.NumberFormat(locale).format;
  const {
    announcement, assignmentChecks, assignmentsTitle, completeTask, deleteTask, dismissUndo, editButtons,
    editing, filter, filters, lastDeleted, query, selectFilter, shown, storageAvailable, clearFilters, hasAssignments,
    reward, toggleEditor, undoButton, undoDelete,
  } = useStudentDemo();

  return (
    <main id="student-demo" tabIndex={-1} className="student-meadow min-h-screen px-4 pb-12 pt-20 sm:px-8 sm:pt-24" aria-labelledby="student-demo-title">
      <div className="mx-auto max-w-5xl">
        <header className="student-meadow-intro mb-5 max-w-xl rounded-3xl p-4 sm:mb-12 sm:p-7">
          <a href="/" className="link mb-2 inline-flex min-h-11 items-center">{t("routeHome")}</a>
          <h1 id="student-demo-title" className="mb-3 text-4xl font-bold tracking-tight sm:text-5xl">{t("demoTitle")}</h1>
          <p className="max-w-prose">{t("demoIntro")}</p>
        </header>
        <WorkspaceOverview />
        {!storageAvailable && <p role="status" className="mb-4">{t("demoStorageUnavailable")}</p>}
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-labelledby="tasks-title" className="student-meadow-panel min-w-0 rounded-3xl p-4 sm:p-6">
            <h2 id="tasks-title" ref={assignmentsTitle} tabIndex={-1} className="mb-3 scroll-mt-24 text-xl font-semibold">{t("demoAssignments")}</h2>
            <p role="status" className="sr-only">{announcement && t(announcement.message, { title: announcement.title })}</p>
            {lastDeleted && (
              <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-base-100 p-3">
                <p className="min-w-0 break-words text-sm">{t("demoDeleted", { title: lastDeleted.task.title })}</p>
                <Button
                  ref={undoButton}
                  type="button"
                  intent="outline"
                  size="sm"
                  className="min-h-11"
                  onClick={undoDelete}
                >{t("demoUndo")}</Button>
                <Button
                  type="button"
                  intent="outline"
                  size="sm"
                  className="min-h-11"
                  onClick={dismissUndo}
                >{t("demoDismiss")}</Button>
              </div>
            )}
            <div role="group" aria-label={t("demoFilter")} className="mb-4 flex flex-wrap gap-2">
              {filters.map((view) => (
                <Button
                  type="button"
                  key={view}
                  intent={filter === view ? "primary" : "outline"}
                  size="sm"
                  aria-pressed={filter === view}
                  onClick={() => selectFilter(view)}
                >{t(filterText[view].label)}</Button>
              ))}
            </div>
            <p role="status" className={reward ? "mb-2 rounded-lg border border-success/40 bg-success/10 p-3 text-sm font-semibold" : "sr-only"}>
              {reward && t("demoGroveEarned", { count: reward.trees, trees: formatNumber(reward.trees) })}
            </p>
            {reward && <Button type="button" intent="outline" size="sm" className="mb-4 min-h-11"
              onClick={() => {
                groveTitle.current?.focus({ preventScroll: true });
                groveTitle.current?.scrollIntoView?.({ block: "nearest" });
              }}
            >{t("demoGroveVisit")}</Button>}
            <AssignmentBrowserControls />
            {shown.length === 0 ? (
              <div className="my-4 space-y-2">
                <p role="status">{t(!hasAssignments ? "demoEmptyAll" : query.subject || query.activity || query.deadline !== "any" ? "demoEmptyFiltered" : filterText[filter].empty)}</p>
                {hasAssignments && (filter !== "All" || query.subject || query.activity || query.deadline !== "any") && (
                  <Button type="button" intent="outline" size="sm" className="min-h-11" onClick={clearFilters}>{t("demoFilterClear")}</Button>
                )}
              </div>
            ) : (
              <ul className="mb-5 space-y-3">
                {shown.map((task) => (
                  <li key={task.id} className="student-assignment-card rounded-2xl p-3 sm:p-4" data-completed={task.completed}>
                    <label className="flex cursor-pointer flex-wrap items-center gap-2">
                      <Checkbox
                        className="student-assignment-check checkbox checkbox-primary checkbox-sm"
                        checked={task.completed}
                        ref={(checkbox) => {
                          if (checkbox) assignmentChecks.current.set(task.id, checkbox);
                          else assignmentChecks.current.delete(task.id);
                        }}
                        onChange={(event) => completeTask(task.id, event.currentTarget.checked)}
                      />
                      <span className="min-w-0 break-words font-semibold">{task.title}</span>
                    </label>
                    <p className="ml-7 break-words text-sm">
                      {task.subject && <>{task.subject} · </>}
                      {task.activity && <>{t(activityLabels[task.activity])} · </>}
                      {task.due && <>{t("demoDue")} <time dateTime={task.due}>{formatDeadline(task.due, locale)}</time> · </>}
                      {t("demoXp", { xp: formatNumber(task.xp) })}
                    </p>
                    {task.instructions && <AssignmentInstructions title={task.title} instructions={task.instructions} />}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        intent="outline"
                        size="sm"
                        className="min-h-11"
                        aria-label={t("demoEditTask", { title: task.title })}
                        aria-expanded={editing === task.id}
                        ref={(button) => {
                          if (button) editButtons.current.set(task.id, button);
                          else editButtons.current.delete(task.id);
                        }}
                        onClick={() => toggleEditor(task.id)}
                      >{t("demoEdit")}</Button>
                      <Button
                        type="button"
                        intent="outline"
                        size="sm"
                        className="min-h-11"
                        aria-label={t("demoDeleteTask", { title: task.title })}
                        onClick={() => deleteTask(task.id, task.title)}
                      >{t("demoDelete")}</Button>
                    </div>
                    {editing === task.id && (
                      <div className="mt-4 border-t border-base-300 pt-4">
                        <AssignmentForm existing={task} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <AssignmentPagination />
            <AssignmentForm />
          </section>
          <section aria-labelledby="grove-title" className="student-meadow-panel min-w-0 rounded-3xl p-4 sm:p-6">
            <GroveProgress Grove={Grove} headingRef={groveTitle} />
            <a
              className="link mt-3 inline-block text-sm"
              href={`${import.meta.env.BASE_URL}media/trees/CREDITS-trees.txt`}
            >{t("demoCredits")}</a>
          </section>
          <div className="md:col-span-2"><Deadlines /></div>
        </div>
      </div>
    </main>
  );
}
