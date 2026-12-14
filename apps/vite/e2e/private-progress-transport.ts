import { completionRequestSchema, groveMoveSchema } from "../src/features/private_progress_fixture/entities";
import { createFixtureProgressService } from "../src/features/private_progress_fixture/service";

export type FictionalStudent = "a" | "b";

export function createLocalProgressFixture() {
  const initial = (title: string) => ({
    id: "synthetic-assignment", version: 1, title, subject: "Math", due: null,
    completedAt: null as string | null,
  });
  const students = { a: initial("Alice's fictional assignment"), b: initial("Bob's fictional assignment") };
  const sessions = new Map<string, FictionalStudent>();
  const path = "/student/progress/assignments";
  const grovePath = "/student/progress/grove";
  const groves = { a: { version: 0, plot: 0 }, b: { version: 0, plot: 0 } };

  // Entirely in memory. No network fallback, even for unexpected paths.
  const send: typeof fetch = async (url, options) => {
    options?.signal?.throwIfAborted();
    const authorization = new Headers(options?.headers).get("Authorization");
    const student = authorization ? sessions.get(authorization) : undefined;
    if (!student) return Response.json({}, { status: 401 });
    const row = students[student];
    if (String(url) === grovePath) {
      const grove = groves[student];
      const view = () => Response.json({
        version: grove.version, plots: row.completedAt ? [grove.plot] : [],
      });
      if (options?.method === "GET") return view();
      if (options?.method === "PATCH" && typeof options.body === "string") {
        const command = groveMoveSchema.safeParse(JSON.parse(options.body));
        if (!command.success || !row.completedAt || command.data.slot !== 0) {
          return Response.json({}, { status: 400 });
        }
        if (command.data.expectedVersion !== grove.version) return Response.json({}, { status: 409 });
        if (command.data.plot !== grove.plot) {
          grove.version += 1;
          grove.plot = command.data.plot;
        }
        return view();
      }
    }
    if (String(url) === path && options?.method === "GET") {
      return Response.json({
        assignments: [row],
        xp: row.completedAt ? 100 : 0,
        trees: row.completedAt ? 1 : 0,
      });
    }
    if (String(url) === path + "/" + row.id && options?.method === "PATCH" && typeof options.body === "string") {
      // Remove the wire discriminator before parsing the local domain shape.
      const raw = JSON.parse(options.body) as Record<string, unknown>;
      if (raw.type !== "setCompleted") return Response.json({}, { status: 400 });
      const command = completionRequestSchema.safeParse({
        id: row.id, expectedVersion: raw.expectedVersion, completed: raw.completed,
      });
      if (!command.success) return Response.json({}, { status: 400 });
      if (command.data.expectedVersion !== row.version) return Response.json({}, { status: 409 });
      if (command.data.completed !== Boolean(row.completedAt)) {
        row.completedAt = command.data.completed ? "2026-01-01T12:00:00.000Z" : null;
        row.version += 1;
      }
      return Response.json({ id: row.id, version: row.version });
    }
    return Response.json({}, { status: 404 });
  };

  return {
    connect(student: FictionalStudent) {
      const token = "fixture-" + crypto.randomUUID();
      const authorization = "Bearer " + token;
      sessions.set(authorization, student);
      return {
        service: createFixtureProgressService(token, send),
        expire: () => { sessions.delete(authorization); },
      };
    },
  };
}
