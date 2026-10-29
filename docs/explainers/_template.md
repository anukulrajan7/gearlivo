# <Feature name>: how it works

- **Status:** Draft | Current
- **Last updated:** YYYY-MM-DD (update with every behaviour change, STD-DOC-09)
- **Owner area:** <package or app>

Copy this file to `docs/explainers/<feature>.md`. Replace every guidance line (in italics) with real content. Keep sentences short and define each jargon term once (STD-DOC-11). Standard: [`../standards/human-docs.md`](../standards/human-docs.md).

## 1. What it does, in simple English

*Two to five sentences. Start with an everyday analogy (and where it breaks down), then say what the user gets. Example: "Reserving a laptop is like putting a hold on a library book. Unlike a library, two staff can try at the same time, so the database decides who wins."*

## 2. Requirement IDs

*List every ID this feature covers. These must match the test names.*

| ID | One-line meaning | Test file |
|---|---|---|
| CMD-000 | <plain-English summary> | `<path>.test.ts` |

## 3. The step-by-step flow

*Screen → SDK → API → DB → outbox. Name the real file for each step. Use a numbered list or a Mermaid sequence diagram. Write "n/a" and a reason for any layer that does not apply.*

1. **Screen:** `<file>`: what the user does.
2. **SDK:** `<file>`: which hook is called; where the `command_id` is made.
3. **API:** `<file>`: `can()`, then validate, then transaction.
4. **DB:** `<migration or file>`: rules and writes inside one transaction (`SET LOCAL app.org_id`).
5. **Outbox:** `<file>`: what event is stored, and what job sends it.

## 4. Where the data lives

*Tables, key columns, and the RLS policy for each. Say if a table is append-only.*

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `<table>` | <plain English> | `<policy name>`: scoped by `org_id` | yes / no |

## 5. Known failure modes

*One row per known problem. Add a row for every bug fix (STD-DOC-05).*

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| <what the user or log shows> | <root cause in one sentence> | `<file or table>` | `request_id`, `org_id`, `command_id` |

## 6. How to debug it locally

*Copy-paste commands: start the services, run this feature's tests, find a request by `request_id`, and an example log line.*

```sh
<command>
```

## 7. Official docs used

*For each library API used: name, version, link, and the key facts you relied on. Fetch the official docs first; do not guess (STD-DOC-07). Mark unconfirmed facts **[unverified]**.*

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| <name> | <x.y.z> | <official URL> | <fact 1; fact 2> |
