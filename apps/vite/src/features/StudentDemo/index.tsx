import { useEffect, useReducer, useRef, useState } from "react";
import { ForestGrove } from "@/features/Forest/ForestGrove";
import { Button } from "@/ui/button";
import { AssignmentForm } from "./AssignmentForm";
import { Deadlines } from "./Deadlines";
import { assignmentReducer, readTasks, saveTasks, treeCountFor, type TaskDetails, type TaskStoreOptions } from "./tasks";

const views = ["All", "Open", "Completed"] as const;
type Filter = (typeof views)[number];

export function StudentDemo({ store, workspace = false }: { store?: TaskStoreOptions; workspace?: boolean } = {}) {
  const [{ tasks, lastDeleted }, dispatch] = useReducer(assignmentReducer, undefined, () => ({
    tasks: readTasks(store),
    lastDeleted: null,
  }));
  const [editing, setEditing] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  const undoButton = useRef<HTMLButtonElement>(null);
  const assignmentsTitle = useRef<HTMLHeadingElement>(null);
  const restoreFocus = useRef<string | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  const [storageAvailable, setStorageAvailable] = useState(true);

  useEffect(() => {
    setStorageAvailable(saveTasks(tasks, store));
  }, [tasks, store]);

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
    setAnnouncement(`Added “${details.title}”.`);
  }

  function closeEditor(id: string) {
    restoreFocus.current = id;
    setEditing(null);
  }

  return (
    <section id="student-demo" className={workspace ? "px-4 pb-12 pt-5 sm:px-8" : "min-h-screen snap-start px-4 pb-12 pt-24 sm:px-8"} aria-labelledby="student-demo-title">
      <div className="mx-auto max-w-4xl">
        <h2 id="student-demo-title" className="mb-3 text-3xl font-semibold text-primary">{workspace ? "Student home" : "Grow your forest"}</h2>
        {!workspace && <p className="mb-6 max-w-2xl">
          Complete assignments to earn XP and grow the original Forestask trees.
          This demo saves tasks in this browser only; no account or school connection is needed.
        </p>}
        <a href="#deadlines-title" className="link mb-6 inline-flex min-h-11 items-center">Jump to deadlines</a>
        {!storageAvailable && <p role="status" className="mb-4">Browser storage is unavailable. Tasks won’t survive a reload.</p>}
        <div className="grid items-start gap-6 md:grid-cols-2">
          <section aria-labelledby="grove-title" className="rounded-2xl bg-base-200 p-4 sm:p-6">
            <h3 id="grove-title" className="mb-2 text-xl font-semibold">Your forest</h3>
            <p className="mb-4" role="status">{xp} XP · {trees} {trees === 1 ? "tree" : "trees"}</p>
            <ForestGrove count={trees} />
            <a
              className="link mt-3 inline-block text-sm"
              href={`${import.meta.env.BASE_URL}media/trees/CREDITS-trees.txt`}
            >Tree art credits</a>
          </section>
          <section aria-labelledby="tasks-title" className="rounded-2xl bg-base-200 p-4 sm:p-6">
            <h3 id="tasks-title" ref={assignmentsTitle} tabIndex={-1} className="mb-3 text-xl font-semibold">Assignments</h3>
            <p role="status" className="sr-only">{announcement}</p>
            {lastDeleted && (
              <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-base-100 p-3">
                <p className="min-w-0 break-words text-sm">Deleted “{lastDeleted.task.title}”.</p>
                <button
                  ref={undoButton}
                  type="button"
                  className="btn btn-outline btn-sm min-h-11"
                  onClick={() => {
                    restoreFocus.current = lastDeleted.task.id;
                    dispatch({ type: "undoDelete" });
                    setAnnouncement(`Restored “${lastDeleted.task.title}”.`);
                  }}
                >Undo deletion</button>
                <Button
                  type="button"
                  intent="outline"
                  size="sm"
                  className="min-h-11"
                  onClick={() => {
                    dispatch({ type: "dismissUndo" });
                    assignmentsTitle.current?.focus();
                  }}
                >Dismiss</Button>
              </div>
            )}
            <div role="group" aria-label="Filter assignments" className="mb-4 flex flex-wrap gap-2">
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
                >{view}</Button>
              ))}
            </div>
            {shown.length === 0 ? (
              <p className="my-4">No {filter.toLowerCase()} assignments.</p>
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
                      {task.due && <>Due <time dateTime={task.due}>{task.due}</time> · </>}
                      {task.xp} XP
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm min-h-11"
                        aria-label={`Edit ${task.title}`}
                        aria-expanded={editing === task.id}
                        ref={(button) => {
                          if (button) editButtons.current.set(task.id, button);
                          else editButtons.current.delete(task.id);
                        }}
                        onClick={() => editing === task.id ? closeEditor(task.id) : setEditing(task.id)}
                      >Edit</button>
                      <Button
                        type="button"
                        intent="outline"
                        size="sm"
                        className="min-h-11"
                        aria-label={`Delete ${task.title}`}
                        onClick={() => {
                          if (editing === task.id) setEditing(null);
                          dispatch({ type: "delete", id: task.id });
                          setAnnouncement(`Deleted “${task.title}”. You can undo the deletion.`);
                        }}
                      >Delete</Button>
                    </div>
                    {editing === task.id && (
                      <div className="mt-4 border-t border-base-300 pt-4">
                        <AssignmentForm
                          existing={task}
                          onSave={(details) => {
                            dispatch({ type: "edit", id: task.id, details });
                            closeEditor(task.id);
                            setAnnouncement(`Saved “${details.title}”.`);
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
