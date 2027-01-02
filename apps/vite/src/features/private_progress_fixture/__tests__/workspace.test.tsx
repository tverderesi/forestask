import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { fixtureLabels } from "../fixture-labels";
import { type FixtureService, type ProgressService } from "../hooks/use-private-progress";
import { ProgressFixturePage } from "../pages/ProgressFixturePage";
import { PrivateProgressError } from "../service";

const labels = fixtureLabels.en;

function snapshot(title: string, completed = false) {
  return {
    assignments: [{
      id: "same", title, subject: "", due: null, completedAt: completed ? "2026-01-01T00:00:00Z" : null,
      version: completed ? 2 : 1,
    }],
    xp: completed ? 100 : 0,
    trees: completed ? 1 : 0,
  };
}

function local(service: FixtureService, generation = 1) {
  return <ProgressFixturePage labels={labels} session={{ service, generation }} />;
}

test("switching accounts aborts delayed work before the new snapshot is rendered", async () => {
  let signal: AbortSignal | undefined;
  let resolveRead: (data: ReturnType<typeof snapshot>) => void = () => { throw new Error("Read not started"); };
  const delayed: ProgressService = {
    read: (requestSignal) => {
      signal = requestSignal;
      return new Promise((resolve) => { resolveRead = resolve; });
    },
    setCompleted: vi.fn(),
  };
  const { rerender } = render(local(delayed));
  const next: ProgressService = { read: vi.fn().mockResolvedValue(snapshot("Fictional student B")), setCompleted: vi.fn() };
  rerender(local(next, 2));
  expect(signal?.aborted).toBe(true);
  expect(await screen.findByText("Fictional student B")).toBeVisible();
  await act(async () => resolveRead(snapshot("Fictional student A", true)));
  expect(screen.queryByText("Fictional student A")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("XP: 0");
});

test("a stale write hides old data and refreshes without retrying the write", async () => {
  const read = vi.fn().mockResolvedValueOnce(snapshot("Scratch assignment")).mockResolvedValue(snapshot("Scratch assignment", true));
  const setCompleted = vi.fn().mockRejectedValue(new PrivateProgressError("stale"));
  render(local({ read, setCompleted }));
  fireEvent.click(await screen.findByRole("button", { name: "Complete" }));
  expect(await screen.findByText(labels.stale)).toBeVisible();
  expect(screen.queryByText("Scratch assignment")).not.toBeInTheDocument();
  expect(setCompleted).toHaveBeenCalledWith({ id: "same", expectedVersion: 1, completed: true }, expect.any(AbortSignal));
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  expect(await screen.findByRole("button", { name: "Reopen" })).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("XP: 100");
  expect(setCompleted).toHaveBeenCalledTimes(1);
});

test("expiry clears prior data until a new session gets an authoritative snapshot", async () => {
  const live: ProgressService = {
    read: vi.fn().mockResolvedValue(snapshot("Private fixture")),
    setCompleted: vi.fn().mockRejectedValue(new PrivateProgressError("expired")),
  };
  const { rerender } = render(local(live));
  fireEvent.click(await screen.findByRole("button", { name: "Complete" }));
  expect(await screen.findByText(labels.expired)).toBeVisible();
  expect(screen.queryByText("Private fixture")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Refresh" })).not.toBeInTheDocument();
  rerender(local({ ...live, read: vi.fn().mockResolvedValue(snapshot("Private fixture", true)) }, 2));
  expect(await screen.findByRole("button", { name: "Reopen" })).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("XP: 100");
});

test("only the current earned tree can move, with the grove version, without changing XP", async () => {
  const read = vi.fn().mockResolvedValue(snapshot("Fictional student A", true));
  const readGrove = vi.fn().mockResolvedValueOnce({ version: 7, plots: [0] })
    .mockResolvedValue({ version: 8, plots: [4] });
  const moveGrove = vi.fn().mockResolvedValue({ version: 8, plots: [4] });
  const setCompleted = vi.fn();
  render(local({ read, readGrove, moveGrove, setCompleted }));
  const tree = await screen.findByRole("button", { name: "Plot 1, tree 1" });
  const empty = screen.getByRole("button", { name: "Plot 5, empty" });
  expect(empty).toBeDisabled();
  fireEvent.click(tree);
  expect(tree).toHaveAttribute("aria-pressed", "true");
  fireEvent.keyDown(tree, { key: "Escape" });
  expect(empty).toBeDisabled();
  expect(moveGrove).not.toHaveBeenCalled();
  fireEvent.click(tree);
  fireEvent.click(empty);
  expect(await screen.findByRole("button", { name: "Plot 5, tree 1" })).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("XP: 100 · Trees: 1");
  expect(moveGrove).toHaveBeenCalledExactlyOnceWith({ expectedVersion: 7, slot: 0, plot: 4 }, expect.any(AbortSignal));
  expect(setCompleted).not.toHaveBeenCalled();
});

test("an old session's grove write is cancelled even if the pending transport resolves late", async () => {
  const read = vi.fn().mockResolvedValue(snapshot("Fictional student A", true));
  const readGrove = vi.fn().mockResolvedValue({ version: 7, plots: [0] });
  let signal: AbortSignal | undefined;
  let resolveMove: (value: { version: number; plots: number[] }) => void = () => {
    throw new Error("Move not started");
  };
  const moveGrove: NonNullable<FixtureService["moveGrove"]> = (_, requestSignal) => {
    signal = requestSignal;
    return new Promise((resolve) => { resolveMove = resolve; });
  };
  const { rerender } = render(local({ read, setCompleted: vi.fn(), readGrove, moveGrove }));
  fireEvent.click(await screen.findByRole("button", { name: "Plot 1, tree 1" }));
  fireEvent.click(screen.getByRole("button", { name: "Plot 2, empty" }));
  rerender(local({ read: vi.fn().mockResolvedValue(snapshot("Fictional student B")), setCompleted: vi.fn(),
    readGrove: vi.fn().mockResolvedValue({ version: 0, plots: [] }), moveGrove: vi.fn() }, 2));
  expect(signal?.aborted).toBe(true);
  await act(async () => resolveMove({ version: 8, plots: [1] }));
  expect(await screen.findByText("Fictional student B")).toBeVisible();
  expect(read).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button", { name: "Plot 2, tree 1" })).not.toBeInTheDocument();
});

test("uncertain create refreshes without replay and reuses the same draft ID only on explicit retry", async () => {
  const empty = { assignments: [], xp: 0, trees: 0 };
  const read = vi.fn().mockResolvedValue(empty);
  const createAssignment = vi.fn().mockRejectedValue(new PrivateProgressError("unavailable"));
  const { rerender } = render(local({ read, setCompleted: vi.fn(), createAssignment, editAssignment: vi.fn(), deleteAssignment: vi.fn(), restoreAssignment: vi.fn() }));
  fireEvent.click(await screen.findByRole("button", { name: labels.addAssignment }));
  expect(screen.getByRole("button", { name: labels.saveAssignment })).toBeDisabled();
  fireEvent.change(screen.getByLabelText(labels.assignmentTitle), { target: { value: "Fictional draft" } });
  fireEvent.click(screen.getByRole("button", { name: labels.saveAssignment }));
  expect(await screen.findByText(labels.unavailable)).toBeVisible();
  const first = createAssignment.mock.calls[0][0];
  expect(createAssignment).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: labels.refresh }));
  expect(await screen.findByLabelText(labels.assignmentTitle)).toHaveValue("Fictional draft");
  expect(createAssignment).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: labels.saveAssignment }));
  await screen.findByText(labels.unavailable);
  expect(createAssignment.mock.calls[1][0]).toEqual(first);
  read.mockResolvedValue({ ...empty, assignments: [{ id: first.id, version: 1, title: first.title, subject: "", due: null, completedAt: null }] });
  fireEvent.click(screen.getByRole("button", { name: labels.refresh }));
  expect(await screen.findByText("Fictional draft")).toBeVisible();
  expect(screen.queryByLabelText(labels.assignmentTitle)).not.toBeInTheDocument();
  expect(createAssignment).toHaveBeenCalledTimes(2);
  rerender(local({ read: vi.fn().mockResolvedValue(empty), setCompleted: vi.fn() }, 2));
  expect(await screen.findByText(labels.empty)).toBeVisible();
  expect(screen.queryByText("Fictional draft")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: labels.addAssignment })).not.toBeInTheDocument();
});

test("delete requires confirmation and undo sends exactly the acknowledged tombstone version", async () => {
  const initial = snapshot("Completed assignment", true);
  const empty = { assignments: [], xp: 0, trees: 0 };
  const restored = { ...initial, assignments: [{ ...initial.assignments[0], version: 4 }] };
  const read = vi.fn().mockResolvedValueOnce(initial).mockResolvedValueOnce(empty).mockResolvedValue(restored);
  const deleteAssignment = vi.fn().mockResolvedValue({ id: "same", version: 3 });
  const restoreAssignment = vi.fn().mockResolvedValue({ id: "same", version: 4 });
  const { rerender } = render(local({ read, setCompleted: vi.fn(), createAssignment: vi.fn(), editAssignment: vi.fn(), deleteAssignment, restoreAssignment }));
  fireEvent.click(await screen.findByRole("button", { name: labels.deleteAssignment }));
  fireEvent.click(screen.getByRole("button", { name: labels.cancelAssignment }));
  expect(deleteAssignment).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: labels.deleteAssignment }));
  fireEvent.click(screen.getByRole("button", { name: labels.confirmDelete }));
  expect(await screen.findByText(labels.empty)).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("XP: 0 · Trees: 0");
  expect(deleteAssignment).toHaveBeenCalledExactlyOnceWith({ id: "same", expectedVersion: 2 }, expect.any(AbortSignal));
  fireEvent.click(screen.getByRole("button", { name: labels.undoDelete }));
  expect(await screen.findByText("Completed assignment")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("XP: 100 · Trees: 1");
  expect(restoreAssignment).toHaveBeenCalledExactlyOnceWith({ id: "same", expectedVersion: 3 }, expect.any(AbortSignal));
  expect(screen.queryByRole("button", { name: labels.undoDelete })).not.toBeInTheDocument();
  rerender(local({ read: vi.fn().mockResolvedValue(empty), setCompleted: vi.fn() }, 2));
  expect(await screen.findByText(labels.empty)).toBeVisible();
  expect(screen.queryByRole("button", { name: labels.undoDelete })).not.toBeInTheDocument();
});

test("editing a stale assignment retains the draft but requires reopening against the refreshed version", async () => {
  const initial = snapshot("Original task");
  const changed = { ...initial, assignments: [{ ...initial.assignments[0], version: 2, title: "Other device edit" }] };
  const read = vi.fn().mockResolvedValueOnce(initial).mockResolvedValue(changed);
  const editAssignment = vi.fn().mockRejectedValue(new PrivateProgressError("stale"));
  render(local({ read, setCompleted: vi.fn(), createAssignment: vi.fn(), editAssignment, deleteAssignment: vi.fn(), restoreAssignment: vi.fn() }));
  fireEvent.click(await screen.findByRole("button", { name: labels.editAssignment }));
  fireEvent.change(screen.getByLabelText(labels.assignmentTitle), { target: { value: "My unsaved change" } });
  fireEvent.click(screen.getByRole("button", { name: labels.saveAssignment }));
  await screen.findByText(labels.stale);
  fireEvent.click(screen.getByRole("button", { name: labels.refresh }));
  expect(await screen.findByLabelText(labels.assignmentTitle)).toHaveValue("My unsaved change");
  expect(screen.getByRole("alert")).toHaveTextContent(labels.editorStale);
  expect(screen.getByRole("button", { name: labels.saveAssignment })).toBeDisabled();
  expect(editAssignment).toHaveBeenCalledExactlyOnceWith({ id: "same", expectedVersion: 1, title: "My unsaved change", subject: "", due: null }, expect.any(AbortSignal));
  fireEvent.click(screen.getByRole("button", { name: labels.cancelAssignment }));
  fireEvent.click(screen.getByRole("button", { name: labels.editAssignment }));
  expect(screen.getByLabelText(labels.assignmentTitle)).toHaveValue("Other device edit");
});
