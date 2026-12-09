import type { ActivityType, Task } from "./assignment";

export const filters = ["All", "Open", "Completed"] as const;
export type Filter = (typeof filters)[number];

export const assignmentSorts = ["original", "deadline", "title"] as const;
export const deadlineFilters = ["any", "overdue", "upcoming", "undated"] as const;
export const assignmentsPerPage = 5;

export type AssignmentQuery = {
  status: Filter;
  subject: string;
  activity: ActivityType | "";
  deadline: (typeof deadlineFilters)[number];
  sort: (typeof assignmentSorts)[number];
};

export const defaultAssignmentQuery: AssignmentQuery = {
  status: "All", subject: "", activity: "", deadline: "any", sort: "original",
};

const hasDeadline = (due: string) => /^\d{4}-\d{2}-\d{2}$/.test(due);

export function selectAssignments(tasks: readonly Task[], query: AssignmentQuery, today: string, locale: string) {
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
  const subjects = [...new Set(tasks.map((task) => task.subject).filter(Boolean))].sort(collator.compare);
  const matches = tasks.filter((task) => {
    if (query.status !== "All" && task.completed !== (query.status === "Completed")) return false;
    if (query.subject && task.subject !== query.subject) return false;
    if (query.activity && task.activity !== query.activity) return false;
    if (query.deadline === "undated") return !hasDeadline(task.due);
    if (query.deadline === "overdue") return hasDeadline(task.due) && task.due < today;
    if (query.deadline === "upcoming") return hasDeadline(task.due) && task.due >= today;
    return true;
  });
  if (query.sort === "title") matches.sort((a, b) => collator.compare(a.title, b.title));
  if (query.sort === "deadline") matches.sort((a, b) => {
    const aDate = hasDeadline(a.due) ? a.due : "9999-99-99";
    const bDate = hasDeadline(b.due) ? b.due : "9999-99-99";
    return aDate.localeCompare(bDate);
  });
  return { matches, subjects };
}

export function paginateAssignments(matches: readonly Task[], requestedPage: number) {
  const pageCount = Math.max(1, Math.ceil(matches.length / assignmentsPerPage));
  const page = Math.max(1, Math.min(requestedPage, pageCount));
  const start = (page - 1) * assignmentsPerPage;
  return { page, pageCount, shown: matches.slice(start, start + assignmentsPerPage) };
}

export function completedXp(tasks: Task[]): number {
  return tasks.reduce((total, task) => total + (task.completed ? task.xp : 0), 0);
}

export function localDay(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function deadlinesFor(tasks: Task[], today = localDay()) {
  const dated = tasks
    .filter(({ completed, due }) => !completed && hasDeadline(due))
    .sort((a, b) => a.due.localeCompare(b.due));
  return {
    overdue: dated.filter(({ due }) => due < today),
    upcoming: dated.filter(({ due }) => due >= today),
  };
}

// The XP thresholds from the legacy student dashboard.
const xpLevels = [100, 250, 500, 950, 1000, 1500, 2200, 2700, 3200, 3700, 4500];
export const treeCountFor = (xp: number) => xpLevels.filter((threshold) => xp >= threshold).length;

export function groveProgressFor(xp: number) {
  const trees = treeCountFor(xp);
  const previous = xpLevels[trees - 1] ?? 0;
  const next = xpLevels[trees];
  return next === undefined ? null : {
    current: Math.max(0, xp - previous),
    target: next - previous,
    remaining: next - xp,
  };
}
