# @gearlivo/api: How it works

The Hono HTTP server.

- `src/env.ts`: zod-validated environment. Bad values are named, never echoed. Keep `.env.example` in sync.
- `src/app.ts`: `createApp()` builds the app: `/health`, a problem+json 404 and the error handler.
- `src/problem.ts`: the `onError` handler. Every error becomes RFC 9457 `application/problem+json` with `code` and `request_id`. Unknown errors are logged and answered as a generic 500 with no internals.
- `src/server.ts`: reads env and serves `createApp()` with `@hono/node-server`.

Run: `pnpm --filter @gearlivo/api dev`. Tests: `pnpm --filter @gearlivo/api test`.
