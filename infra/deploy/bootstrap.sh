#!/usr/bin/env sh
# First deploy on the VPS, from infra/deploy/. Safe to run again: every step is idempotent.
#   1. start Postgres (with its TLS certificate) and Valkey
#   2. run the migrations as the superuser (0001 creates the roles)
#   3. give app_user and powersync_repl their login passwords, create the PowerSync storage database
#   4. start everything else (api-1, api-2, powersync, caddy)
set -eu
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "infra/deploy/.env is missing: copy .env.example and fill every value" >&2
  exit 1
fi
# Only the two passwords below are read here; compose reads .env on its own.
APP_USER_PASSWORD=$(grep -E '^APP_USER_PASSWORD=' .env | cut -d= -f2-)
POWERSYNC_REPL_PASSWORD=$(grep -E '^POWERSYNC_REPL_PASSWORD=' .env | cut -d= -f2-)
if [ -z "$APP_USER_PASSWORD" ] || [ -z "$POWERSYNC_REPL_PASSWORD" ]; then
  echo "APP_USER_PASSWORD and POWERSYNC_REPL_PASSWORD must be set in .env" >&2
  exit 1
fi
# Compose strips quotes and expands $ in .env, and the passwords also sit inside connection URIs,
# so only letters and digits are accepted (openssl rand -hex 32 qualifies). Otherwise the role
# password and the one in DATABASE_URL could differ.
for value in "$APP_USER_PASSWORD" "$POWERSYNC_REPL_PASSWORD"; do
  case "$value" in
    *[!A-Za-z0-9]*) echo "APP_USER_PASSWORD and POWERSYNC_REPL_PASSWORD must contain only letters and digits" >&2; exit 1 ;;
  esac
done

compose() { docker compose --env-file .env "$@"; }
psql() { compose exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d gearlivo "$@"; }
# psql expands :'var' only in SQL read from stdin, never in -c, and quotes it itself,
# so a password with quotes or spaces is safe.
set_password() { printf "ALTER ROLE %s LOGIN PASSWORD :'pw';\n" "$1" | psql -q -v pw="$2"; }

echo "1/4 postgres + valkey"
compose up -d --wait postgres valkey

echo "2/4 migrations"
compose run --rm migrator

echo "3/4 role passwords and the PowerSync storage database"
set_password app_user "$APP_USER_PASSWORD"
set_password powersync_repl "$POWERSYNC_REPL_PASSWORD"
if [ "$(psql -tAc "SELECT 1 FROM pg_database WHERE datname = 'gearlivo_powersync'")" != "1" ]; then
  psql -q -c "CREATE DATABASE gearlivo_powersync OWNER powersync_repl"
fi

# PowerSync verifies the Postgres certificate but takes the CA as PEM text in its config, not as a file.
# Write the certificate pg-certs-init made into .env.powersync (the powersync service's env_file) as one
# double-quoted line; compose expands \n. .env itself is never rewritten.
cacert=$(compose exec -T postgres cat /certs/server.crt | awk '{ printf "%s\\n", $0 }')
umask 077
printf 'PS_PG_CACERT="%s"\n' "$cacert" > .env.powersync

echo "4/4 api, powersync, caddy"
compose up -d --wait
compose ps
