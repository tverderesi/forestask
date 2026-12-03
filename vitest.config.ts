import { defineConfig } from "vitest/config";

export default defineConfig({
  // The GraphQL smoke test uses node:test and runs separately in CI.
  test: { projects: ["apps/vite/vite.config.ts"] },
});
