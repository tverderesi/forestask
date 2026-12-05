import { deadlinesFor, localDay, type Task } from "./tasks";

function DeadlinesList({ label, tasks, today }: { label: string; tasks: Task[]; today: string }) {
  return (
    <div>
      <h4 className="mb-1 text-base font-semibold">{label}</h4>
      {tasks.length === 0 ? (
        <p className="text-sm">Nothing {label.toLowerCase()}.</p>
      ) : (
        <ul aria-label={label} className="space-y-2">
          {tasks.map(({ id, title, subject, due }) => (
            <li key={id} className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-base-100 px-3 py-2">
              <div className="min-w-0 break-words">
                <span className="font-medium">{title}</span>
                {subject && <span className="block text-sm">{subject}</span>}
              </div>
              <time className="whitespace-nowrap text-sm" dateTime={due}>{due === today ? "Today" : due}</time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Deadlines({ tasks }: { tasks: Task[] }) {
  const today = localDay();
  const { overdue, upcoming } = deadlinesFor(tasks, today);
  return (
    <section aria-labelledby="deadlines-title" className="rounded-2xl bg-base-200 p-4 sm:p-6">
      <h3 id="deadlines-title" tabIndex={-1} className="mb-2 scroll-mt-24 text-xl font-semibold">Deadlines</h3>
      <p className="mb-4 text-sm">Open assignments with a deadline, soonest first.</p>
      {!overdue.length && !upcoming.length ? (
        <p>No open assignments with a deadline.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <DeadlinesList label="Overdue" tasks={overdue} today={today} />
          <DeadlinesList label="Upcoming" tasks={upcoming} today={today} />
        </div>
      )}
    </section>
  );
}
