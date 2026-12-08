import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { layOutTrees, moveTree, plotCount, readGrove, saveGrove } from "./groveLayout";

const spriteOrder = [1, 2, 3, 4, 0] as const;

export function ForestGrove({ count }: { count: number }) {
  const [preferred, setPreferred] = useState(readGrove);
  const [selected, setSelected] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [lastMove, setLastMove] = useState<{ layout: typeof preferred; slot: number } | null>(null);
  const cells = useRef(new Map<number, HTMLButtonElement>());
  const instructions = useRef<HTMLParagraphElement>(null);
  const restoreFocus = useRef<number | null>(null);
  const plots = layOutTrees(count, preferred);
  const picked = selected !== null && selected < plots.length ? selected : null;

  useEffect(() => {
    if (selected !== null && selected >= count) {
      setSelected(null);
      setNotice("");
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
    setNotice("Move cancelled.");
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
    setNotice("Last tree move undone." + (saved ? "" : " This won’t survive a reload."));
  }

  function choosePlot(plot: number) {
    const tree = plots.indexOf(plot);
    if (tree !== -1) {
      setSelected(tree === picked ? null : tree);
      setNotice(tree === picked ? "Move cancelled." : `Tree ${tree + 1} selected. Choose an empty plot.`);
      return;
    }
    if (picked === null) return;
    const next = moveTree(preferred, count, picked, plot);
    setLastMove({ layout: preferred, slot: picked });
    setPreferred(next);
    setSelected(null);
    setNotice(`Moved tree ${picked + 1} to plot ${plot + 1}.` +
      (saveGrove(next) ? "" : " Browser storage is unavailable; this move won’t survive a reload."));
  }

  return (
    <div>
      <p ref={instructions} tabIndex={-1} className="mb-2 text-sm">
        {count === 0 ? "Your first tree is waiting to grow." : "Pick a tree, then an empty plot to move it."}
      </p>
      {count > 0 && <div className="grid grid-cols-4 gap-1 rounded-2xl bg-gradient-to-t from-success/20 to-base-200 p-2"
        role="group" aria-label="Arrange your grove" onKeyDown={(event) => {
          if (event.key === "Escape" && picked !== null) {
            event.preventDefault();
            cancelMove();
          }
        }}>
        {Array.from({ length: plotCount }, (_, plot) => {
          const tree = plots.indexOf(plot);
          const name = tree === -1 ? `Empty plot ${plot + 1}` : `Tree ${tree + 1}, plot ${plot + 1}`;
          return <button key={plot} type="button" aria-label={name}
            ref={(element) => {
              if (element) cells.current.set(plot, element);
              else cells.current.delete(plot);
            }}
            aria-pressed={tree === -1 ? undefined : picked === tree}
            disabled={tree === -1 && picked === null}
            onClick={() => choosePlot(plot)}
            className={`flex min-h-11 min-w-0 items-end justify-center rounded-lg border border-base-content/20 p-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${tree !== -1 && picked === tree ? "bg-primary/20" : "bg-base-100/50"}`}>
            {tree !== -1 && <img src={`${import.meta.env.BASE_URL}media/trees/${spriteOrder[tree % spriteOrder.length]}.png`}
              alt="" className="forest-sprite h-9 max-w-full object-contain sm:h-14" />}
          </button>;
        })}
      </div>}
      {lastMove && <button type="button" className="btn btn-ghost min-h-11" onClick={undoMove}>
        Undo tree move
      </button>}
      <p role="status" className="min-h-5 text-sm">{notice}</p>
    </div>
  );
}
