// Dry-run only. Accepts caller-provided revision metadata, not database records.
// The report emits counts, never IDs, titles, or writable deletion filters.
export function summarizeAssignmentRetention(
  rows: ReadonlyArray<{ deletedAt: unknown }>,
  options: { asOf: Date; undoWindowMs: number },
) {
  const asOf = options.asOf.getTime();
  if (!Number.isFinite(asOf) || !Number.isSafeInteger(options.undoWindowMs) ||
      options.undoWindowMs <= 0) {
    throw new RangeError("A valid clock and positive undo window are required.");
  }
  const counts = { active: 0, undoable: 0, pastUndoWindow: 0, needsReview: 0 };
  for (const { deletedAt } of rows) {
    if (deletedAt === null) {
      counts.active += 1;
      continue;
    }
    const parsed = typeof deletedAt === "string" ? new Date(deletedAt) : null;
    if (!parsed || !Number.isFinite(parsed.getTime()) || parsed.toISOString() !== deletedAt ||
        parsed.getTime() > asOf) {
      counts.needsReview += 1;
    } else if (asOf - parsed.getTime() < options.undoWindowMs) {
      counts.undoable += 1;
    } else {
      counts.pastUndoWindow += 1;
    }
  }
  return counts;
}
