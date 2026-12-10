# @gearlivo/contracts: How it works

Shared wire types between server and clients. zod lives here, not in domain.

- `registry.ts`: every command type is classified by path kind (`online-only`, `offline-capable`, ...). `classifyCommands` fails to compile if a command type has no kind or has an extra one (CMT-004).

Run its tests: `pnpm --filter @gearlivo/contracts test`.
