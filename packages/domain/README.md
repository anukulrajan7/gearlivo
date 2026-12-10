# @gearlivo/domain: How it works

Pure business rules. It imports nothing outside itself: no framework, no `node:*`, no clock or randomness of its own.

- `Result`, `ok`, `err`: expected outcomes are returned, not thrown.
- `Clock`, `IdGenerator`, `RandomSource`: ports that callers inject, so tests are deterministic.
- `can()` and `payloadHash()`: stubs for now; T2 fills them in.

Run its tests: `pnpm --filter @gearlivo/domain test`.
