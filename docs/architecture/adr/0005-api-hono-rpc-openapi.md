# ADR-0005: Hono + Hono RPC + zod-openapi

- **Status:** Accepted
- **Date:** 2026-10-22
- **PRD drivers:** CFG-03 (future public API), AI tool schemas (§6), external link endpoints (CUS-04, VND-03)

## Context

Reads come from PowerSync (ADR-0004), so the API is mostly **commands**: about 30–40 endpoints, plus link endpoints and webhooks. Clients are TypeScript (web + RN) in the same monorepo.

## Options considered

| | Hono RPC + zod-openapi | tRPC | oRPC | Express |
|---|---|---|---|---|
| End-to-end types | ✅ | ✅ | ✅ | ❌ |
| Routers to maintain | 1 | 2 (tRPC inside Hono) | 2 | 1 |
| Native HTTP semantics (409, headers) | ✅ | Mapped | ✅ | ✅ |
| OpenAPI from the same schemas | ✅ | ❌ (add-on effectively unmaintained) | ✅ | Manual |
| Links and webhooks on the same router | ✅ | Needs separate REST | ✅ | ✅ |

## Decision

**Hono on Node**, with routes defined via `@hono/zod-openapi` from `packages/contracts`. Clients use Hono RPC (`hc`). **Express is not used.**

- Errors are RFC 9457 problem+json with stable codes.
- Every route uses the `/v1` prefix.
- Route types are split per module to keep IDE type-checking fast.

## Consequences

- **Easier:** one zod schema drives validation, client types, OpenAPI and AI tool definitions.
- **Harder:** Hono RPC type inference can slow the IDE at scale. Mitigated by splitting route types per module.
- **Revisit when:** a non-TS client needs a generated SDK. Generate it from the OpenAPI document.
