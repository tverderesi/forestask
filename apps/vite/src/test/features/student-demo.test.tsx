import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { StudentDemoPage as StudentDemo } from "@/features/student_demo";
import { assignmentReducer } from "@/features/student_demo/entities/assignment-state";
import { deadlinesFor, groveProgressFor, localDay, treeCountFor } from "@/features/student_demo/entities/assignment-view";
import { storageKey } from "@/features/student_demo/service";
import { localeStorageKey } from "@/config/translation/locale";
import { LocalizationProvider } from "@/config/translation/localization-provider";
import { Hero } from "@/features/LandingPage/Hero";

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(localeStorageKey, "en");
});

describe("legacy forest migration", () => {
  it("keeps the layered tree on the landing page and lets visitors pause it", async () => {
    const user = userEvent.setup();
    localStorage.setItem(localeStorageKey, "en");
    const { container } = render(<LocalizationProvider><Hero /></LocalizationProvider>);
    const tree = container.querySelector("svg");
    expect(tree?.querySelectorAll("path")).toHaveLength(5);
    expect(tree).toHaveAttribute("data-motion", "play");
    expect(screen.getByRole("link", { name: "Try the student demo" })).toHaveAttribute("href", "/demo");

    await act(() => user.click(screen.getByRole("button", { name: "Pause tree animation" })));
    expect(tree).toHaveAttribute("data-motion", "still");
    await act(() => user.click(screen.getByRole("button", { name: "Play tree animation" })));
    expect(tree).toHaveAttribute("data-motion", "play");
  });

  it("grows a tree on completion, restores progress on reload, and supports undo", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const assignment = screen.getByRole("checkbox", { name: "Read the next chapter" });
    expect(screen.getByText("0 XP · 0 trees")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "100 XP to the next tree" })).toHaveAttribute("value", "0");

    await act(() => user.click(assignment));
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
    const forest = screen.getByRole("region", { name: "Your forest" });
    expect(forest.querySelector("img")).toHaveAttribute("src", "/media/trees/1.png");
    expect(screen.getByText("You planted a tree!")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "150 XP to the next tree" })).toHaveAttribute("max", "150");
    await user.click(screen.getByRole("button", { name: "See your forest" }));
    expect(within(forest).getByRole("heading", { name: "Your forest" })).toHaveFocus();
    unmount();

    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
    expect(screen.queryByText("You planted a tree!")).not.toBeInTheDocument();
    const restored = screen.getByRole("checkbox", { name: "Read the next chapter" });
    expect(restored).toBeChecked();
    await act(() => user.click(restored));
    expect(screen.getByText("0 XP · 0 trees")).toBeInTheDocument();
  });

  it("only announces actual threshold crossings and never persists the announcement", async () => {
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const chapter = screen.getByRole("checkbox", { name: "Read the next chapter" });
    const practice = screen.getByRole("checkbox", { name: "Try five practice problems" });
    await user.click(practice);
    expect(screen.getByText("You planted a tree!")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "100 XP to the next tree" })).toHaveAttribute("value", "50");
    await user.click(chapter);
    expect(screen.getByText("250 XP · 2 trees")).toBeInTheDocument();
    await user.click(practice);
    expect(screen.queryByText("You planted a tree!")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "See your forest" })).not.toBeInTheDocument();
  });

  it("handles exact and final grove XP thresholds", () => {
    expect(groveProgressFor(0)).toEqual({ current: 0, target: 100, remaining: 100 });
    expect(groveProgressFor(249)).toEqual({ current: 149, target: 150, remaining: 1 });
    expect(groveProgressFor(950)).toEqual({ current: 0, target: 50, remaining: 50 });
    expect(groveProgressFor(4500)).toBeNull();
  });

  it("reveals the next open assignment through filters and pagination without editing data", async () => {
    const user = userEvent.setup();
    const tasks = Array.from({ length: 7 }, (_, index) => ({
      id: String(index), title: "Practice " + index, subject: index < 6 ? "Math" : "English",
      due: index < 6 ? "" : "2020-01-01", xp: 100, completed: false,
    }));
    localStorage.setItem(storageKey, JSON.stringify(tasks));
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const overview = within(screen.getByRole("region", { name: "Next assignment" }));
    expect(overview.getByText("Practice 6")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Completed" }));
    expect(screen.queryByRole("checkbox", { name: "Practice 6" })).not.toBeInTheDocument();
    const before = localStorage.getItem(storageKey);
    await user.click(overview.getByRole("button", { name: "Show assignment" }));
    const target = screen.getByRole("checkbox", { name: "Practice 6" });
    expect(target).toHaveFocus();
    expect(target).not.toBeChecked();
    expect(localStorage.getItem(storageKey)).toBe(before);
    expect(screen.getByText("0 XP · 0 trees")).toBeInTheDocument();
    const nav = within(screen.getByRole("navigation", { name: "Student demo sections" }));
    expect(nav.getByRole("link", { name: "Assignments" })).toHaveAttribute("href", "#tasks-title");
    expect(nav.getByRole("link", { name: "Your forest" })).toHaveAttribute("href", "#grove-title");
  });

  it("links directly to the focusable add-assignment heading", () => {
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const nav = within(screen.getByRole("navigation", { name: "Student demo sections" }));
    const link = nav.getByRole("link", { name: "Add an assignment" });
    const form = within(screen.getByRole("form", { name: "Add an assignment" }));
    const heading = form.getByRole("heading", { name: "Add an assignment" });
    expect(link).toHaveAttribute("href", `#${heading.id}`);
    expect(heading.id).not.toBe("");
    expect(heading).toHaveAttribute("tabindex", "-1");
  });

  it("associates each assignment form with its own fields and error", async () => {
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const tasks = within(screen.getByRole("region", { name: "Assignments" }));
    const addForm = within(tasks.getByRole("form", { name: "Add an assignment" }));
    const addTitle = addForm.getByLabelText("Assignment name");
    await act(() => user.click(tasks.getByRole("button", { name: "Edit Read the next chapter" })));
    const editForm = within(tasks.getByRole("form", { name: "Edit assignment" }));
    const editTitle = editForm.getByLabelText("Assignment name");
    expect(editTitle).toHaveFocus();
    expect(editTitle.id).toBeTruthy();
    expect(addTitle.id).not.toBe(editTitle.id);
    await act(() => user.click(addForm.getByText("Assignment name")));
    expect(addTitle).toHaveFocus();
    await act(() => user.click(editForm.getByText("Assignment name")));
    expect(editTitle).toHaveFocus();
    fireEvent.change(editTitle, { target: { value: "   " } });
    await act(() => user.click(editForm.getByRole("button", { name: "Save changes" })));
    expect(editTitle).toHaveFocus();
    expect(editTitle).toBeInvalid();
    expect(editTitle).toHaveAccessibleDescription("Enter an assignment name.");
    expect(addTitle).not.toHaveAttribute("aria-describedby");
    fireEvent.change(editTitle, { target: { value: "Valid title" } });
    expect(editTitle).not.toHaveAttribute("aria-describedby");
    expect(editForm.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("adds a tagged assignment and filters cards by completion", async () => {
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const tasks = within(screen.getByRole("region", { name: "Assignments" }));
    await user.type(tasks.getByLabelText("Assignment name"), "Write an outline");
    await user.type(tasks.getByLabelText("Subject (optional)"), "English");
    await user.type(tasks.getByLabelText("Deadline (optional)"), "2027-01-03");
    await act(() => user.click(tasks.getByRole("button", { name: "Add assignment" })));
    const newTask = tasks.getByRole("checkbox", { name: "Write an outline" });
    expect(tasks.getByText(/English.*Due/)).toBeInTheDocument();
    expect(tasks.getByText("Jan 3, 2027")).toHaveAttribute("datetime", "2027-01-03");

    await act(() => user.click(newTask));
    await act(() => user.click(tasks.getByRole("button", { name: "Completed" })));
    expect(tasks.getByRole("checkbox", { name: "Write an outline" })).toBeChecked();
    expect(tasks.getAllByRole("checkbox")).toHaveLength(1);
    await act(() => user.click(tasks.getByRole("button", { name: "Open" })));
    expect(tasks.queryByRole("checkbox", { name: "Write an outline" })).not.toBeInTheDocument();
    expect(tasks.getAllByRole("checkbox")).toHaveLength(2);
  });

  it("opens the new assignment's sorted page and clears only hiding filters", async () => {
    const fixtures = Array.from({ length: 6 }, (_, index) => ({
      id: String(index), title: `Math practice ${index}`, subject: "Math",
      due: "", completed: false, xp: 100,
    }));
    localStorage.setItem(storageKey, JSON.stringify(fixtures));
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const tasks = within(screen.getByRole("region", { name: "Assignments" }));
    await user.click(tasks.getByText("Sort and filter"));
    await user.selectOptions(tasks.getByLabelText("Sort assignments"), "title");
    await user.selectOptions(tasks.getByLabelText("Subject filter"), "Math");

    const form = within(tasks.getByRole("form", { name: "Add an assignment" }));
    async function add(title: string, subject: string) {
      fireEvent.change(form.getByLabelText("Assignment name"), { target: { value: title } });
      fireEvent.change(form.getByLabelText("Subject (optional)"), { target: { value: subject } });
      await user.click(form.getByRole("button", { name: "Add assignment" }));
    }
    await add("Zoo math", "Math");
    expect(form.getByLabelText("Assignment name")).toHaveValue("");
    expect(form.getByLabelText("Subject (optional)")).toHaveValue("");
    expect(tasks.getByRole("checkbox", { name: "Zoo math" })).not.toBeChecked();
    expect(tasks.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(tasks.getByLabelText("Subject filter")).toHaveValue("Math");
    expect(tasks.getByLabelText("Sort assignments")).toHaveValue("title");

    await add("Art portfolio", "Art");
    expect(tasks.getByRole("checkbox", { name: "Art portfolio" })).not.toBeChecked();
    expect(tasks.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(tasks.getByLabelText("Subject filter")).toHaveValue("");
    expect(tasks.getByLabelText("Sort assignments")).toHaveValue("title");
    expect(screen.getByText("0 XP · 0 trees")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(storageKey) ?? "[]")).toEqual([
      ...fixtures,
      expect.objectContaining({ title: "Zoo math", completed: false }),
      expect.objectContaining({ title: "Art portfolio", completed: false }),
    ]);
  });

  it("keeps keyboard focus in assignments as status changes hide cards", async () => {
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const tasks = within(screen.getByRole("region", { name: "Assignments" }));
    await user.click(tasks.getByRole("button", { name: "Open" }));
    tasks.getByRole("checkbox", { name: "Read the next chapter" }).focus();

    await user.keyboard("[Space]");
    expect(tasks.getByRole("checkbox", { name: "Try five practice problems" })).toHaveFocus();
    await user.keyboard("[Space]");
    expect(tasks.getByRole("heading", { name: "Assignments" })).toHaveFocus();
    expect(screen.getByText("250 XP · 2 trees")).toBeInTheDocument();

    await user.click(tasks.getByRole("button", { name: "Completed" }));
    tasks.getByRole("checkbox", { name: "Try five practice problems" }).focus();
    await user.keyboard("[Space]");
    expect(tasks.getByRole("checkbox", { name: "Read the next chapter" })).toHaveFocus();
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
  });

  it("ports expandable instructions and activity tags without changing saved progress", async () => {
    localStorage.setItem(storageKey, JSON.stringify([
      { id: "legacy-local", title: "Read chapter two", subject: "English", due: "", completed: true, xp: 100 },
    ]));
    const user = userEvent.setup();
    const { unmount } = render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
    await act(() => user.click(screen.getByRole("button", { name: "Edit Read chapter two" })));
    const editor = within(screen.getByRole("form", { name: "Edit assignment" }));
    await act(() => user.selectOptions(editor.getByLabelText("Activity type (optional)"), "homework"));
    fireEvent.change(editor.getByLabelText("Instructions (optional)"), {
      target: { value: "Read pages 13–19.\nAnswer questions 1 and 2." },
    });
    await act(() => user.click(editor.getByRole("button", { name: "Save changes" })));
    expect(screen.getByText(/English.*Homework.*100 XP/)).toBeInTheDocument();
    const summary = screen.getByLabelText("Instructions for Read chapter two");
    expect(summary.parentElement).not.toHaveAttribute("open");
    await act(() => user.click(summary));
    expect(summary.parentElement).toHaveAttribute("open");
    expect(summary.parentElement).toHaveTextContent("Read pages 13–19. Answer questions 1 and 2.");
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();

    unmount();
    localStorage.setItem(localeStorageKey, "pt-BR");
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    expect(screen.getByText(/English.*Lição de casa.*100 XP/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Read chapter two" })).toBeChecked();
    const translatedSummary = screen.getByLabelText("Instruções de Read chapter two");
    expect(translatedSummary.parentElement).not.toHaveAttribute("open");
    await act(() => user.click(translatedSummary));
    expect(translatedSummary.parentElement).toHaveTextContent("Read pages 13–19. Answer questions 1 and 2.");
  });

  it("ignores damaged optional card details rather than resetting completed assignments", () => {
    localStorage.setItem(storageKey, JSON.stringify([
      {
        id: "local-task", title: "My finished assignment", subject: "", due: "",
        completed: true, xp: 150, activity: "constructor", instructions: { unexpected: true },
      },
    ]));
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    expect(screen.getByRole("checkbox", { name: "My finished assignment" })).toBeChecked();
    expect(screen.queryByLabelText("Instructions for My finished assignment")).not.toBeInTheDocument();
    expect(screen.getByText("150 XP · 1 tree")).toBeInTheDocument();
  });

  it("uses the original XP thresholds and recovers from invalid saved tasks", () => {
    expect([99, 100, 249, 250, 4500].map(treeCountFor)).toEqual([0, 1, 1, 2, 11]);
    localStorage.setItem(storageKey, JSON.stringify([{ id: 42 }]));
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  });
  it("edits an assignment inline without changing its completed XP and persists the new details", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const chapter = screen.getByRole("checkbox", { name: "Read the next chapter" });
    await act(() => user.click(chapter));
    await act(() => user.click(screen.getByRole("button", { name: "Edit Read the next chapter" })));
    const form = within(screen.getByRole("form", { name: "Edit assignment" }));
    expect(form.getByLabelText("Assignment name")).toHaveFocus();
    fireEvent.change(form.getByLabelText("Assignment name"), { target: { value: "Read chapter two" } });
    fireEvent.change(form.getByLabelText("Subject (optional)"), { target: { value: "English" } });
    fireEvent.change(form.getByLabelText("Deadline (optional)"), { target: { value: "2027-02-08" } });
    await act(() => user.click(form.getByRole("button", { name: "Save changes" })));
    expect(screen.getByRole("button", { name: "Edit Read chapter two" })).toHaveFocus();
    expect(screen.getByRole("checkbox", { name: "Read chapter two" })).toBeChecked();
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    expect(saved[0]).toMatchObject({ id: "reading", completed: true, xp: 100, title: "Read chapter two", subject: "English", due: "2027-02-08" });
    unmount();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    expect(screen.getByRole("checkbox", { name: "Read chapter two" })).toBeChecked();
  });

  it("reveals the saved assignment at its new sorted position and preserves progress", async () => {
    const fixtures = Array.from({ length: 6 }, (_, index) => ({
      id: String(index), title: `Math practice ${index}`, subject: "Math",
      due: "", completed: index === 0, xp: 100,
    }));
    localStorage.setItem(storageKey, JSON.stringify(fixtures));
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const tasks = within(screen.getByRole("region", { name: "Assignments" }));
    await user.click(tasks.getByText("Sort and filter"));
    await user.selectOptions(tasks.getByLabelText("Sort assignments"), "title");
    await user.selectOptions(tasks.getByLabelText("Subject filter"), "Math");

    async function save(oldTitle: string, title: string, subject: string) {
      await user.click(tasks.getByRole("button", { name: `Edit ${oldTitle}` }));
      const form = within(tasks.getByRole("form", { name: "Edit assignment" }));
      fireEvent.change(form.getByLabelText("Assignment name"), { target: { value: title } });
      fireEvent.change(form.getByLabelText("Subject (optional)"), { target: { value: subject } });
      await user.click(form.getByRole("button", { name: "Save changes" }));
    }

    await save("Math practice 0", "Zoo math", "Math");
    expect(tasks.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(tasks.getByLabelText("Subject filter")).toHaveValue("Math");
    expect(tasks.getByRole("button", { name: "Edit Zoo math" })).toHaveFocus();

    await save("Zoo math", "Art portfolio", "Art");
    expect(tasks.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(tasks.getByLabelText("Subject filter")).toHaveValue("");
    expect(tasks.getByLabelText("Sort assignments")).toHaveValue("title");
    expect(tasks.getByRole("button", { name: "Edit Art portfolio" })).toHaveFocus();
    expect(tasks.getByRole("checkbox", { name: "Art portfolio" })).toBeChecked();
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(storageKey) ?? "[]")).toEqual([
      { ...fixtures[0], title: "Art portfolio", subject: "Art" }, ...fixtures.slice(1),
    ]);
  });

  it("cancels an edit without saving it and puts focus back on the edit action", async () => {
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const edit = screen.getByRole("button", { name: "Edit Read the next chapter" });
    await act(() => user.click(edit));
    const form = within(screen.getByRole("form", { name: "Edit assignment" }));
    fireEvent.change(form.getByLabelText("Assignment name"), { target: { value: "Discard this" } });
    await act(() => user.click(form.getByRole("button", { name: "Cancel" })));
    expect(edit).toHaveFocus();
    expect(screen.getByRole("checkbox", { name: "Read the next chapter" })).toBeInTheDocument();
    expect(screen.queryByText("Discard this")).not.toBeInTheDocument();
  });

  it("removes and restores a completed task, preserving its original position and XP exactly once", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    await act(() => user.click(screen.getByRole("checkbox", { name: "Read the next chapter" })));
    await act(() => user.click(screen.getByRole("button", { name: "Delete Read the next chapter" })));
    expect(screen.queryByRole("checkbox", { name: "Read the next chapter" })).not.toBeInTheDocument();
    expect(screen.getByText("0 XP · 0 trees")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(storageKey) ?? "[]")).toHaveLength(1);
    const undo = screen.getByRole("button", { name: "Undo deletion" });
    expect(undo).toHaveFocus();
    await act(() => user.click(undo));
    expect(screen.getAllByRole("checkbox")[0]).toHaveAccessibleName("Read the next chapter");
    expect(screen.getAllByRole("checkbox")[0]).toBeChecked();
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo deletion" })).not.toBeInTheDocument();
    unmount();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  });

  it("groups past and upcoming deadlines by the browser calendar, excluding completed and undated work", async () => {
    const today = localDay();
    const task = { completed: false, xp: 100, subject: "Math" };
    const tasks = [
      { ...task, id: "later", title: "Later", due: "2099-07-10" },
      { ...task, id: "today", title: "Due today", due: today },
      { ...task, id: "past", title: "Past", due: "2001-07-10" },
      { ...task, id: "done", title: "Done", due: "2099-01-01", completed: true },
      { ...task, id: "undated", title: "Undated", due: "" },
      { ...task, id: "earlier", title: "Sooner", due: "2099-06-10" },
    ];
    localStorage.setItem(storageKey, JSON.stringify(tasks));
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const deadlines = within(screen.getByRole("region", { name: "Deadlines" }));
    const upcoming = within(deadlines.getByRole("list", { name: "Upcoming" }));
    const ordered = upcoming.getAllByRole("listitem");
    expect(ordered.map((item) => item.querySelector("time")?.dateTime)).toEqual([
      today, "2099-06-10", "2099-07-10",
    ]);
    expect(within(ordered[0]).getByText("Today")).toHaveAttribute("datetime", today);
    expect(within(ordered[1]).getByText("Sooner")).toBeInTheDocument();
    expect(within(ordered[2]).getByText("Later")).toBeInTheDocument();
    expect(within(deadlines.getByRole("list", { name: "Overdue" })).getByText("Past")).toBeInTheDocument();
    expect(deadlines.queryByText("Done")).not.toBeInTheDocument();
    expect(deadlines.queryByText("Undated")).not.toBeInTheDocument();
    await act(() => user.click(screen.getByRole("checkbox", { name: "Due today" })));
    expect(deadlines.queryByText("Due today")).not.toBeInTheDocument();
    expect(deadlinesFor(tasks, today).upcoming.map(({ id }) => id)).toEqual(["today", "earlier", "later"]);
  });

  it("opens a deadline on its assignment page without changing progress or saved tasks", async () => {
    const fixtures = Array.from({ length: 7 }, (_, n) => ({
      id: String(n), title: `Task ${n}`, subject: n < 6 ? "Math" : "English",
      due: n < 5 ? "" : `2099-06-0${n}`, completed: false, xp: 100,
    }));
    localStorage.setItem(storageKey, JSON.stringify(fixtures));
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const tasks = within(screen.getByRole("region", { name: "Assignments" }));
    const deadlines = within(screen.getByRole("region", { name: "Deadlines" }));
    await user.click(tasks.getByText("Sort and filter"));
    await user.selectOptions(tasks.getByLabelText("Sort assignments"), "title");
    await user.selectOptions(tasks.getByLabelText("Subject filter"), "Math");

    const visibleUnderFilters = deadlines.getByRole("button", { name: "Show assignment: Task 5" });
    visibleUnderFilters.focus();
    await user.keyboard("{Enter}");
    expect(tasks.getByRole("checkbox", { name: "Task 5" })).toHaveFocus();
    expect(tasks.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(tasks.getByLabelText("Subject filter")).toHaveValue("Math");

    await user.click(deadlines.getByRole("button", { name: "Show assignment: Task 6" }));
    expect(tasks.getByRole("checkbox", { name: "Task 6" })).toHaveFocus();
    expect(tasks.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(tasks.getByLabelText("Subject filter")).toHaveValue("");
    expect(tasks.getByLabelText("Sort assignments")).toHaveValue("title");
    expect(tasks.getByRole("checkbox", { name: "Task 6" })).not.toBeChecked();
    expect(screen.getByText("0 XP · 0 trees")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(storageKey) ?? "[]")).toEqual(fixtures);
  });

  it("treats repeating undo as a no-op and doesn't revert later additions", () => {
    const task = { id: "a", title: "Read", subject: "", due: "", xp: 100, completed: true };
    const other = { ...task, id: "b", title: "Write" };
    const state = { tasks: [task], lastDeleted: null };
    const deleted = assignmentReducer(state, { type: "delete", id: task.id });
    const withAddition = assignmentReducer(deleted, { type: "add", task: other });
    const restored = assignmentReducer(withAddition, { type: "undoDelete" });
    expect(restored).toEqual({ tasks: [task, other], lastDeleted: null });
    expect(assignmentReducer(restored, { type: "undoDelete" })).toBe(restored);
  });

});

describe("arranging earned trees", () => {
  it("moves a tree with the keyboard, saves the plot, and restores it after reopening or undo", async () => {
    const user = userEvent.setup();
    const first = render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    await user.click(screen.getByRole("checkbox", { name: "Read the next chapter" }));
    await user.click(screen.getByRole("checkbox", { name: "Try five practice problems" }));
    screen.getByRole("button", { name: "Tree 2, plot 2" }).focus();
    await user.keyboard("{Enter}{Tab}{Tab}{Enter}");
    expect(screen.getByRole("button", { name: "Tree 2, plot 4" })).toHaveFocus();
    expect(screen.getByText("250 XP · 2 trees")).toBeInTheDocument();
    first.unmount();

    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    expect(screen.getByRole("button", { name: "Tree 2, plot 4" })).toBeInTheDocument();
    const practice = screen.getByRole("checkbox", { name: "Try five practice problems" });
    await user.click(practice);
    expect(screen.queryByRole("button", { name: "Tree 2, plot 4" })).not.toBeInTheDocument();
    await user.click(practice);
    await user.click(screen.getByRole("button", { name: "Delete Try five practice problems" }));
    await user.click(screen.getByRole("button", { name: "Undo deletion" }));
    expect(screen.getByRole("button", { name: "Tree 2, plot 4" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tree 1, plot 1" })).toBeInTheDocument();
  });

  it("swaps occupied plots by keyboard and restores both trees on undo and reload", async () => {
    const user = userEvent.setup();
    const first = render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    await user.click(screen.getByRole("checkbox", { name: "Read the next chapter" }));
    await user.click(screen.getByRole("checkbox", { name: "Try five practice problems" }));
    screen.getByRole("button", { name: "Tree 1, plot 1" }).focus();
    await user.keyboard("{Enter}{Tab}{Enter}");
    expect(screen.getByRole("button", { name: "Tree 1, plot 2" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Tree 2, plot 1" })).toBeInTheDocument();
    expect(screen.getByText("Swapped trees 1 and 2.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo tree move" }));
    const restored = screen.getByRole("button", { name: "Tree 1, plot 1" });
    expect(restored).toHaveFocus();
    expect(screen.getByRole("button", { name: "Tree 2, plot 2" })).toBeInTheDocument();
    await user.keyboard("{Enter}{Tab}{Enter}");
    first.unmount();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    expect(screen.getByRole("button", { name: "Tree 1, plot 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tree 2, plot 1" })).toBeInTheDocument();
    expect(screen.getByText("250 XP · 2 trees")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo tree move" })).not.toBeInTheDocument();
  });

  it("restores a tree to a free plot if its former plot is taken, without moving visible trees", async () => {
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    await user.click(screen.getByRole("checkbox", { name: "Read the next chapter" }));
    const practice = screen.getByRole("checkbox", { name: "Try five practice problems" });
    await user.click(practice);
    await user.click(screen.getByRole("button", { name: "Tree 2, plot 2" }));
    await user.click(screen.getByRole("button", { name: "Empty plot 4" }));
    await user.click(practice);
    await user.click(screen.getByRole("button", { name: "Tree 1, plot 1" }));
    await user.click(screen.getByRole("button", { name: "Empty plot 4" }));
    await user.click(practice);
    expect(screen.getByRole("button", { name: "Tree 1, plot 4" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tree 2, plot 1" })).toBeInTheDocument();
    expect(screen.getByText("250 XP · 2 trees")).toBeInTheDocument();
  });
});

it("cancels placement from the keyboard and undoes a completed move without changing XP", async () => {
  const user = userEvent.setup();
  const first = render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
  await user.click(screen.getByRole("checkbox", { name: "Read the next chapter" }));
  const tree = screen.getByRole("button", { name: "Tree 1, plot 1" });
  await user.click(tree);
  await user.keyboard("{Tab}{Escape}");
  expect(tree).toHaveFocus();
  expect(tree).toHaveAttribute("aria-pressed", "false");
  expect(screen.queryByRole("button", { name: "Undo tree move" })).not.toBeInTheDocument();
  await user.click(tree);
  await user.click(screen.getByRole("button", { name: "Empty plot 6" }));
  await user.click(screen.getByRole("button", { name: "Undo tree move" }));
  expect(tree).toHaveFocus();
  expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
  first.unmount();

  render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
  expect(screen.getByRole("button", { name: "Tree 1, plot 1" })).toBeInTheDocument();
});

describe("student assignment browsing", () => {
  it("combines sort and filters, resets the page, and does not change progress", async () => {
    const fixtures = Array.from({ length: 7 }, (_, n) => ({
      id: String(n), title: `Task ${10 - n}`, subject: n < 6 ? "Math" : "English",
      due: n === 0 ? "" : `2099-06-0${n}`, completed: n === 6, xp: 100,
      activity: n % 2 === 0 ? "test" : "homework",
    }));
    localStorage.setItem(storageKey, JSON.stringify(fixtures));
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const tasks = within(screen.getByRole("region", { name: "Assignments" }));
    const next = tasks.getByRole("button", { name: "Next page" });
    await user.click(next);
    expect(tasks.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(next).toBeDisabled();
    expect(tasks.getAllByRole("checkbox").map((box) => box.parentElement?.textContent)).toEqual(["Task 5", "Task 4"]);

    await user.click(tasks.getByText("Sort and filter"));
    const filterLabels = ["Sort assignments", "Subject filter", "Activity type", "Deadline filter"];
    const filterIds: string[] = [];
    for (const name of filterLabels) {
      const control = tasks.getByRole("combobox", { name });
      expect(control.id).toBeTruthy();
      filterIds.push(control.id);
      await user.click(tasks.getByText(name, { exact: true }));
      expect(control).toHaveFocus();
    }
    expect(new Set(filterIds).size).toBe(filterLabels.length);
    await user.selectOptions(tasks.getByLabelText("Sort assignments"), "deadline");
    expect(tasks.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(tasks.getAllByRole("checkbox").map((box) => box.parentElement?.textContent)).toEqual(["Task 9", "Task 8", "Task 7", "Task 6", "Task 5"]);
    await user.selectOptions(tasks.getByLabelText("Sort assignments"), "title");
    expect(tasks.getAllByRole("checkbox").map((box) => box.parentElement?.textContent)).toEqual(["Task 4", "Task 5", "Task 6", "Task 7", "Task 8"]);

    await user.selectOptions(tasks.getByLabelText("Subject filter"), "Math");
    await user.selectOptions(tasks.getByLabelText("Activity type", { exact: true }), "test");
    await user.selectOptions(tasks.getByLabelText("Deadline filter"), "upcoming");
    await user.click(tasks.getByRole("button", { name: "Open" }));
    expect(tasks.getAllByRole("checkbox").map((box) => box.parentElement?.textContent)).toEqual(["Task 6", "Task 8"]);
    expect(tasks.queryByRole("navigation", { name: "Assignment pages" })).not.toBeInTheDocument();

    await user.click(tasks.getByRole("button", { name: "Completed" }));
    expect(tasks.getByText("No assignments match these filters.")).toBeInTheDocument();
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(storageKey) ?? "[]")).toEqual(fixtures);
    const clearButtons = tasks.getAllByRole("button", { name: "Clear filters" });
    await user.click(clearButtons[clearButtons.length - 1]);
    expect(tasks.getByRole("heading", { name: "Assignments" })).toHaveFocus();
    expect(tasks.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(tasks.getByLabelText("Sort assignments")).toHaveValue("title");
    expect(tasks.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(storageKey) ?? "[]")).toEqual(fixtures);
  });

  it("focuses the last visible card when completing the only card on the last page", async () => {
    localStorage.setItem(storageKey, JSON.stringify(Array.from({ length: 6 }, (_, n) => ({
      id: String(n), title: `Task ${n}`, subject: "", due: "", completed: false, xp: 100,
    }))));
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const tasks = within(screen.getByRole("region", { name: "Assignments" }));
    await user.click(tasks.getByRole("button", { name: "Open" }));
    await user.click(tasks.getByRole("button", { name: "Next page" }));
    tasks.getByRole("checkbox", { name: "Task 5" }).focus();
    await user.keyboard("[Space]");
    expect(tasks.getByRole("checkbox", { name: "Task 4" })).toHaveFocus();
    expect(tasks.getByRole("button", { name: "Open" })).toHaveAttribute("aria-pressed", "true");
    expect(tasks.getAllByRole("checkbox")).toHaveLength(5);
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
  });

  it("clamps the page after deletion and reveals the card after undo", async () => {
    localStorage.setItem(storageKey, JSON.stringify(Array.from({ length: 6 }, (_, n) => ({
      id: String(n), title: `Task ${n}`, subject: "", due: "", completed: false, xp: 100,
    }))));
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const tasks = within(screen.getByRole("region", { name: "Assignments" }));
    await user.click(tasks.getByRole("button", { name: "Next page" }));
    await user.click(tasks.getByRole("button", { name: "Delete Task 5" }));
    expect(tasks.getAllByRole("checkbox")).toHaveLength(5);
    const undo = tasks.getByRole("button", { name: "Undo deletion" });
    expect(undo).toHaveFocus();
    await user.click(tasks.getByRole("button", { name: "Open" }));
    await user.click(undo);
    expect(tasks.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(tasks.getByRole("button", { name: "Edit Task 5" })).toHaveFocus();
    expect(tasks.getByRole("button", { name: "Open" })).toHaveAttribute("aria-pressed", "true");
  });

  it("reveals a restored completed assignment when the active filter would hide it", async () => {
    const fixtures = Array.from({ length: 6 }, (_, n) => ({
      id: String(n), title: `Task ${n}`, subject: "Math", due: "", completed: n === 5, xp: 100,
    }));
    localStorage.setItem(storageKey, JSON.stringify(fixtures));
    const user = userEvent.setup();
    render(<LocalizationProvider><StudentDemo /></LocalizationProvider>);
    const tasks = within(screen.getByRole("region", { name: "Assignments" }));
    await user.click(tasks.getByText("Sort and filter"));
    await user.selectOptions(tasks.getByLabelText("Sort assignments"), "title");
    await user.click(tasks.getByRole("button", { name: "Next page" }));
    await user.click(tasks.getByRole("button", { name: "Delete Task 5" }));
    expect(screen.getByText("0 XP · 0 trees")).toBeInTheDocument();
    await user.click(tasks.getByRole("button", { name: "Open" }));
    await user.click(tasks.getByRole("button", { name: "Undo deletion" }));

    expect(tasks.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(tasks.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    expect(tasks.getByLabelText("Sort assignments")).toHaveValue("title");
    expect(tasks.getByRole("checkbox", { name: "Task 5" })).toBeChecked();
    expect(tasks.getByRole("button", { name: "Edit Task 5" })).toHaveFocus();
    expect(tasks.queryByRole("button", { name: "Undo deletion" })).not.toBeInTheDocument();
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(storageKey) ?? "[]")).toEqual(fixtures);
  });
});
