/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// Use only on the protected Vercel preview of the student work branch.
const studentPreview = process.env.VERCEL_ENV === "preview" &&
  process.env.VERCEL_GIT_COMMIT_REF === "roadmap/student-identity-boundary";

export default defineConfig({
  plugins: [react()],
  build: {
    ...(studentPreview && { rollupOptions: { input: {
      demo: fileURLToPath(new URL("./index.html", import.meta.url)),
      studentPreview: fileURLToPath(new URL("./student-preview.html", import.meta.url)),
    } } }),
    // Preserve the browser targets used by Vite 6 rather than raising the floor.
    target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"],
  },
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    globals: true,
    environment: "jsdom",
    setupFiles: [fileURLToPath(new URL("./src/test/setup.ts", import.meta.url))],
  },
});
