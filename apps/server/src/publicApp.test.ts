import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createPublicServer } from "./publicApp";

test("the public server is healthy and never dispatches requests to the legacy account API", async (t) => {
  const server = createPublicServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address();
  assert.ok(address && typeof address === "object");
  const origin = `http://127.0.0.1:${address.port}`;

  for (const path of ["/", "/healthz"]) {
    const healthy = await fetch(origin + path);
    assert.equal(healthy.status, 200);
    assert.equal(await healthy.text(), path === "/" ? "Server is running." : "ok\n");
  }
  const head = await fetch(origin + "/healthz", { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");

  for (const method of ["GET", "POST", "OPTIONS"]) {
    const unavailable = await fetch(origin + "/graphql", { method });
    assert.equal(unavailable.status, 410);
    assert.equal(unavailable.headers.get("cache-control"), "no-store");
    assert.equal(await unavailable.text(), "The legacy account API is unavailable.\n");
  }

  const nested = await fetch(origin + "/graphql/anything");
  assert.equal(nested.status, 410);
  await nested.text();
  for (const path of ["/not-a-route", "/student/progress/assignments", "/teacher", "/admin"]) {
    const notFound = await fetch(origin + path);
    assert.equal(notFound.status, 404);
    await notFound.text();
  }
  const methodNotAllowed = await fetch(origin + "/healthz", { method: "POST" });
  assert.equal(methodNotAllowed.status, 405);
  await methodNotAllowed.text();
});
