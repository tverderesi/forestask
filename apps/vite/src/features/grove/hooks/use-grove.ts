import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { layOutTrees, placeTree, plotCount } from "../entities/layout";
import { readGrove, saveGrove } from "../service";

export type GroveNotice =
  | { kind: "cancelled" }
  | { kind: "selected"; tree: number }
  | { kind: "moved"; tree: number; plot: number; saved: boolean }
  | { kind: "swapped"; tree: number; other: number; saved: boolean }
  | { kind: "undone"; saved: boolean };

export function useGrove(count: number) {
  const [preferred, setPreferred] = useState(readGrove);
  const [selected, setSelected] = useState<number | null>(null);
  const [notice, setNotice] = useState<GroveNotice | null>(null);
  const [lastMove, setLastMove] = useState<{ layout: typeof preferred; slot: number } | null>(null);
  const cells = useRef(new Map<number, HTMLButtonElement>());
  const instructions = useRef<HTMLParagraphElement>(null);
  const restoreFocus = useRef<number | null>(null);
  const plots = layOutTrees(count, preferred);
  const picked = selected !== null && selected < plots.length ? selected : null;

  useEffect(() => {
    if (selected !== null && selected >= count) {
      setSelected(null);
      setNotice(null);
    }
  }, [count, selected]);

  useLayoutEffect(() => {
    if (restoreFocus.current === null) return;
    (cells.current.get(restoreFocus.current) ?? instructions.current)?.focus();
    restoreFocus.current = null;
  }, [preferred]);

  function cancelMove() {
    if (picked === null) return;
    setSelected(null);
    setNotice({ kind: "cancelled" });
    cells.current.get(plots[picked])?.focus();
  }

  function undoMove() {
    if (!lastMove) return;
    const restored = layOutTrees(count, lastMove.layout);
    // Preserve focus even if the moved tree is no longer earned.
    restoreFocus.current = restored[lastMove.slot] ?? restored[0] ?? -1;
    setPreferred(lastMove.layout);
    setLastMove(null);
    setSelected(null);
    const saved = saveGrove(lastMove.layout);
    setNotice({ kind: "undone", saved });
  }

  function choosePlot(plot: number) {
    const tree = plots.indexOf(plot);
    if (picked === null) {
      if (tree === -1) return;
      setSelected(tree);
      setNotice({ kind: "selected", tree: tree + 1 });
      return;
    }
    if (tree === picked) {
      cancelMove();
      return;
    }
    const next = placeTree(preferred, count, picked, plot);
    if (next === preferred) return;
    setLastMove({ layout: preferred, slot: picked });
    setPreferred(next);
    setSelected(null);
    const saved = saveGrove(next);
    setNotice(tree === -1 ? { kind: "moved", tree: picked + 1, plot: plot + 1, saved }
      : { kind: "swapped", tree: picked + 1, other: tree + 1, saved });
  }

  return { plotCount, cells, instructions, plots, picked, notice, lastMove, cancelMove, undoMove, choosePlot };
}
