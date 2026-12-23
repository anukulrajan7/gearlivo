# @gearlivo/domain: How it works

Pure business rules. It imports nothing outside itself: no framework, no `node:*`, no clock or randomness of its own. Think of it as the rule book: the server and both apps read the same pages, so they can never disagree.

- `Result`, `ok`, `err`: expected outcomes are returned, not thrown (STD-TS-05).
- `Clock`, `IdGenerator`, `RandomSource`: ports that callers inject, so tests are deterministic.

## Rules in this package

| File | Rule | Requirement |
|---|---|---|
| `permission-matrix.ts`, `can.ts` | Appendix A role x key table. `can(role, key, ctx?)` is the only permission check. A `scoped` cell is false until the caller proves its attribute rule in `ctx.satisfied`; `pricePolicy.manage` reads `ctx.orgSettings` instead. Platform operator keys sit in a separate table (`platformCan`). | WSP-019, WSP-064, WSP-065 |
| `lifecycle-gate.ts` | Gate class x org state table; `evaluateGate` gives `ORG_LIFECYCLE_BLOCKED`; `checkGateRegistry` fails a command with no class. | WSP-038..041 |
| `asset-state.ts` | The one CAT-018 transition table: `transitionAsset(from, to)`; `foundTarget` for mark-found. | CAT-017, 018, 024 |
| `serial.ts` | `normalizeSerial`: NFKC, uppercase, no spaces or dashes, 3 to 64 characters. | CAT-009 |
| `public-code.ts` | 10-character Crockford `public_code` from an injected `RandomSource`. | CAT-010 |
| `business-id.ts` | `GL-000123` format and parse. | CAT-008 |
| `spec-attributes.ts`, `asset-fields.ts` | Spec attribute, date and paise validators with per-field errors. | CAT-003, 015 |
| `label.ts` | QR text and label model; picks fields one by one so a serial can never leak. | CAT-026 |
| `solo-owner.ts` | One predicate for the solo-owner exception, plus `decideApproval`. | WSP-024, 053..055 |
| `notice-rules.ts` | Delivery status rank, locale order, opt-out check, return reminder days, send-by and retry backoff. Times are passed in. | NTF-005, 011, 017, 024, 033, 037 |
| `canonical-json.ts`, `sha256.ts`, `payload-hash.ts` | Key-sorted JSON and a pure-JS SHA-256. `payloadHash` is the idempotency hash. | CMD-001, CMD-010, CMD-011 |

```
payload -> canonicalJson (sorted keys) -> UTF-8 -> sha256Hex -> payload_hash
role + key + ctx -> can() -> yes / no / scoped (needs ctx proof)
```

Run its tests: `pnpm --filter @gearlivo/domain test`. A property test checks the pure-JS SHA-256 against `node:crypto` on random JSON; it is the only file allowed to import `node:crypto`.
