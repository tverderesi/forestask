# Backend architecture

Keep business behavior independent of HTTP, GraphQL, databases and providers.
Organize by feature, not by a global pile of controllers or repositories.
Preserve observable contracts while migrating existing code.

| Layer | Owns | Allowed dependencies |
| --- | --- | --- |
| Domain | Entities, value objects, invariants and domain errors | Pure language and common value types |
| Application | Use cases, transaction boundaries and narrow ports for storage, clock, mail and external integrations | Domain and application-owned ports |
| Infrastructure | Database/provider adapters, queries, mapping and durability | Application ports, domain types and external libraries |
| Delivery | Request parsing, principal verification and response/error mapping | Application entry points and transport libraries |
| Composition root | Configuration, validated environment, adapter wiring and start/stop | All layers, solely to connect them |

For a reading list, a delivery handler verifies the actor and validates a request.
An application use case decides which owned book can change, a domain rule checks
the transition, and an infrastructure adapter performs the scoped atomic write.
Tests can instantiate the same use case with an in-memory port. The domain never
sees a request, an ORM document or a status code.

## Rules

- Pass a verified actor, never trust an owner/role chosen by the caller. Enforce
  permissions in the use case and scope queries in the adapter. Keep public
  errors stable and never log secrets, authorization headers or record contents.
- Validate structural inputs at entry. Enforce domain invariants and state
  transitions independently. Map expected failures to safe public error codes
  at delivery; translate end-user wording at the UI boundary where possible.
- Put concurrency, idempotency and transaction ownership in the use case and
  implement atomicity in adapters. Keep narrow capability-specific ports, not
  generic wrappers that leak query language or all database methods.
- Compose dependencies once. Migrations, destructive operations, background
  workers and credential provisioning are separate deployment steps, not side
  effects of importing a module or starting a public endpoint.
- Test pure invariants, use-case authorization with fake ports, integration with
  a disposable database, HTTP/schema contracts, and retry/recovery cases.
  Characterize old behavior before extraction; deploy changes incrementally.
