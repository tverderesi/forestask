import { z } from "zod";

export const plotCount = 16;

const plotSchema = z.number().int().min(0).max(plotCount - 1);
export const savedLayoutSchema = z.array(plotSchema.nullable().catch(null)).max(plotCount);
export type GroveLayout = readonly z.infer<typeof savedLayoutSchema>[number][];


export function layOutTrees(count: number, preferred: GroveLayout) {
  const used = new Set<number>();
  return Array.from({ length: Math.min(count, plotCount) }, (_, slot) => {
    const saved = preferred[slot];
    let plot = typeof saved === "number" && Number.isInteger(saved) &&
      saved >= 0 && saved < plotCount && !used.has(saved) ? saved : 0;
    while (used.has(plot)) plot += 1;
    used.add(plot);
    return plot;
  });
}

export function placeTree(preferred: GroveLayout, count: number, slot: number, plot: number) {
  const visible = layOutTrees(count, preferred);
  if (!Number.isInteger(slot) || slot < 0 || slot >= visible.length ||
      !Number.isInteger(plot) || plot < 0 || plot >= plotCount || plot === visible[slot]) {
    return preferred;
  }
  const occupiedBy = visible.indexOf(plot);
  if (occupiedBy !== -1) visible[occupiedBy] = visible[slot];
  visible[slot] = plot;
  // Persist where visible trees actually are without forgetting hidden slots.
  return [...visible, ...preferred.slice(visible.length)];
}
