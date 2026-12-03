import { useEffect, useState, type FormEvent } from "react";
import { ForestGrove } from "@/features/Forest/ForestGrove";
import { Button } from "@/ui/button";
import { readTasks, saveTasks, treeCountFor } from "./tasks";

const views = ["All", "Open", "Completed"] as const;
type Filter = (typeof views)[number];

export function StudentDemo() {
  const [tasks, setTasks] = useState(readTasks);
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

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get("title") ?? "").trim();
    if (!title) return;
    const task = {
      id: crypto.randomUUID(),
      title,
      subject: String(data.get("subject") ?? "").trim(),
      due: String(data.get("due") ?? ""),
      xp: 100,
      completed: false,
    };
    setTasks((previous) => [...previous, task]);
    setFilter("All");
    form.reset();
  }

  return (
    <section id="student-demo" className="min-h-screen snap-start px-4 pb-12 pt-24 sm:px-8" aria-labelledby="student-demo-title">
      <div className="mx-auto max-w-4xl">
        <h2 id="student-demo-title" className="mb-3 text-3xl font-semibold text-primary">Grow your forest</h2>
        <p className="mb-6 max-w-2xl">
          Complete assignments to earn XP and grow the original Forestask trees.
          This demo saves tasks in this browser only; no account or school connection is needed.
        </p>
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
            <h3 id="tasks-title" className="mb-3 text-xl font-semibold">Assignments</h3>
            <div role="group" aria-label="Filter assignments" className="mb-4 flex flex-wrap gap-2">
              {views.map((view) => (
                <Button
                  type="button"
                  key={view}
                  intent={filter === view ? "primary" : "outline"}
                  size="sm"
                  aria-pressed={filter === view}
                  onClick={() => setFilter(view)}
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
                          const completed = event.currentTarget.checked;
                          setTasks((previous) => previous.map((item) =>
                            item.id === task.id ? { ...item, completed } : item
                          ));
                        }}
                      />
                      <span className="min-w-0 break-words font-semibold">{task.title}</span>
                    </label>
                    <p className="ml-7 break-words text-sm">
                      {task.subject && <>{task.subject} · </>}
                      {task.due && <>Due <time dateTime={task.due}>{task.due}</time> · </>}
                      {task.xp} XP
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={addTask} className="grid gap-3">
              <label className="grid gap-1">
                Assignment name
                <input name="title" className="input input-bordered w-full" required maxLength={120} />
              </label>
              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
                <label className="grid gap-1">
                  Subject (optional)
                  <input name="subject" className="input input-bordered w-full" maxLength={60} />
                </label>
                <label className="grid gap-1">
                  Deadline (optional)
                  <input type="date" name="due" className="input input-bordered w-full min-w-0" />
                </label>
              </div>
              <Button type="submit">Add assignment</Button>
            </form>
          </section>
        </div>
      </div>
    </section>
  );
}
