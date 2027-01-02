import { useCallback, useEffect, useRef, useState } from "react";
import { PrivateProgressError, type createFixtureProgressService, type createCookieProgressService } from "../service";
import type { AssignmentDetails } from "../entities";

export type ProgressService = Pick<ReturnType<typeof createFixtureProgressService>, "read" | "setCompleted">;
type GroveService = Pick<ReturnType<typeof createFixtureProgressService>, "readGrove" | "moveGrove">;
type EditingService = Pick<ReturnType<typeof createCookieProgressService>, "createAssignment" | "editAssignment" | "deleteAssignment" | "restoreAssignment">;
export type FixtureService = ProgressService & (GroveService | { readGrove?: never; moveGrove?: never }) &
  (EditingService | { createAssignment?: never; editAssignment?: never; deleteAssignment?: never; restoreAssignment?: never });
type Grove = Awaited<ReturnType<GroveService["readGrove"]>>;
type Snapshot = Awaited<ReturnType<ProgressService["read"]>>;
type Assignment = Snapshot["assignments"][number];
type ProgressState =
  | { status: "loading" | "saving" | "expired" | "stale" | "unavailable" }
  | { status: "ready"; snapshot: Snapshot; grove?: Grove };

export function usePrivateProgress(service: FixtureService) {
  const active = useRef<AbortController>(undefined);
  const [undo, setUndo] = useState<{ id: string; version: number }>();
  const canEdit = !!service.createAssignment;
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
      if (!request.signal.aborted) {
        setUndo(previous => previous && snapshot.assignments.some(row => row.id === previous.id) ? undefined : previous);
        setState({ status: "ready", snapshot, grove });
        return true;
      }
      return false;
    } catch (error) {
      if (!request.signal.aborted) {
        setState({ status: error instanceof PrivateProgressError ? error.reason : "unavailable" });
      }
      return false;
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

  function create(id: string, details: AssignmentDetails) {
    const submit = service.createAssignment;
    if (state.status !== "ready" || active.current || !submit || state.snapshot.assignments.some(row => row.id === id)) return;
    return run("saving", async (signal) => {
      await submit({ id, ...details }, signal);
      signal.throwIfAborted();
      return service.read(signal);
    });
  }

  function edit(assignment: Assignment, details: AssignmentDetails) {
    const submit = service.editAssignment;
    if (state.status !== "ready" || active.current || !submit || !state.snapshot.assignments.includes(assignment)) return;
    return run("saving", async (signal) => {
      await submit({ id: assignment.id, expectedVersion: assignment.version, ...details }, signal);
      signal.throwIfAborted();
      return service.read(signal);
    });
  }

  function remove(assignment: Assignment) {
    const submit = service.deleteAssignment;
    if (state.status !== "ready" || active.current || !submit || !state.snapshot.assignments.includes(assignment)) return;
    setUndo(undefined);
    return run("saving", async (signal) => {
      const receipt = await submit({ id: assignment.id, expectedVersion: assignment.version }, signal);
      signal.throwIfAborted();
      setUndo(receipt);
      return service.read(signal);
    });
  }

  function undoDelete() {
    const submit = service.restoreAssignment;
    if (state.status !== "ready" || active.current || !submit || !undo || state.snapshot.assignments.some(row => row.id === undo.id)) return;
    const { id, version } = undo;
    // Single attempt against the exact tombstone receipt; a missing reply or
    // stale version requires refresh, never replay or a guessed newer version.
    setUndo(undefined);
    return run("saving", async (signal) => {
      await submit({ id, expectedVersion: version }, signal);
      signal.throwIfAborted();
      return service.read(signal);
    });
  }

  return { state, refresh, change, move, canEdit, create, edit, remove, undo, undoDelete };
}
