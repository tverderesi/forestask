import { Button } from "@tverderesi/tessellate/button";
import { useTranslation } from "react-i18next";
import { useGrove, type GroveNotice } from "../hooks/use-grove";

const spriteOrder = [1, 2, 3, 4, 0] as const;
export function ForestGrove({ count }: { count: number }) {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.resolvedLanguage ?? "en").format;
  const { plotCount, cells, instructions, plots, picked, notice, lastMove, cancelMove, undoMove, choosePlot } = useGrove(count);

  function message(event: GroveNotice): string {
    switch (event.kind) {
      case "cancelled": return t("groveCancelled");
      case "selected": return t("groveSelected", { tree: number(event.tree) });
      case "moved": return t(event.saved ? "groveMoved" : "groveMovedUnsaved", {
        tree: number(event.tree), plot: number(event.plot),
      });
      case "swapped": return t(event.saved ? "groveSwapped" : "groveSwappedUnsaved", {
        tree: number(event.tree), other: number(event.other),
      });
      case "undone": return t(event.saved ? "groveUndone" : "groveUndoneUnsaved");
    }
  }

  return (
    <div>
      <p ref={instructions} tabIndex={-1} className="mb-2 text-sm">
        {t(count === 0 ? "groveEmpty" : "groveInstructions")}
      </p>
      {count > 0 && <div className="grid grid-cols-4 gap-1 rounded-2xl bg-gradient-to-t from-success/20 to-base-200 p-2"
        role="group" aria-label={t("groveArrange")} onKeyDown={(event) => {
          if (event.key === "Escape" && picked !== null) {
            event.preventDefault();
            cancelMove();
          }
        }}>
        {Array.from({ length: plotCount }, (_, plot) => {
          const tree = plots.indexOf(plot);
          const name = tree === -1 ? t("groveEmptyPlot", { plot: number(plot + 1) })
            : t("groveTreePlot", { tree: number(tree + 1), plot: number(plot + 1) });
          return <Button unstyled key={plot} type="button" aria-label={name}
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
          </Button>;
        })}
      </div>}
      {lastMove && <Button unstyled type="button" className="btn btn-ghost min-h-11" onClick={undoMove}>
        {t("groveUndo")}
      </Button>}
      <p role="status" className="min-h-5 text-sm">{notice && message(notice)}</p>
    </div>
  );
}
