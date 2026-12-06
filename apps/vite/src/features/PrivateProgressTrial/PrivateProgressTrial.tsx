import { useEffect, useRef, useState } from "react";
import { ProgressRequestError, type Assignment, type Progress, type ProgressClient } from "./client";

type Phase = "loading" | "ready" | "saving" | "expired" | "stale" | "save-error" | "read-error";
type View = { client: ProgressClient; phase: Phase; snapshot: Progress | null };
type Session = { client: ProgressClient; controller: AbortController; busy: boolean };

function offlineSnapshot() { return !navigator.onLine; }

function failedPhase(error: unknown, action: "read" | "save"): Phase {
  if (error instanceof ProgressRequestError) {
    if (error.reason === "expired") return "expired";
    if (error.reason === "stale") return "stale";
  }
  return action === "save" ? "save-error" : "read-error";
}

// Test-only view. Do not mount in the public demo or connect to real accounts.
export function PrivateProgressTrial({ client }: { client: ProgressClient | null }) {
  const [view, setView] = useState<View | null>(null);
  const [offline, setOffline] = useState(offlineSnapshot);
  const [needsReconnectRefresh, setNeedsReconnectRefresh] = useState(offlineSnapshot);
  const active = useRef<Session | null>(null);
  // Never render the previous session's data, including before effect cleanup.
  const current = view?.client === client ? view : null;

  useEffect(() => {
    const connectivityChanged = () => {
      const disconnected = offlineSnapshot();
      setOffline(disconnected);
      if (disconnected) setNeedsReconnectRefresh(true);
    };
    window.addEventListener("online", connectivityChanged);
    window.addEventListener("offline", connectivityChanged);
    return () => {
      window.removeEventListener("online", connectivityChanged);
      window.removeEventListener("offline", connectivityChanged);
    };
  }, []);

  useEffect(() => {
    if (!client) {
      active.current = null;
      setView(null);
      return;
    }
    const session: Session = { client, controller: new AbortController(), busy: false };
    active.current = session;
    if (!offlineSnapshot()) void refresh(session, null);
    return () => {
      session.controller.abort();
      setView((previous) => previous?.client === session.client ? null : previous);
    };
  }, [client]);

  function show(session: Session, phase: Phase, snapshot: Progress | null) {
    if (!session.controller.signal.aborted) setView({ client: session.client, phase, snapshot });
  }

  async function refresh(session: Session, snapshot: Progress | null) {
    if (session.busy || session.controller.signal.aborted || offlineSnapshot()) return;
    session.busy = true;
    show(session, "loading", snapshot);
    try {
      const data = await session.client.read(session.controller.signal);
      if (!session.controller.signal.aborted && !offlineSnapshot()) setNeedsReconnectRefresh(false);
      show(session, "ready", data);
    } catch (error) {
      const phase = failedPhase(error, "read");
      show(session, phase, phase === "expired" ? null : snapshot);
    } finally {
      session.busy = false;
    }
  }

  async function save(assignment: Assignment) {
    const session = active.current;
    if (!session || session.client !== client || current?.phase !== "ready" ||
        session.busy || session.controller.signal.aborted || offlineSnapshot() || needsReconnectRefresh) return;
    session.busy = true;
    show(session, "saving", current.snapshot);
    try {
      await session.client.setCompleted(assignment, assignment.completedAt === null, session.controller.signal);
    } catch (error) {
      const phase = failedPhase(error, "save");
      show(session, phase, phase === "expired" ? null : current.snapshot);
      return;
    } finally {
      session.busy = false;
    }
    if (offlineSnapshot()) show(session, "read-error", current.snapshot);
    else await refresh(session, current.snapshot);
  }

  if (!client) return <p role="status">Sign in to see your progress.</p>;

  const phase = current?.phase;
  const messages: Partial<Record<Phase, string>> = {
    loading: "Loading progress…",
    saving: "Saving…",
    expired: "Your session ended. Sign in again to see your progress.",
    stale: "This assignment changed. Refresh before trying again.",
    "save-error": "We couldn’t confirm the save. Refresh before trying again.",
    "read-error": "We couldn’t load your latest progress.",
  };
  const notice = phase === "expired" ? messages.expired : offline
    ? "You’re offline. Reconnect and refresh before making changes."
    : needsReconnectRefresh && phase !== "loading" && phase !== "saving"
      ? "Refresh to confirm your progress after reconnecting." : phase && messages[phase];
  const canRefresh = !offline && phase !== "expired" && phase !== "saving" && phase !== "loading";
  const snapshot = current?.snapshot;

  return (
    <section aria-label="Private student progress">
      {notice && <p role="status">{notice}</p>}
      {snapshot && (
        <>
          <p>{snapshot.xp} XP · {snapshot.trees} {snapshot.trees === 1 ? "tree" : "trees"}</p>
          {snapshot.assignments.length === 0 && <p>No assignments yet.</p>}
          <ul>
            {snapshot.assignments.map((assignment) => (
              <li key={assignment.id}>
                <span>{assignment.title}</span>{" "}
                <button type="button" disabled={phase !== "ready" || offline || needsReconnectRefresh}
                  onClick={() => void save(assignment)}>
                  {assignment.completedAt === null ? "Complete" : "Reopen"} {assignment.title}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {canRefresh && <button type="button" onClick={() => {
        const session = active.current;
        if (session?.client === client) void refresh(session, snapshot ?? null);
      }}>Refresh progress</button>}
    </section>
  );
}
