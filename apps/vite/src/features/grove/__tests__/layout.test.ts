import { beforeEach, describe, expect, it } from "vitest";
import { layOutTrees, placeTree } from "../entities/layout";
import { groveStorageKey, readGrove, saveGrove } from "../service";

beforeEach(() => localStorage.clear());

describe("grove layout", () => {
  it("swaps occupied plots without remembering the hidden trees differently", () => {
    const layout = [0, 1, 4];
    const next = placeTree(layout, 2, 0, 1);
    expect(layout).toEqual([0, 1, 4]);
    expect(next).toEqual([1, 0, 4]);
    expect(layOutTrees(3, next)).toEqual([1, 0, 4]);
  });

  it("leaves state alone for invalid, same or unearned plots", () => {
    const layout = [0, 1, 4];
    expect(placeTree(layout, 2, 2, 1)).toBe(layout);
    expect(placeTree(layout, 2, 0, 0)).toBe(layout);
    expect(placeTree(layout, 2, 0, 16)).toBe(layout);
  });

  it("reads older layout data and repairs only invalid cells", () => {
    localStorage.setItem(groveStorageKey, '[2,"x",2,19,7]');
    expect(readGrove()).toEqual([2, null, 2, null, 7]);
    expect(layOutTrees(5, readGrove())).toEqual([2, 0, 1, 3, 7]);
    const swapped = placeTree(readGrove(), 5, 3, 2);
    expect(saveGrove(swapped)).toBe(true);
    expect(readGrove()).toEqual([3, 0, 1, 2, 7]);
    localStorage.setItem(groveStorageKey, 'invalid json');
    expect(readGrove()).toEqual([]);
  });
});
