import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { createRequire } from "node:module";

const { startProgressFixture } = createRequire(import.meta.url)("../../server/src/student-progress-storage/browser-fixture.ts") as
  typeof import("../../server/src/student-progress-storage/browser-fixture");

const fixture = await startProgressFixture(process.env.FORESTASK_TEST_MONGO_PORT);
try {
  const vite = await createServer({
    root: fileURLToPath(new URL("../", import.meta.url)),
    server: { host: "127.0.0.1", port: 37180, strictPort: true, open: false },
    plugins: [{
      name: "local-private-progress-fixture",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (!req.url?.startsWith("/student/progress/assignments")) return next();
          void fixture.handler(req, res).catch(next);
        });
      },
    }],
  });
  const stop = async () => {
    await vite.close();
    await fixture.close();
    process.exit(0);
  };
  process.once("SIGINT", () => void stop());
  process.once("SIGTERM", () => void stop());
  await vite.listen();
  // Only the test process consumes these generated, short-lived fixture tokens.
  console.log("FORESTASK_FIXTURE_READY " + JSON.stringify(fixture.tokens));
} catch (error) {
  await fixture.close();
  throw error;
}
