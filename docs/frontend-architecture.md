# React frontend architecture

Organize by feature. Keep domain decisions independent of rendering, validate
external data at the boundary, and use thin components that display state rather
than inventing it. This guide is independent of the host framework and deployment.

## Layers and allowed dependencies

A layer can depend on the layers it uses below it, never the reverse.

| Layer | Owns | Direct dependencies |
| --- | --- | --- |
| Entities | Runtime schemas, inferred types, invariants, transformations | Shared schemas and pure library helpers |
| Services | Stateless operations against a single API boundary | Entities and the shared HTTP adapter |
| Hooks | Queries, mutations, form state, and lifecycle orchestration | Services, entities and library adapters |
| Context | One feature interface composed from its hooks | Hooks, entity types and Context helpers |
| Components | Feature-aware controls, rendering and event wiring | Their own Context, entity types and shared UI |
| Pages | Providers and declarative loading/error/success composition | Components, Context and shared UI |
| Routes | URL mapping, outer providers and error boundaries | Public page entries and routing infrastructure |

For example, a reading-list feature can use `entities/book.ts`, `service.ts`,
`hooks/use-list-query.ts`, `store.tsx`, `components/book-row.tsx`,
`pages/ReadingListPage.tsx`, and a small route entry. Start with the layers you
actually need; don't introduce wrapper files with no responsibility.

## Rules

- Use strict TypeScript and infer boundary types from Zod schemas. Parse external
  responses before they reach a UI. Put domain validation and derived rules in
  entities or pure domain functions, not in components.
- Each service uses the shared transport, owns no UI or persistent state, and
  returns a documented typed result or error. Keep client configuration out of
  features. Use TanStack Query for asynchronous server state and React Hook Form
  for substantial forms; don't maintain two caches for the same data.
- Keep pure transformations separate from React lifecycle code. Context composes
  hooks, not raw services, and isn't another cache. Components read their own
  Context and use shared primitives; pages mount providers instead of drilling
  their data. Compose independent features at an outer boundary; don't import
  one feature's internals into another.
- Centralize user-facing translation keys with i18next and react-i18next.
  Keep general strings in global locale catalogs; shared UI primitives may
  colocate their own namespace. Use English, Brazilian Portuguese, and Spanish.
  Use locale-aware dates and numbers, and test translated validation and
  accessible names. Preserve intentionally authored content in its language.
- Use snake_case for feature folder names, PascalCase for TSX pages, and
  kebab-case for other files. Keep module exports narrow and names descriptive.
- Test data validation, service contracts, real hook/state transitions and
  meaningful UI workflows. Prefer colocated tests; don't test that a library
  behaves as documented. Preserve current routes and outputs while migrating a
  feature; refactor one tested slice at a time.
