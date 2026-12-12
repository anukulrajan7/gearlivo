# client-sync tests: How it works

Node tests that run the SDK core with a test-only `@powersync/node` adapter against the real stack (API, Postgres 17, PowerSync, Valkey, Mailpit in Docker).

State of this package: skeleton with one placeholder test (client slice 1, task T0). The real tests come in T9: envelope and hash (CMT-001), replica timing (CMD-014), the offline queue with a 503 proxy (CMT-018), sync leaks and role downgrade (CMT-027, 028), credential not in the DB (CMT-055), and query timing on 5,000 units (CTT-029, 033).

This folder is not a dependency-cruiser root (`apps` and `packages` are), so the test-only `@powersync/node` adapter may live here.

Run it: `pnpm --filter @gearlivo/client-sync-tests test`.
