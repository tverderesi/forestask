import { createServer } from "node:http";

// The legacy account API has no verified session boundary and must not be
// mounted. This public service deliberately has no database dependency.
export function createPublicServer() {
  return createServer((req, res) => {
    const path = req.url?.split("?", 1)[0].toLowerCase();
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");

    if (path === "/graphql" || path?.startsWith("/graphql/")) {
      res.writeHead(410).end("The legacy account API is unavailable.\n");
      return;
    }

    if (path !== "/" && path !== "/healthz") {
      res.writeHead(404).end("Not found.\n");
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" }).end("Method not allowed.\n");
      return;
    }

    res.writeHead(200).end(path === "/" ? "Server is running." : "ok\n");
  });
}
