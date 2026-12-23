# @gearlivo/contracts: How it works

Shared wire types between server and clients. zod lives here, not in domain.

- `registry.ts`: every command type is classified by path kind (`online-only`, `offline-capable`, ...). `classifyCommands` fails to compile if a command type has no kind or has an extra one (CMT-004).

Run its tests: `pnpm --filter @gearlivo/contracts test`.

- `envelope.ts`: the command envelope (CMD-001), the batch request and response, all zod. Each batch item is parsed one by one by the server.
- `errors.ts`: the one error registry (code, HTTP status, title, copy key, retryable) and `problemFor`, which builds the RFC 9457 body. Codes are added to the spec section 5.2 first.
- `notices.ts`: the organization and platform notice catalogues, their send-by rules, and which types v1 sends (NTF-003, NTF-057).
- `registry.ts`: also `assertRegistry` (runtime twin of the type check) and `isPipelineKind`.
