# infra: How it works

Local services for development: Postgres 17 (`wal_level=logical`), Valkey 8 and PowerSync 1.29.1.

- `docker-compose.yml` binds every port to 127.0.0.1 (Postgres 15432, Valkey 16379, PowerSync 18080).
- `powersync/powersync.yaml` is a minimal placeholder. Sync Streams and token auth come with the sync task (T6). PowerSync is not started by any test.
- `powersync.yaml` sets `sslmode: disable` for local dev only. It must not ship; staging and production need TLS.
- Passwords come from `.env` (copy `.env.example`). Never commit real values.

Run: `docker compose -f infra/docker-compose.yml --env-file .env up -d postgres valkey`.
Then, as a superuser, run `MIGRATOR_DATABASE_URL=... pnpm --filter @gearlivo/db migrate` and set passwords on `app_user` and `powersync_repl` outside migrations.
