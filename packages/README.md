# Shared workspace tooling

- `@repo/typescript-config/base.json` holds common type-checking invariants. CRA and the
  server retain their current targets, module formats and aliases locally.
  `react-vite.json` adds the browser/bundler profile used by the Vite app.
- `@repo/eslint-config/react-vite.cjs` holds the existing Vite React rules.
  The plugin versions match the current lockfile. Keep Vite's ESLint runner and
  matching plugins available in the consuming app for ESLint 8 resolution.
  CRA continues to use its own React App rules.

Both are private, development-only workspace packages. Neither includes app
features or runtime dependencies, and both use the root frozen pnpm lockfile.
