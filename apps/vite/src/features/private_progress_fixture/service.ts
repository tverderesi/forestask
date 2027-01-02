import type { z } from "zod";
import { completionReceiptSchema, completionRequestSchema, progressSchema, groveSnapshotSchema, groveMoveSchema } from "./entities";

export class PrivateProgressError extends Error {
  constructor(readonly reason: "expired" | "stale" | "unavailable") {
    super(reason);
  }
}

// Test-only client. Never imported by the public demo, routes, or service worker.
export function createFixtureProgressService(accessToken: string, send: typeof fetch = fetch) {
  return createProgressService(send, accessToken);
}

export function createCookieProgressService(send: typeof fetch = fetch) {
  return createProgressService(send);
}

function createProgressService(send: typeof fetch, accessToken?: string) {
  const path = "/student/progress/assignments";

  async function request(url: string, signal: AbortSignal, body?: string): Promise<unknown> {
    signal.throwIfAborted();
    const headers = new Headers();
    if (accessToken !== undefined) headers.set("Authorization", `Bearer ${accessToken}`);
    if (body !== undefined) headers.set("Content-Type", "application/json");
    try {
      const response = await send(url, {
        headers, signal, body, method: body === undefined ? "GET" : "PATCH",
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

  const grovePath = "/student/progress/grove";
  return {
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
