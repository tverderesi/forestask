import type { Task } from "./assignment";

export const filters = ["All", "Open", "Completed"] as const;
export type Filter = (typeof filters)[number];

export function visibleAssignments(tasks: Task[], filter: Filter): Task[] {
  return filter === "All" ? tasks : tasks.filter((task) => task.completed === (filter === "Completed"));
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
    .filter(({ completed, due }) => !completed && /^\d{4}-\d{2}-\d{2}$/.test(due))
    .sort((a, b) => a.due.localeCompare(b.due));
  return {
    overdue: dated.filter(({ due }) => due < today),
    upcoming: dated.filter(({ due }) => due >= today),
  };
}

// The XP thresholds from the legacy student dashboard.
const xpLevels = [100, 250, 500, 950, 1000, 1500, 2200, 2700, 3200, 3700, 4500];
export const treeCountFor = (xp: number) => xpLevels.filter((threshold) => xp >= threshold).length;
