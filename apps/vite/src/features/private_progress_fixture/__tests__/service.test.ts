import { describe, expect, it, vi } from "vitest";
import { createFixtureProgressService } from "../service";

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
