export const plotCount = 16;
export const groveStorageKey = "forestask.demo-grove.v1";

export function layOutTrees(count: number, preferred: readonly (number | null)[]) {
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

export function moveTree(preferred: readonly (number | null)[], count: number, slot: number, plot: number) {
  const visible = layOutTrees(count, preferred);
  if (!Number.isInteger(slot) || slot < 0 || slot >= visible.length ||
      !Number.isInteger(plot) || plot < 0 || plot >= plotCount || visible.includes(plot)) {
    return preferred;
  }
  visible[slot] = plot;
  // Persist where visible trees actually are without forgetting hidden slots.
  return [...visible, ...preferred.slice(visible.length)];
}

export type GroveStore = { key: string; storage?: Pick<Storage, "getItem" | "setItem"> };

export function readGrove(store?: GroveStore): readonly (number | null)[] {
  try {
    const value: unknown = JSON.parse((store?.storage ?? localStorage).getItem(store?.key ?? groveStorageKey) ?? "[]");
    if (Array.isArray(value) && value.length <= plotCount) {
      return value.map((plot: unknown) => typeof plot === "number" && Number.isInteger(plot) &&
        plot >= 0 && plot < plotCount ? plot : null);
    }
  } catch {
    // Editing still works in memory.
  }
  return [];
}

export function saveGrove(preferred: readonly (number | null)[], store?: GroveStore) {
  try {
    (store?.storage ?? localStorage).setItem(store?.key ?? groveStorageKey, JSON.stringify(preferred));
    return true;
  } catch {
    return false;
  }
}
