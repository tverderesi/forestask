import { useCallback, useEffect, useRef, useState } from "react";
import { PrivateProgressError, type createFixtureProgressService } from "../service";

export type ProgressService = Pick<ReturnType<typeof createFixtureProgressService>, "read" | "setCompleted">;
type GroveService = Pick<ReturnType<typeof createFixtureProgressService>, "readGrove" | "moveGrove">;
export type FixtureService = ProgressService & (GroveService | { readGrove?: never; moveGrove?: never });
type Grove = Awaited<ReturnType<GroveService["readGrove"]>>;
type Snapshot = Awaited<ReturnType<ProgressService["read"]>>;
type Assignment = Snapshot["assignments"][number];
type ProgressState =
  | { status: "loading" | "saving" | "expired" | "stale" | "unavailable" }
  | { status: "ready"; snapshot: Snapshot; grove?: Grove };

export function usePrivateProgress(service: FixtureService) {
  const active = useRef<AbortController>(undefined);
  const [state, setState] = useState<ProgressState>({ status: "loading" });

  const run = useCallback(async (
    status: "loading" | "saving", work: (signal: AbortSignal) => Promise<Snapshot>,
  ) => {
    active.current?.abort();
    const request = new AbortController();
    active.current = request;
    setState({ status });
    try {
      const snapshot = await work(request.signal);
      request.signal.throwIfAborted();
      const grove = await service.readGrove?.(request.signal);
      if (!request.signal.aborted) setState({ status: "ready", snapshot, grove });
    } catch (error) {
      if (!request.signal.aborted) {
        setState({ status: error instanceof PrivateProgressError ? error.reason : "unavailable" });
      }
    } finally {
      if (active.current === request) active.current = undefined;
    }
  }, [service]);

  const refresh = useCallback(() => run("loading", service.read), [run, service]);
  useEffect(() => {
    void refresh();
    return () => active.current?.abort();
  }, [refresh]);

  function change(assignment: Assignment) {
    if (state.status !== "ready" || active.current ||
        !state.snapshot.assignments.includes(assignment)) return;
    return run("saving", async (signal) => {
      await service.setCompleted({
        id: assignment.id, expectedVersion: assignment.version, completed: assignment.completedAt === null,
      }, signal);
      signal.throwIfAborted();
      return service.read(signal);
    });
  }

  function move(slot: number, plot: number) {
    const submit = service.moveGrove;
    if (state.status !== "ready" || active.current || !submit || !state.grove ||
        state.grove.plots[slot] === undefined || state.grove.plots[slot] === plot) return;
    const { version } = state.grove;
    return run("saving", async (signal) => {
      await submit({ slot, plot, expectedVersion: version }, signal);
      signal.throwIfAborted();
      return service.read(signal);
    });
  }

  return { state, refresh, change, move };
}
