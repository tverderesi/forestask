import type { IncomingMessage, ServerResponse } from "node:http";
import { AssignmentError, type AssignmentChange, type AssignmentDetails, type viewProgress } from "../student-progress/assignments";

import type { GroveMove } from "./grove-layout";

type GroveReceipt = { version: number; plots: number[] };

type Receipt = { id: string; version: number };
type Progress<Credential> = {
  grove?: {
    read: (token: Credential) => Promise<GroveReceipt>;
    move: (token: Credential, move: GroveMove) => Promise<GroveReceipt>;
  };
  list: (token: Credential) => Promise<ReturnType<typeof viewProgress>>;
  create: (token: Credential, id: string, details: AssignmentDetails) => Promise<Receipt>;
  change: (token: Credential, id: string, version: number, input: AssignmentChange) => Promise<Receipt>;
};
type JsonObject = Record<string, unknown>;
const maxBodyBytes = 4096;
const collectionPath = "/student/progress/assignments";
const grovePath = "/student/progress/grove";

class RequestError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

function fail(status: number, code: string): never {
  throw new RequestError(status, code);
}

function exactlyFields(value: JsonObject, fields: string[]) {
  if (Object.keys(value).some((field) => !fields.includes(field))) fail(400, "INVALID_INPUT");
}

async function readBody(req: IncomingMessage): Promise<JsonObject> {
  const type = req.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase();
  if (type !== "application/json") fail(415, "JSON_REQUIRED");
  const length = req.headers["content-length"];
  if (length !== undefined && Number(length) > maxBodyBytes) fail(413, "BODY_TOO_LARGE");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > maxBodyBytes) fail(413, "BODY_TOO_LARGE");
    chunks.push(bytes);
  }
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size)));
  } catch {
    fail(400, "INVALID_JSON");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(400, "INVALID_INPUT");
  return value as JsonObject;
}

function details({ title, subject = "", due = null }: JsonObject): AssignmentDetails {
  if (typeof title !== "string" || typeof subject !== "string" ||
      (due !== null && typeof due !== "string")) fail(400, "INVALID_INPUT");
  return { title, subject, due };
}

function changeFrom(body: JsonObject): AssignmentChange {
  switch (body.type) {
    case "edit":
      exactlyFields(body, ["expectedVersion", "type", "title", "subject", "due"]);
      return { type: "edit", details: details(body) };
    case "setCompleted":
      exactlyFields(body, ["expectedVersion", "type", "completed"]);
      if (typeof body.completed !== "boolean") fail(400, "INVALID_INPUT");
      return { type: "setCompleted", completed: body.completed };
    case "delete":
    case "restore":
      exactlyFields(body, ["expectedVersion", "type"]);
      return { type: body.type };
    default:
      return fail(400, "INVALID_INPUT");
  }
}

function bearer(req: IncomingMessage): string {
  const headers = req.headersDistinct.authorization;
  if (headers?.length !== 1) fail(401, "UNAUTHENTICATED");
  const token = /^Bearer ([A-Za-z0-9_.-]{1,8192})$/i.exec(headers[0])?.[1];
  if (!token) fail(401, "UNAUTHENTICATED");
  return token;
}

const assignmentErrors = {
  INVALID_INPUT: [400, "INVALID_INPUT"],
  FORBIDDEN: [401, "UNAUTHENTICATED"],
  NOT_FOUND: [404, "NOT_FOUND"],
  CONFLICT: [409, "CONFLICT"],
} as const;

// Private transport prototype only. Do not mount this in the legacy/public app.
export function createFixtureWriteHandler(progress: Progress<string>) {
  return createProgressWriteHandler(progress, bearer, true);
}

/** Reuse the exact validated request contract with a distinct server-side credential boundary. */
export function createProgressWriteHandler<Credential>(
  progress: Progress<Credential>,
  credential: (req: IncomingMessage) => Credential,
  bearerChallenge = false,
) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    function send(status: number, data: object) {
      if (status === 401 && bearerChallenge) res.setHeader("WWW-Authenticate", "Bearer");
      res.writeHead(status).end(JSON.stringify(data));
    }
    try {
      const url = req.url ?? "";
      const item = new RegExp(`^${collectionPath}/([A-Za-z0-9_-]{1,64})$`).exec(url);
      const grove = url === grovePath ? progress.grove : undefined;
      if (url !== collectionPath && !item && !grove) fail(404, "NOT_FOUND");
      const token = credential(req);
      if (grove && req.method === "GET") {
        send(200, await grove.read(token));
      } else if (grove && req.method === "PATCH") {
        const body = await readBody(req);
        exactlyFields(body, ["expectedVersion", "slot", "plot"]);
        const { expectedVersion, slot, plot } = body;
        if (typeof expectedVersion !== "number" || typeof slot !== "number" || typeof plot !== "number") {
          fail(400, "INVALID_INPUT");
        }
        send(200, await grove.move(token, { expectedVersion, slot, plot }));
      } else if (url === collectionPath && req.method === "GET") {
        send(200, await progress.list(token));
      } else if (url === collectionPath && req.method === "POST") {
        const body = await readBody(req);
        exactlyFields(body, ["id", "title", "subject", "due"]);
        if (typeof body.id !== "string") fail(400, "INVALID_INPUT");
        send(201, await progress.create(token, body.id, details(body)));
      } else if (item && req.method === "PATCH") {
        const body = await readBody(req);
        if (typeof body.expectedVersion !== "number") fail(400, "INVALID_INPUT");
        send(200, await progress.change(token, item[1], body.expectedVersion, changeFrom(body)));
      } else {
        res.setHeader("Allow", grove ? "GET, PATCH" : item ? "PATCH" : "GET, POST");
        fail(405, "METHOD_NOT_ALLOWED");
      }
    } catch (error) {
      if (error instanceof RequestError) return send(error.status, { code: error.code });
      if (error instanceof AssignmentError) {
        const [status, code] = assignmentErrors[error.code];
        return send(status, { code });
      }
      send(503, { code: "UNAVAILABLE" });
    }
  };
}
