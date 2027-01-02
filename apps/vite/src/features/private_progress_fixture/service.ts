import type { z } from "zod";
import { completionReceiptSchema, completionRequestSchema, progressSchema, groveSnapshotSchema, groveMoveSchema, createAssignmentSchema, editAssignmentSchema, versionedAssignmentSchema } from "./entities";

export class PrivateProgressError extends Error {
  constructor(readonly reason: "expired" | "stale" | "unavailable") {
    super(reason);
  }
}

// Test-only client. Never imported by the public demo, routes, or service worker.
export function createFixtureProgressService(accessToken: string, send: typeof fetch = fetch) {
  const { read, setCompleted, readGrove, moveGrove } = createProgressService(send, accessToken);
  return { read, setCompleted, readGrove, moveGrove };
}

export function createCookieProgressService(sessionID: string, send: typeof fetch = fetch) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(sessionID)) throw new PrivateProgressError("expired");
  return createProgressService(send, undefined, sessionID);
}

function createProgressService(send: typeof fetch, accessToken?: string, sessionID?: string) {
  const path = "/student/progress/assignments";

  async function request(url: string, signal: AbortSignal, body?: string, method: "GET" | "PATCH" | "POST" = body === undefined ? "GET" : "PATCH"): Promise<unknown> {
    signal.throwIfAborted();
    const headers = new Headers();
    if (accessToken !== undefined) headers.set("Authorization", `Bearer ${accessToken}`);
    if (sessionID !== undefined) headers.set("X-Forestask-Session", sessionID);
    if (body !== undefined) headers.set("Content-Type", "application/json");
    try {
      const response = await send(url, {
        headers, signal, body, method,
        cache: "no-store", credentials: accessToken === undefined ? "same-origin" : "omit", mode: "same-origin", redirect: "error",
      });
      // Some transports resolve after cancellation. Do not hand back an old session's data.
      signal.throwIfAborted();
      if (response.status === 401) throw new PrivateProgressError("expired");
      if (body !== undefined && (response.status === 404 || response.status === 409)) {
        throw new PrivateProgressError("stale");
      }
      if (!response.ok) throw new PrivateProgressError("unavailable");
      const value: unknown = await response.json();
      signal.throwIfAborted();
      return value;
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof PrivateProgressError) throw error;
      throw new PrivateProgressError("unavailable");
    }
  }

  async function changeAssignment(input: z.infer<typeof versionedAssignmentSchema>, type: "delete" | "restore", signal: AbortSignal) {
    const command = versionedAssignmentSchema.safeParse(input);
    if (!command.success) throw new PrivateProgressError("unavailable");
    const { id, expectedVersion } = command.data;
    const receipt = completionReceiptSchema.safeParse(await request(`${path}/${id}`, signal, JSON.stringify({ type, expectedVersion })));
    if (!receipt.success || receipt.data.id !== id || receipt.data.version !== expectedVersion + 1) throw new PrivateProgressError("unavailable");
    return receipt.data;
  }

  const grovePath = "/student/progress/grove";
  return {
    async createAssignment(input: z.infer<typeof createAssignmentSchema>, signal: AbortSignal) {
      const command = createAssignmentSchema.safeParse(input);
      if (!command.success) throw new PrivateProgressError("unavailable");
      const receipt = completionReceiptSchema.safeParse(await request(path, signal, JSON.stringify(command.data), "POST"));
      if (!receipt.success || receipt.data.id !== command.data.id || receipt.data.version !== 1) throw new PrivateProgressError("unavailable");
      return receipt.data;
    },
    async editAssignment(input: z.infer<typeof editAssignmentSchema>, signal: AbortSignal) {
      const command = editAssignmentSchema.safeParse(input);
      if (!command.success) throw new PrivateProgressError("unavailable");
      const { id, expectedVersion, ...details } = command.data;
      const receipt = completionReceiptSchema.safeParse(await request(`${path}/${id}`, signal, JSON.stringify({ type: "edit", expectedVersion, ...details })));
      if (!receipt.success || receipt.data.id !== id || receipt.data.version !== expectedVersion + 1) throw new PrivateProgressError("unavailable");
      return receipt.data;
    },
    deleteAssignment: (input: z.infer<typeof versionedAssignmentSchema>, signal: AbortSignal) => changeAssignment(input, "delete", signal),
    restoreAssignment: (input: z.infer<typeof versionedAssignmentSchema>, signal: AbortSignal) => changeAssignment(input, "restore", signal),
    async readGrove(signal: AbortSignal) {
      const result = groveSnapshotSchema.safeParse(await request(grovePath, signal));
      if (!result.success) throw new PrivateProgressError("unavailable");
      return result.data;
    },
    async moveGrove(input: z.infer<typeof groveMoveSchema>, signal: AbortSignal) {
      const move = groveMoveSchema.safeParse(input);
      if (!move.success) throw new PrivateProgressError("unavailable");
      const result = groveSnapshotSchema.safeParse(await request(grovePath, signal, JSON.stringify(move.data)));
      if (!result.success || result.data.version < input.expectedVersion ||
          result.data.version > input.expectedVersion + 1 || result.data.plots[input.slot] !== input.plot) {
        throw new PrivateProgressError("unavailable");
      }
      return result.data;
    },
    async read(signal: AbortSignal) {
      const snapshot = progressSchema.safeParse(await request(path, signal));
      if (!snapshot.success) throw new PrivateProgressError("unavailable");
      return snapshot.data;
    },
    async setCompleted(input: z.infer<typeof completionRequestSchema>, signal: AbortSignal) {
      const completion = completionRequestSchema.safeParse(input);
      if (!completion.success) throw new PrivateProgressError("unavailable");
      const { id, expectedVersion, completed } = completion.data;
      const receipt = completionReceiptSchema.safeParse(await request(
        `${path}/${id}`, signal, JSON.stringify({ type: "setCompleted", expectedVersion, completed }),
      ));
      if (!receipt.success || receipt.data.id !== id || receipt.data.version < expectedVersion ||
          receipt.data.version > expectedVersion + 1) throw new PrivateProgressError("unavailable");
      return receipt.data;
    },
  };
}
