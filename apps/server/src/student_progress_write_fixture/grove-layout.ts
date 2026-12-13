import { AssignmentError } from "../student-progress/assignments";

const plotCount = 16;
const isPlot = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < plotCount;

export type GroveMove = Readonly<{ expectedVersion: number; slot: number; plot: number }>;

export function validateGroveMove(move: GroveMove) {
  if (!Number.isSafeInteger(move.expectedVersion) || move.expectedVersion < 0 ||
      move.expectedVersion >= Number.MAX_SAFE_INTEGER || !isPlot(move.slot) || !isPlot(move.plot)) {
    throw new AssignmentError("INVALID_INPUT");
  }
}

export function groveView(earned: number, preferences: readonly number[]) {
  const used = new Set<number>();
  return Array.from({ length: Math.min(earned, plotCount) }, (_, slot) => {
    const saved = preferences[slot];
    let plot = isPlot(saved) && !used.has(saved) ? saved : 0;
    while (used.has(plot)) plot += 1;
    used.add(plot);
    return plot;
  });
}

export function moveEarnedTree(
  earned: number, preferences: readonly number[], { slot, plot }: GroveMove,
): readonly number[] {
  const visible = groveView(earned, preferences);
  if (slot >= visible.length) throw new AssignmentError("INVALID_INPUT");
  if (visible[slot] === plot) return preferences;
  const other = visible.indexOf(plot);
  if (other !== -1) visible[other] = visible[slot];
  visible[slot] = plot;
  return [...visible, ...preferences.slice(visible.length)];
}

export function assertStoredGrove(version: number, plots: readonly number[]) {
  if (!Number.isSafeInteger(version) || version < 1 || !Array.isArray(plots) ||
      plots.length > plotCount || !Array.from(plots).every(isPlot)) {
    throw new Error("Invalid fixture grove record");
  }
}
