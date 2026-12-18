# infra/deploy: How it works

The production stack for the one Mumbai VPS from [ADR-0011](../../docs/architecture/adr/0011-hosting-and-operations.md) Amendment 1 (founder decision H-27). Everything runs in Docker Compose on one host with a memory limit per container. Only Caddy is exposed.

```
internet ──443──> caddy ──┬──> api-1:3000 ─┐
                          ├──> api-2:3000 ─┼──> postgres:5432 (TLS)   valkey:6379
                          └──> powersync:8080 ──> postgres (replication + storage db)
                                     worker ──> postgres:5432 (TLS, direct)   no published port
```

| File | Does |
|---|---|
| `docker-compose.yml` | The stack: `caddy`, `api-1`, `api-2`, `worker`, `valkey`, `postgres`, `powersync`, the one-shot `pg-certs-init`, and `migrator` behind the `tools` profile |
| `Caddyfile` | TLS by ACME, security headers, the web app from `apps/web/dist` (`DOMAIN_APP`: `/l` and `/l/*` serve `link.html` with `no-store`, everything else falls back to `index.html`), round-robin over the two API containers with `/health` checks, unbuffered proxy to PowerSync |
| `powersync.yaml` | PowerSync config; all values come from `PS_*` variables that compose sets |
| `.env.example` | Every variable the stack needs. Copy to `.env` on the host and fill it; never commit it |
| `.env.powersync` | Written by `bootstrap.sh` (mode 600): `PS_PG_CACERT`, the Postgres certificate PowerSync verifies. Gitignored |
| `bootstrap.sh` | First deploy: start Postgres and Valkey, migrate, set role passwords, create the PowerSync storage database, write `.env.powersync`, start the rest |
| `../../apps/api/Dockerfile` | Targets `api` (the esbuild bundle, non-root) and `migrator` (packages/db + tsx) |

## First deploy

1. A VPS with Docker Engine and Compose v2 (2.24 or newer, for `env_file: required: false`), ports 80 and 443 open, nothing else exposed.
2. DNS: `DOMAIN_API`, `DOMAIN_SYNC` and `DOMAIN_APP` point at the VPS as **A records only**. Caddy needs that to get certificates. Publish AAAA records only after turning on `"ip6tables": true` in `/etc/docker/daemon.json`: without it Docker proxies IPv6 through its userland proxy and every IPv6 client reaches Caddy, and so the rate limiter (TEL-011), as one address.
3. Clone the repo on the host, `cp infra/deploy/.env.example infra/deploy/.env`, `chmod 600 infra/deploy/.env`, fill every value (`openssl rand -hex 32` for secrets; passwords letters and digits only).
4. Build the web app on the VPS before the first start: `pnpm --filter @gearlivo/web build` writes `apps/web/dist`, which Caddy mounts read-only at `/srv/web`. Rebuild it on each web release (no restart needed; Caddy reads files per request). SHL-035: without this the recipient link `https://$DOMAIN_APP/l/<token>` has nothing to serve.
5. `infra/deploy/bootstrap.sh`. It is idempotent; run it again after a failure.
6. Check: `curl https://$DOMAIN_API/health` answers `{"status":"ok"}`; `docker compose ps` shows every service healthy.

## Later deploys

```sh
cd infra/deploy
git pull
sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$(git rev-parse --short HEAD)/" .env  # 1. pin the tag in .env so build and up agree
docker compose --env-file .env --profile tools build                      # 2. api-1 (shared by api-2) and migrator
docker compose --env-file .env run --rm migrator                          # 3. migrations first (expand phase, STD-DB-30)
docker compose --env-file .env up -d --no-deps --wait api-1               # 4. one API at a time: Caddy routes to the other meanwhile
docker compose --env-file .env up -d --no-deps --wait api-2
docker compose --env-file .env up -d                                      # 5. anything else that changed
```

Step 2 needs `--profile tools`: `migrator` sits behind that profile, so a plain `build` would leave the old migrator image in place and step 3 would report "No new migrations" against a stale schema.

## Decisions baked in

- **Trusted proxy.** Caddy strips any `x-forwarded-for` a client sends and writes the real address, so the API runs with `TRUST_PROXY=true` and `TRUST_PROXY_HOPS=1` ([client-ip.ts](../../apps/api/src/modules/identity/auth/client-ip.ts)). Behind Cloudflare set `TRUST_PROXY_HOPS=2` in `.env`.
- **`TRUST_PROXY` must stay `true` behind Caddy.** Without it the client address is unknown and every caller of the public invite preview shares one rate-limit bucket (the API logs a warning once and keeps failing closed).
- **Secrets stay apart.** The API containers get an explicit environment list: `app_user`'s password only. The superuser password reaches `migrator` and `bootstrap.sh`; the replication password reaches `powersync`. Nothing reads `.env` wholesale.
- **TLS to Postgres inside the host.** `pg-certs-init` writes a self-signed certificate (CN and SAN `postgres`, valid 10 years) into the `pg-certs` volume once. The API and the migrator connect with `sslmode=verify-full&sslrootcert=/certs/server.crt`. PowerSync allows only `verify-full`, `verify-ca` or `disable` and takes the CA as PEM text in its config, so `bootstrap.sh` writes the certificate into `.env.powersync` as `PS_PG_CACERT` and `powersync.yaml` reads it with `!env`. To rotate: `docker compose down powersync postgres`, `docker volume rm gearlivo-prod_pg-certs`, then `bootstrap.sh` again (it regenerates the certificate and `.env.powersync`). The local dev stack in `../docker-compose.yml` keeps `sslmode: disable`.
- **`POSTGRES_PASSWORD` is read once**, when the data volume is first created. Changing it later means `ALTER ROLE postgres PASSWORD ...` in psql and then the `.env` edit.
- **PowerSync config variables.** PowerSync resolves `!env` only as a whole value and only for names starting with `PS_`, so compose assembles `PS_REPL_URI`, `PS_STORAGE_URI`, `PS_JWKS_URI` and `PS_AUDIENCE` from `.env`.
- **Project name `gearlivo-prod`.** The dev stack is project `gearlivo`; different names keep their volumes apart if both ever run on one machine.
- **Memory limits** (8 GB host): Postgres 2 GB, each API 512 MB, PowerSync 512 MB, Valkey 256 MB (data cap 192 MB, `volatile-lru`: only keys with a TTL are evicted), Caddy 256 MB. Tune `shared_buffers` and friends in the `postgres` command once real load is known.
- **Logs** are JSON files capped at 7 × 20 MB per container so they cannot fill the disk.
- **Two API containers, not `replicas`.** Named services let Caddy health-check each one and let a deploy restart them one at a time. Only `api-1` carries the `build:`; `api-2` reuses the same tagged image (`pull_policy: never`).

## Proven on 2026-12-12 (local smoke run, throwaway `.env`, `*.localhost` domains)

`bootstrap.sh` from empty volumes: certificate written, migrations applied, passwords set, all services healthy. Through Caddy: `GET /health` 200 on both API containers (round robin), `POST /auth/code/request` 200, PowerSync liveness probe `{"ready":true}`. `pg_stat_ssl` showed `app_user` and `powersync_repl` on TLSv1.3; PowerSync activated its replication stream. Not proven: ACME with real domains, a real device syncing, memory limits under load.

## Deliberately not here yet

| Missing | Why | Where it is decided |
|---|---|---|
| PgBouncer | ADR-0011 lists it, but the plan records the pooler path as untested with `SET LOCAL` and advisory locks. Add it only after an integration test proves the command pipeline under transaction pooling | [slice-1 plan §5.9](../../docs/plans/2026-12-08-slice-1-server.md) |
| pgBackRest, WAL archiving to R2, restore drills | Needs the R2 credentials and the runbooks of platform-operations-and-trust, which is Draft | OPS-001…OPS-007 |
| `worker` container | No job runner exists yet; the outbox is written but not relayed (NTF-016) | ADR-0010, notifications spec (Draft) |
| Sentry, uptime checks, alerts, `/healthz` and `/readyz` | Observability requirements live in the Draft OPS spec; Caddy and Docker use the existing `/health` | OPS-018…OPS-021 |
| `hostssl`-only `pg_hba.conf` | Postgres still accepts plain connections on the internal network. Our clients all use TLS; tightening `pg_hba` is a one-line follow-up once a custom config is mounted | this file |
| Real email | `server.ts` logs a warning and captures sign-in mail in memory until the notifications spec is Approved | founder point 8 |
