# infra: How it works

Local services for development: Postgres 17 (`wal_level=logical`), Valkey 8, PowerSync 1.29.1 and Mailpit (dev and e2e mail sink, SMTP 11025, inbox 18025; never in `deploy/`).

- `docker-compose.yml` binds every port to 127.0.0.1 (Postgres 15432, Valkey 16379, PowerSync 18080).
- `powersync/powersync.yaml` points PowerSync at `packages/db/sync/sync-config.yaml` (mount it at `/config/sync-config.yaml`) and at the API's `/auth/jwks`. The sync-leak tests start the same image with an inline test key.
- `powersync.yaml` sets `sslmode: disable` for local dev only. It must not ship; staging and production need TLS.
- Passwords come from `.env` (copy `.env.example`). Never commit real values.

Production (one Mumbai VPS, ADR-0011 Amendment 1): [`deploy/`](deploy/README.md). It has its own compose file, Caddy in front, TLS to Postgres and `TRUST_PROXY=true`; this file stays local-only.

Run: `docker compose -f infra/docker-compose.yml --env-file .env up -d postgres valkey`.
Then, as a superuser, run `MIGRATOR_DATABASE_URL=... pnpm --filter @gearlivo/db migrate` and set passwords on `app_user` and `powersync_repl` outside migrations.
