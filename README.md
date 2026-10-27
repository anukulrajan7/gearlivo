# Gearlivo

**AI rental operations platform for independent laptop & IT-equipment rental businesses (India-first, B2B).**

Gearlivo helps independent laptop rental operators run each device from booking to return — including approvals, service, vendors, evidence and money — through one simple action-oriented system, with AI handling routine interpretation and follow-up instead of replacing operational controls.

> Status: **pre-build**. Product direction and architecture are set. Demand and pricing are not yet validated. "Gearlivo" is a provisional working name.

## Stack

Hono · PostgreSQL (self-hosted) · PowerSync · React 19 · React Native CLI · Valkey · Cloudflare R2 · Better Auth · pg-boss · Resend · Turborepo

See [TECH-STACK.md](docs/architecture/TECH-STACK.md) for the stack, and [ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md) for the full design.

## The five questions an operator should answer in one place

1. What equipment do we own?
2. Who has it?
3. What must happen next?
4. What changed?
5. What must be collected or reconciled?

## Core ideas

- **Serialized assets, not counts.** Every laptop is one unit with a serial, accessories, condition and custody history.
- **Smart Actions, not tickets.** Typed operations — `DELIVER`, `COLLECT`, `RETURN`, `INSPECT`, `REPAIR`, `REPLACE`, `EXTEND` — with a fixed lifecycle, approval and required evidence.
- **Append-only evidence.** Every custody change records actor, time, serial, accessories and proof.
- **AI proposes, humans commit.** AI parses intake and suggests actions; it never charges money, books inventory or assigns damage.
- **No app for outsiders.** Customers and vendors use scoped, expiring, revocable secure links.

## Repository layout

```
docs/
  product/
    PRD.md            Product strategy & detailed PRD (source of truth for scope)
    source/           Original .docx
    scope-and-guardrails.md  Who we serve, employer non-overlap rules, platform direction
  specs/
    README.md         Spec index + gate (no code before a spec is Approved)
    <feature>/spec.md EARS requirements + Given/When/Then tests
  architecture/
    ARCHITECTURE.md   Full system design
    TECH-STACK.md     Stack at a glance, with reasons and rejected options
    README.md         Architecture decision log — what's decided, what's open
    adr/              Architecture Decision Records (one file per decision)
AGENTS.md             Rules for AI coding agents working in this repo
```

## Docs

- [Product PRD](docs/product/PRD.md)
- [Scope & guardrails](docs/product/scope-and-guardrails.md)
- [Specs](docs/specs/README.md)
- [Architecture](docs/architecture/ARCHITECTURE.md)
- [Tech stack](docs/architecture/TECH-STACK.md)
- [Architecture decisions](docs/architecture/README.md)
- [ADR template](docs/architecture/adr/0000-template.md)

## License

Proprietary — all rights reserved. Private repository.
