# @gearlivo/sync-leak-tests: How it works

Real PowerSync clients against the real service, to prove that no device receives a row it must not have.

Analogy: a mystery shopper who walks into every shop with each kind of badge, then empties their pockets and bag on the table.

```
globalSetup: Postgres 17 (wal_level=logical) + migrations + two seeded orgs
          -> PowerSync service 1.29.1 (config from packages/db/sync/sync-config.yaml, test public key inline)
test: sign a token (org_id, role) -> @powersync/node device -> count rows, read tables, scan the SQLite file and its WAL
```

- `src/stack.ts`: starts the containers once per run (one PowerSync container for all files).
- `src/fixtures.ts`: two orgs with distinct marker strings and purchase costs.
- `src/device.ts`: token signing and a device with a temporary SQLite file.
- `test/role-scopes.test.ts`: four roles times two orgs, cost, team list (owner full, operations without emails) and org row.
- `test/tokens-and-scope.test.ts`: wrong-key, expired and claim-less tokens, widening attempts, role change and removal, scan positive control.

Run (Docker must be running): `pnpm --filter @gearlivo/sync-leak-tests test`. Details: `docs/explainers/sync-streams.md`.
