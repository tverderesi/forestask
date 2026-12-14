import { Button } from "@tverderesi/tessellate/button";
import { useState } from "react";
import { type FixtureLabels } from "../fixture-labels";
import { useFixtureProgress } from "../store";

export function GrovePlacement({ labels }: { labels: FixtureLabels }) {
  const { state, move } = useFixtureProgress();
  if (state.status !== "ready" || !state.grove) return null;
  return <PlotControls labels={labels} plots={state.grove.plots} move={move} />;
}

function PlotControls({
  labels, plots, move,
}: {
  labels: FixtureLabels;
  plots: readonly number[];
  move: (slot: number, plot: number) => void;
}) {
  const [selected, setSelected] = useState<number>();
  return (
    <section aria-labelledby="fixture-grove" onKeyDown={(event) => {
      if (event.key === "Escape" && selected !== undefined) setSelected(undefined);
    }}>
      <h2 id="fixture-grove">{labels.grove}</h2>
      <p id="fixture-grove-instructions">{plots.length === 0 ? labels.groveEmpty : labels.groveInstructions}</p>
      {plots.length > 0 && (
        <ul aria-label={labels.grove} aria-describedby="fixture-grove-instructions"
          className="grid max-w-md grid-cols-4 gap-1">
          {Array.from({ length: 16 }, (_, plot) => {
            const slot = plots.indexOf(plot);
            const occupied = slot !== -1;
            return <li key={plot}>
              <Button unstyled type="button" className={`btn btn-sm w-full min-h-11 ${selected === slot ? "btn-primary" : ""}`}
                aria-label={labels.grovePlot(plot + 1, occupied ? slot + 1 : undefined)}
                aria-pressed={occupied ? selected === slot : undefined}
                disabled={selected === undefined && !occupied}
                onClick={() => {
                  if (selected === undefined) {
                    if (occupied) setSelected(slot);
                  } else if (slot === selected) {
                    setSelected(undefined);
                  } else {
                    move(selected, plot);
                  }
                }}>
                {occupied ? "🌲" : plot + 1}
              </Button>
            </li>;
          })}
        </ul>
      )}
    </section>
  );
}
