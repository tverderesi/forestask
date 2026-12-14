import { Button } from "@tverderesi/tessellate/button";
import { type FixtureLabels } from "../fixture-labels";
import { useFixtureProgress } from "../store";

export function Assignments({ labels }: { labels: FixtureLabels }) {
  const { change, refresh, state } = useFixtureProgress();
  if (state.status !== "ready") {
    const status = state.status;
    return (
      <section aria-live="polite">
        <p>{labels[status]}</p>
        {status === "stale" || status === "unavailable"
          ? <Button unstyled type="button" onClick={() => void refresh()}>{labels.refresh}</Button>
          : null}
      </section>
    );
  }
  const { assignments, xp, trees } = state.snapshot;
  return (
    <section aria-labelledby="fixture-assignments">
      <h2 id="fixture-assignments">{labels.assignments}</h2>
      <p role="status">{labels.xp}: {xp} · {labels.trees}: {trees}</p>
      {assignments.length ? <ul>{assignments.map((assignment) =>
        <li key={assignment.id}>
          <p>{assignment.title}</p>
          <Button unstyled type="button" onClick={() => void change(assignment)}>
            {assignment.completedAt ? labels.reopen : labels.complete}
          </Button>
        </li>,
      )}</ul> : <p>{labels.empty}</p>}
    </section>
  );
}
