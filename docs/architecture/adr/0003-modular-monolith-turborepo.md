# ADR-0003: Modular monolith in a Turborepo

- **Status:** Accepted
- **Date:** 2026-10-22
- **PRD drivers:** §9.2 growth path ("without premature microservices"), solo-founder operability

## Context

One developer will build api, worker, web and mobile, and they share domain rules. Microservices would multiply deploys, network failure modes and data-consistency problems without any scale need.

## Options considered

- **A. Modular monolith in a Turborepo (pnpm).** One API deployable, modules enforced by lint rules and Postgres schemas, shared packages. Cached builds.
- **B. Microservices.** Independent scaling we don't need; distributed transactions across invariants we must keep atomic.
- **C. Nx monorepo.** Capable, but heavier configuration than needed.

## Decision

**A.** Layout and dependency rules are in [ARCHITECTURE §3](../ARCHITECTURE.md#3-monorepo-turborepo--pnpm). `packages/domain` has zero framework imports.

## Consequences

- **Easier:** atomic transactions across modules, one deploy, shared types.
- **Harder:** module boundaries need discipline (lint + review).
- **Revisit when:** a single module has a clearly different scaling or availability profile, for example AI voice (P1).
