import "@testing-library/jest-dom";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { StudentDemo } from "@/features/StudentDemo";
import { storageKey, treeCountFor } from "@/features/StudentDemo/tasks";
import { Hero } from "@/features/LandingPage/Hero";

beforeEach(() => {
  localStorage.clear();
});

describe("legacy forest migration", () => {
  it("keeps the layered tree on the landing page and lets visitors pause it", async () => {
    const user = userEvent.setup();
    const { container } = render(<Hero />);
    const tree = container.querySelector("svg");
    expect(tree?.querySelectorAll("path")).toHaveLength(5);
    expect(tree).toHaveAttribute("data-motion", "play");
    expect(screen.getByRole("link", { name: "Try the student demo" })).toHaveAttribute("href", "#student-demo");

    await act(() => user.click(screen.getByRole("button", { name: "Pause tree animation" })));
    expect(tree).toHaveAttribute("data-motion", "still");
    await act(() => user.click(screen.getByRole("button", { name: "Play tree animation" })));
    expect(tree).toHaveAttribute("data-motion", "play");
  });

  it("grows a tree on completion, restores progress on reload, and supports undo", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<StudentDemo />);
    const assignment = screen.getByRole("checkbox", { name: "Read the next chapter" });
    expect(screen.getByText("0 XP · 0 trees")).toBeInTheDocument();

    await act(() => user.click(assignment));
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
    const forest = screen.getByRole("region", { name: "Your forest" });
    expect(forest.querySelector("img")).toHaveAttribute("src", "/media/trees/1.png");
    unmount();

    render(<StudentDemo />);
    expect(screen.getByText("100 XP · 1 tree")).toBeInTheDocument();
    const restored = screen.getByRole("checkbox", { name: "Read the next chapter" });
    expect(restored).toBeChecked();
    await act(() => user.click(restored));
    expect(screen.getByText("0 XP · 0 trees")).toBeInTheDocument();
  });

  it("adds a tagged assignment and filters cards by completion", async () => {
    const user = userEvent.setup();
    render(<StudentDemo />);
    const tasks = within(screen.getByRole("region", { name: "Assignments" }));
    await user.type(tasks.getByLabelText("Assignment name"), "Write an outline");
    await user.type(tasks.getByLabelText("Subject (optional)"), "English");
    await user.type(tasks.getByLabelText("Deadline (optional)"), "2027-01-03");
    await act(() => user.click(tasks.getByRole("button", { name: "Add assignment" })));
    const newTask = tasks.getByRole("checkbox", { name: "Write an outline" });
    expect(tasks.getByText(/English.*Due/)).toBeInTheDocument();
    expect(tasks.getByText("2027-01-03")).toBeInTheDocument();

    await act(() => user.click(newTask));
    await act(() => user.click(tasks.getByRole("button", { name: "Completed" })));
    expect(tasks.getByRole("checkbox", { name: "Write an outline" })).toBeChecked();
    expect(tasks.getAllByRole("checkbox")).toHaveLength(1);
    await act(() => user.click(tasks.getByRole("button", { name: "Open" })));
    expect(tasks.queryByRole("checkbox", { name: "Write an outline" })).not.toBeInTheDocument();
    expect(tasks.getAllByRole("checkbox")).toHaveLength(2);
  });

  it("uses the original XP thresholds and recovers from invalid saved tasks", () => {
    expect([99, 100, 249, 250, 4500].map(treeCountFor)).toEqual([0, 1, 1, 2, 11]);
    localStorage.setItem(storageKey, JSON.stringify([{ id: 42 }]));
    render(<StudentDemo />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  });
});
