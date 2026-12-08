import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createProgressClient } from "./client";
import { PrivateProgressTrial } from "./PrivateProgressTrial";

const title = "Read a chapter";
function fixture(completed = false, name = title) {
  return {
    assignments: [{ id: "one", title: name, version: completed ? 2 : 1, completedAt: completed ? "2026-12-06T16:00:00Z" : null }],
    xp: completed ? 100 : 0,
    trees: completed ? 1 : 0,
  };
}
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}
function mock() {
  return vi.fn<typeof fetch>().mockResolvedValueOnce(json(fixture()));
}
function button(label = "Complete " + title) { return screen.getByRole("button", { name: label }); }

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("private progress trial", () => {
  it("writes one explicit versioned change, then renders server XP after reading back", async () => {
    const send = mock().mockResolvedValueOnce(json({ id: "one", version: 2 }))
      .mockResolvedValueOnce(json(fixture(true)));
    render(<PrivateProgressTrial client={createProgressClient("mock-alice", send)} />);
    await screen.findByText("0 XP · 0 trees");
    fireEvent.click(button());
    await screen.findByText("100 XP · 1 tree");
    expect(send).toHaveBeenCalledTimes(3);
    expect(send.mock.calls[1]?.[0]).toBe("/student/progress/assignments/one");
    const request = send.mock.calls[1]?.[1];
    expect(request).toMatchObject({ method: "PATCH", redirect: "error", cache: "no-store", credentials: "omit" });
    expect(new Headers(request?.headers).get("Authorization")).toBe("Bearer mock-alice");
    expect(JSON.parse(String(request?.body))).toEqual({ type: "setCompleted", completed: true, expectedVersion: 1 });
    expect(button("Reopen " + title)).toBeEnabled();
  });

  it("clears previous private data when a save discovers an expired session", async () => {
    const send = mock().mockResolvedValueOnce(json({}, 401));
    render(<PrivateProgressTrial client={createProgressClient("mock-alice", send)} />);
    await screen.findByText("0 XP · 0 trees");
    fireEvent.click(button());
    await screen.findByText(/your session ended/i);
    expect(screen.queryByText(title)).not.toBeInTheDocument();
    expect(screen.queryByText(/0 XP/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /refresh progress/i })).not.toBeInTheDocument();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it.each([
    [409, /assignment changed/i],
    [503, /couldn’t confirm the save/i],
  ] as const)("requires a fresh read after a %s save instead of replaying it", async (status, message) => {
    const send = mock().mockResolvedValueOnce(json({}, status)).mockResolvedValueOnce(json(fixture(true)));
    render(<PrivateProgressTrial client={createProgressClient("mock-alice", send)} />);
    await screen.findByText("0 XP · 0 trees");
    fireEvent.click(button());
    await screen.findByText(message);
    expect(button()).toBeDisabled();
    expect(screen.getByText("0 XP · 0 trees")).toBeInTheDocument();
    expect(send).toHaveBeenCalledTimes(2);
    fireEvent.click(button("Refresh progress"));
    await screen.findByText("100 XP · 1 tree");
    expect(send.mock.calls.map(([, request]) => request?.method)).toEqual(["GET", "PATCH", "GET"]);
  });

  it("makes the cached view read-only offline and until the student refreshes on reconnect", async () => {
    let online = true;
    vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
    const send = mock().mockResolvedValueOnce(json(fixture(true)));
    render(<PrivateProgressTrial client={createProgressClient("mock-alice", send)} />);
    await screen.findByText("0 XP · 0 trees");
    act(() => { online = false; window.dispatchEvent(new Event("offline")); });
    expect(screen.getByRole("status")).toHaveTextContent(/you’re offline/i);
    expect(button()).toBeDisabled();
    act(() => { online = true; window.dispatchEvent(new Event("online")); });
    expect(button()).toBeDisabled();
    expect(send).toHaveBeenCalledTimes(1);
    fireEvent.click(button("Refresh progress"));
    await screen.findByText("100 XP · 1 tree");
    expect(button("Reopen " + title)).toBeEnabled();
    expect(send.mock.calls.map(([, request]) => request?.method)).toEqual(["GET", "GET"]);
  });

  it("hides the previous account immediately and ignores its late response", async () => {
    let resolveAlice!: (response: Response) => void;
    const old = mock().mockImplementationOnce(() => new Promise(resolve => { resolveAlice = resolve; }));
    const fresh = vi.fn<typeof fetch>().mockResolvedValueOnce(json(fixture(false, "Bob's assignment")));
    const test = render(<PrivateProgressTrial client={createProgressClient("mock-alice", old)} />);
    await screen.findByText(title);
    fireEvent.click(button("Refresh progress"));
    const signal = old.mock.calls[1]?.[1]?.signal;
    await act(async () => {
      test.rerender(<PrivateProgressTrial client={createProgressClient("mock-bob", fresh)} />);
    });
    expect(screen.queryByText(title)).not.toBeInTheDocument();
    expect(signal?.aborted).toBe(true);
    await screen.findByText("Bob's assignment");
    await act(async () => { resolveAlice(json(fixture(true, "Late private data"))); });
    await waitFor(() => expect(screen.queryByText("Late private data")).not.toBeInTheDocument());
    expect(screen.getByText("Bob's assignment")).toBeInTheDocument();
  });
});
