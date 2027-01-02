import { describe, expect, it, vi } from "vitest";
import { createCookieProgressService, createFixtureProgressService } from "../service";

const snapshot = { assignments: [
  { id: "same-id", version: 2, title: "Math", subject: "Algebra", due: "2026-12-10", completedAt: null },
], xp: 0, trees: 0 };
const patch = { id: "same-id", expectedVersion: 2, completed: true };
const signal = () => new AbortController().signal;

describe("private progress fixture transport", () => {
  it("reads valid snapshots and sends only the completion intent and expected version", async () => {
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(snapshot))
      .mockResolvedValueOnce(Response.json({ id: patch.id, version: 3 }));
    const service = createFixtureProgressService("test-token", send);
    await expect(service.read(signal())).resolves.toEqual(snapshot);
    await expect(service.setCompleted(patch, signal())).resolves.toEqual({ id: patch.id, version: 3 });
    expect(send).toHaveBeenCalledWith("/student/progress/assignments", expect.objectContaining({
      method: "GET", credentials: "omit", cache: "no-store", mode: "same-origin", redirect: "error",
    }));
    const [path, init] = send.mock.calls[1];
    expect(path).toBe("/student/progress/assignments/same-id");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test-token");
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(init?.body as string)).toEqual({ type: "setCompleted", expectedVersion: 2, completed: true });
  });

  it("rejects duplicate IDs, invalid dates, private fields and mismatched receipts", async () => {
    const row = snapshot.assignments[0];
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ ...snapshot, assignments: [row, row] }))
      .mockResolvedValueOnce(Response.json({ ...snapshot, assignments: [{ ...row, due: "2026-02-31" }] }))
      .mockResolvedValueOnce(Response.json({ ...snapshot, assignments: [{ ...row, ownerId: "unexpected" }] }))
      .mockResolvedValueOnce(Response.json({ id: "wrong-id", version: 3 }))
      .mockResolvedValueOnce(Response.json({ id: patch.id, version: 4 }));
    const service = createFixtureProgressService("test-token", send);
    for (let attempt = 0; attempt < 3; attempt++) {
      await expect(service.read(signal())).rejects.toMatchObject({ reason: "unavailable" });
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      await expect(service.setCompleted(patch, signal())).rejects.toMatchObject({ reason: "unavailable" });
    }
    await expect(service.setCompleted({ ...patch, id: "../outside" }, signal()))
      .rejects.toMatchObject({ reason: "unavailable" });
    expect(send).toHaveBeenCalledTimes(5);
  });

  it("distinguishes expiry and stale data without retrying a failed write", async () => {
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 409 }))
      .mockRejectedValueOnce(new TypeError("offline"));
    const service = createFixtureProgressService("test-token", send);
    await expect(service.read(signal())).rejects.toMatchObject({ reason: "expired" });
    await expect(service.setCompleted(patch, signal())).rejects.toMatchObject({ reason: "stale" });
    await expect(service.setCompleted(patch, signal())).rejects.toMatchObject({ reason: "unavailable" });
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("discards a late read after session cancellation even if the transport ignores the signal", async () => {
    const controller = new AbortController();
    const send = vi.fn<typeof fetch>().mockImplementation(async () => {
      controller.abort();
      return Response.json(snapshot);
    });
    const service = createFixtureProgressService("test-token", send);
    await expect(service.read(controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    await expect(service.read(controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("signed grove transport", () => {
  it("reads and moves with independent layout versions and no owner input", async () => {
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ version: 0, plots: [0, 1] }))
      .mockResolvedValueOnce(Response.json({ version: 1, plots: [1, 0] }));
    const service = createFixtureProgressService("fixture-token", send);
    await expect(service.readGrove(signal())).resolves.toEqual({ version: 0, plots: [0, 1] });
    await expect(service.moveGrove({ expectedVersion: 0, slot: 0, plot: 1 }, signal()))
      .resolves.toEqual({ version: 1, plots: [1, 0] });
    const [path, init] = send.mock.calls[1];
    expect(path).toBe("/student/progress/grove");
    expect(init?.method).toBe("PATCH");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer fixture-token");
    expect(JSON.parse(init?.body as string)).toEqual({ expectedVersion: 0, slot: 0, plot: 1 });
  });

  it("rejects invalid layouts, invalid moves and stale or uncertain receipts without replay", async () => {
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ version: 1, plots: [2, 2] }))
      .mockResolvedValueOnce(Response.json({ version: 1, plots: [16] }))
      .mockResolvedValueOnce(Response.json({ version: 1, plots: [0], ownerId: "unexpected" }))
      .mockResolvedValueOnce(new Response(null, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ version: 3, plots: [1] }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    const service = createFixtureProgressService("fixture-token", send);
    const move = { expectedVersion: 0, slot: 0, plot: 1 };
    for (let index = 0; index < 3; index++) {
      await expect(service.readGrove(signal())).rejects.toMatchObject({ reason: "unavailable" });
    }
    await expect(service.moveGrove({ ...move, plot: 16 }, signal())).rejects.toMatchObject({ reason: "unavailable" });
    await expect(service.moveGrove(move, signal())).rejects.toMatchObject({ reason: "stale" });
    await expect(service.moveGrove(move, signal())).rejects.toMatchObject({ reason: "unavailable" });
    await expect(service.readGrove(signal())).rejects.toMatchObject({ reason: "expired" });
    expect(send).toHaveBeenCalledTimes(6);
  });

  it("discards a layout response after cancellation", async () => {
    const controller = new AbortController();
    const send = vi.fn<typeof fetch>().mockImplementation(async () => {
      controller.abort();
      return Response.json({ version: 1, plots: [0] });
    });
    await expect(createFixtureProgressService("fixture-token", send).readGrove(controller.signal))
      .rejects.toMatchObject({ name: "AbortError" });
  });
});

it("uses only same-origin cookies for private account progress, including mutation and revocation", async () => {
  const send = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(snapshot))
    .mockResolvedValueOnce(Response.json({ id: patch.id, version: 3 }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  const service = createCookieProgressService("fixture-session-id", send);
  await service.read(signal());
  await service.setCompleted(patch, signal());
  await expect(service.read(signal())).rejects.toMatchObject({ reason: "expired" });
  for (const [, init] of send.mock.calls) {
    expect(init).toMatchObject({ credentials: "same-origin", cache: "no-store", mode: "same-origin", redirect: "error" });
    expect(new Headers(init?.headers).has("Authorization")).toBe(false);
    expect(new Headers(init?.headers).get("X-Forestask-Session")).toBe("fixture-session-id");
  }
  expect(JSON.parse(send.mock.calls[1][1]?.body as string)).toEqual({
    type: "setCompleted", expectedVersion: 2, completed: true,
  });
});

it("validates cookie-only create, edit, delete and restore, including exact version receipts", async () => {
  const send = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ id: "new-id", version: 1 }, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ id: "new-id", version: 2 }))
    .mockResolvedValueOnce(Response.json({ id: "new-id", version: 3 }))
    .mockResolvedValueOnce(Response.json({ id: "new-id", version: 4 }))
    .mockResolvedValueOnce(Response.json({ id: "wrong", version: 5 }))
    .mockResolvedValueOnce(new Response(null, { status: 409 }));
  const service = createCookieProgressService("fixture-session-id", send);
  const details = { id: "new-id", title: "  Fictional task  ", subject: " Math ", due: "2027-03-12" };
  await expect(service.createAssignment({ ...details, title: " " }, signal())).rejects.toMatchObject({ reason: "unavailable" });
  await expect(service.createAssignment({ ...details, due: "0000-01-01" }, signal())).rejects.toMatchObject({ reason: "unavailable" });
  expect(send).not.toHaveBeenCalled();
  await expect(service.createAssignment(details, signal())).resolves.toEqual({ id: "new-id", version: 1 });
  await service.editAssignment({ ...details, title: "Updated", expectedVersion: 1 }, signal());
  await service.deleteAssignment({ id: details.id, expectedVersion: 2 }, signal());
  await service.restoreAssignment({ id: details.id, expectedVersion: 3 }, signal());
  await expect(service.deleteAssignment({ id: details.id, expectedVersion: 4 }, signal())).rejects.toMatchObject({ reason: "unavailable" });
  await expect(service.restoreAssignment({ id: details.id, expectedVersion: 4 }, signal())).rejects.toMatchObject({ reason: "stale" });
  expect(send.mock.calls.map(([url, init]) => [url, init?.method, JSON.parse(init?.body as string)])).toEqual([
    ["/student/progress/assignments", "POST", { id: "new-id", title: "Fictional task", subject: "Math", due: "2027-03-12" }],
    ["/student/progress/assignments/new-id", "PATCH", { type: "edit", title: "Updated", subject: "Math", due: "2027-03-12", expectedVersion: 1 }],
    ["/student/progress/assignments/new-id", "PATCH", { type: "delete", expectedVersion: 2 }],
    ["/student/progress/assignments/new-id", "PATCH", { type: "restore", expectedVersion: 3 }],
    ["/student/progress/assignments/new-id", "PATCH", { type: "delete", expectedVersion: 4 }],
    ["/student/progress/assignments/new-id", "PATCH", { type: "restore", expectedVersion: 4 }],
  ]);
  for (const [, init] of send.mock.calls) {
    expect(init).toMatchObject({ credentials: "same-origin", cache: "no-store", redirect: "error", mode: "same-origin" });
    expect(new Headers(init?.headers).has("authorization")).toBe(false);
    expect(new Headers(init?.headers).get("X-Forestask-Session")).toBe("fixture-session-id");
  }
  expect(createFixtureProgressService("fixture-token", send)).not.toHaveProperty("createAssignment");
});
