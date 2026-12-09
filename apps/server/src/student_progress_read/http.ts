import type { IncomingMessage, ServerResponse } from "node:http";
import { AssignmentError } from "../student-progress/assignments";
import type { createReadStudentProgress } from "./use-case";

export const fixturePath = "/student/progress/assignments";

// Private rehearsal adapter only. Do not mount in createPublicServer.
export function createPrivateReadHandler(read: ReturnType<typeof createReadStudentProgress>) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const send = (status: number, value: object) => {
      if (status === 401) res.setHeader("WWW-Authenticate", "Bearer");
      res.writeHead(status).end(JSON.stringify(value));
    };
    if (req.url !== fixturePath) return send(404, { code: "NOT_FOUND" });
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return send(405, { code: "METHOD_NOT_ALLOWED" });
    }
    const headers = req.headersDistinct.authorization;
    const token = headers?.length === 1 && /^Bearer ([A-Za-z0-9_.-]{1,8192})$/i.exec(headers[0] ?? "")?.[1];
    if (!token) return send(401, { code: "UNAUTHENTICATED" });
    try {
      send(200, await read(token));
    } catch (error) {
      if (error instanceof AssignmentError && error.code === "FORBIDDEN") return send(401, { code: "UNAUTHENTICATED" });
      send(503, { code: "UNAVAILABLE" });
    }
  };
}
