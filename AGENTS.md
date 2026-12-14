# Forestask agent guide

## Workspace

- `apps/vite` is the current React/TypeScript PWA and browser-only student demo. `apps/client` is the legacy CRA frontend; preserve its existing public routes and assets until the [retirement checklist](docs/legacy-retirement.md) is met. `apps/server` contains the legacy server boundary and student-progress domain.
- Use Node 22 and the root `pnpm-lock.yaml`; do not create per-app lockfiles. Run `corepack pnpm@8.15.9 install --frozen-lockfile` at the root. When invoking Turbo, ensure `pnpm --version` resolves to 8.15.9 in PATH as shown in [.github/workflows/ci.yml](.github/workflows/ci.yml).
- Shared tooling lives in [packages/](packages/README.md). Keep resolution, aliases, and application-specific rules in the consuming workspace.
- Keep migration slices aligned with the [roadmap](ROADMAP.md). Follow the generic [frontend guide](https://github.com/tverderesi/arch_docs/blob/main/frontend-architecture.md) and [backend guide](https://github.com/tverderesi/arch_docs/blob/main/backend-architecture.md) for changed features. Adopt strict TS, isolated domain rules, validated service boundaries, thin UI, and the existing package manager on the current branch. Add UI keys in English, Brazilian Portuguese and Spanish together once the feature's localization boundary exists; don't manually add mismatched catalogs.

## Checks

```sh
corepack pnpm@8.15.9 --filter vite exec vitest run --maxWorkers=2
corepack pnpm@8.15.9 exec turbo run build --filter=vite --force
corepack pnpm@8.15.9 --filter florestarefa exec tsc --noEmit
CI=false corepack pnpm@8.15.9 exec turbo run build --filter=florestarefa --force
corepack pnpm@8.15.9 --filter forestask-server exec node --import tsx --test src/graphql/schema/smoke.test.ts src/publicApp.test.ts src/student-progress/assignments.test.ts
```

- Verify the original growing-tree animation, pause and reduced-motion behavior when changing the landing page. For student flows, test mobile viewport, assignment add/edit/complete/reopen/delete/undo, XP consistency, and account isolation as applicable.
- Keep the public sample demo, protected tests and real accounts distinct. Do not connect test traffic to production, restore the retired legacy account API, import demo data as student records or retire legacy deployments without the approved cutover. Use synthetic accounts and disposable storage for tests; see [student progress contract](docs/student-progress-contract.md).
