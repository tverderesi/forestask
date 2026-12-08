import { useTranslation } from "react-i18next";
import { formatDeadline } from "./deadline-display";
import { useEffect, useReducer, useRef, useState } from "react";
import { ForestGrove } from "@/features/Forest/ForestGrove";
import { Button } from "@/ui/button";
import { AssignmentForm } from "./AssignmentForm";
import { AssignmentInstructions } from "./AssignmentInstructions";
import { activityLabels } from "./assignment-activity";
import { Deadlines } from "./Deadlines";
import { assignmentReducer, readTasks, saveTasks, treeCountFor, type TaskDetails } from "./tasks";

const views = ["All", "Open", "Completed"] as const;
type Filter = (typeof views)[number];
const filterText = {
  All: { label: "demoFilterAll", empty: "demoEmptyAll" },
  Open: { label: "demoFilterOpen", empty: "demoEmptyOpen" },
  Completed: { label: "demoFilterCompleted", empty: "demoEmptyCompleted" },
} as const satisfies Record<Filter, { label: string; empty: string }>;
type Announcement = { message: "demoAdded" | "demoSaved" | "demoRestored" | "demoDeletedUndo"; title: string };

export function StudentDemo() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? "en";
  const formatNumber = new Intl.NumberFormat(locale).format;
  const [{ tasks, lastDeleted }, dispatch] = useReducer(assignmentReducer, undefined, () => ({
    tasks: readTasks(),
    lastDeleted: null,
  }));
  const [editing, setEditing] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  const undoButton = useRef<HTMLButtonElement>(null);
  const assignmentsTitle = useRef<HTMLHeadingElement>(null);
  const restoreFocus = useRef<string | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  const [storageAvailable, setStorageAvailable] = useState(true);

  useEffect(() => {
    setStorageAvailable(saveTasks(tasks));
  }, [tasks]);

  const completed = tasks.filter((task) => task.completed);
  const xp = completed.reduce((total, task) => total + task.xp, 0);
  const trees = treeCountFor(xp);
  const shown = filter === "All"
    ? tasks
    : tasks.filter((task) => task.completed === (filter === "Completed"));

  useEffect(() => {
    if (restoreFocus.current) {
      (editButtons.current.get(restoreFocus.current) ?? assignmentsTitle.current)?.focus();
      restoreFocus.current = null;
    }
  }, [lastDeleted, editing]);

  useEffect(() => {
    if (lastDeleted) undoButton.current?.focus();
  }, [lastDeleted]);

  function addTask(details: TaskDetails) {
    dispatch({
      type: "add",
      task: { id: crypto.randomUUID(), ...details, xp: 100, completed: false },
    });
    setFilter("All");
    setAnnouncement({ message: "demoAdded", title: details.title });
  }

  function closeEditor(id: string) {
    restoreFocus.current = id;
    setEditing(null);
  }

  return (
    <section id="student-demo" className="min-h-screen snap-start px-4 pb-12 pt-24 sm:px-8" aria-labelledby="student-demo-title">
      <div className="mx-auto max-w-4xl">
        <h2 id="student-demo-title" className="mb-3 text-3xl font-semibold text-primary">{t("demoTitle")}</h2>
        <p className="mb-6 max-w-2xl">
          {t("demoIntro")}
        </p>
        <a href="#deadlines-title" className="link mb-6 inline-flex min-h-11 items-center">{t("demoJump")}</a>
        {!storageAvailable && <p role="status" className="mb-4">{t("demoStorageUnavailable")}</p>}
        <div className="grid items-start gap-6 md:grid-cols-2">
          <section aria-labelledby="grove-title" className="rounded-2xl bg-base-200 p-4 sm:p-6">
            <h3 id="grove-title" className="mb-2 text-xl font-semibold">{t("demoForest")}</h3>
            <p className="mb-4" role="status">{t("demoProgress", { count: trees, trees: formatNumber(trees), xp: formatNumber(xp) })}</p>
            <ForestGrove count={trees} />
            <a
              className="link mt-3 inline-block text-sm"
              href={`${import.meta.env.BASE_URL}media/trees/CREDITS-trees.txt`}
            >{t("demoCredits")}</a>
          </section>
          <section aria-labelledby="tasks-title" className="rounded-2xl bg-base-200 p-4 sm:p-6">
            <h3 id="tasks-title" ref={assignmentsTitle} tabIndex={-1} className="mb-3 text-xl font-semibold">{t("demoAssignments")}</h3>
            <p role="status" className="sr-only">{announcement && t(announcement.message, { title: announcement.title })}</p>
            {lastDeleted && (
              <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-base-100 p-3">
                <p className="min-w-0 break-words text-sm">{t("demoDeleted", { title: lastDeleted.task.title })}</p>
                <button
                  ref={undoButton}
                  type="button"
                  className="btn btn-outline btn-sm min-h-11"
                  onClick={() => {
                    restoreFocus.current = lastDeleted.task.id;
                    dispatch({ type: "undoDelete" });
                    setAnnouncement({ message: "demoRestored", title: lastDeleted.task.title });
                  }}
                >{t("demoUndo")}</button>
                <Button
                  type="button"
                  intent="outline"
                  size="sm"
                  className="min-h-11"
                  onClick={() => {
                    dispatch({ type: "dismissUndo" });
                    assignmentsTitle.current?.focus();
                  }}
                >{t("demoDismiss")}</Button>
              </div>
            )}
            <div role="group" aria-label={t("demoFilter")} className="mb-4 flex flex-wrap gap-2">
              {views.map((view) => (
                <Button
                  type="button"
                  key={view}
                  intent={filter === view ? "primary" : "outline"}
                  size="sm"
                  aria-pressed={filter === view}
                  onClick={() => {
                    setEditing(null);
                    setFilter(view);
                  }}
                >{t(filterText[view].label)}</Button>
              ))}
            </div>
            {shown.length === 0 ? (
              <p className="my-4">{t(filterText[filter].empty)}</p>
            ) : (
              <ul className="mb-5 space-y-2">
                {shown.map((task) => (
                  <li key={task.id} className="rounded-lg bg-base-100 p-3">
                    <label className="flex cursor-pointer flex-wrap items-center gap-2">
                      <input
                        type="checkbox"
                        className="checkbox checkbox-primary checkbox-sm"
                        checked={task.completed}
                        onChange={(event) => {
                          dispatch({ type: "complete", id: task.id, completed: event.currentTarget.checked });
                          if (filter !== "All" && editing === task.id) setEditing(null);
                        }}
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
                      <button
                        type="button"
                        className="btn btn-outline btn-sm min-h-11"
                        aria-label={t("demoEditTask", { title: task.title })}
                        aria-expanded={editing === task.id}
                        ref={(button) => {
                          if (button) editButtons.current.set(task.id, button);
                          else editButtons.current.delete(task.id);
                        }}
                        onClick={() => editing === task.id ? closeEditor(task.id) : setEditing(task.id)}
                      >{t("demoEdit")}</button>
                      <Button
                        type="button"
                        intent="outline"
                        size="sm"
                        className="min-h-11"
                        aria-label={t("demoDeleteTask", { title: task.title })}
                        onClick={() => {
                          if (editing === task.id) setEditing(null);
                          dispatch({ type: "delete", id: task.id });
                          setAnnouncement({ message: "demoDeletedUndo", title: task.title });
                        }}
                      >{t("demoDelete")}</Button>
                    </div>
                    {editing === task.id && (
                      <div className="mt-4 border-t border-base-300 pt-4">
                        <AssignmentForm
                          existing={task}
                          onSave={(details) => {
                            dispatch({ type: "edit", id: task.id, details });
                            closeEditor(task.id);
                            setAnnouncement({ message: "demoSaved", title: details.title });
                          }}
                          onCancel={() => closeEditor(task.id)}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <AssignmentForm onSave={addTask} />
          </section>
          <div className="md:col-span-2"><Deadlines tasks={tasks} /></div>
        </div>
      </div>
    </section>
  );
}
