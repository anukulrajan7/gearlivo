#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
g() { docker compose exec -T garage /garage "$@"; }
for _ in $(seq 1 40); do g status >/dev/null 2>&1 && break; sleep 0.5; done
if g bucket info evidence >/dev/null 2>&1; then echo "garage already set up"; exit 0; fi
ID=$(g node id -q | cut -d@ -f1)
g layout assign -z dc1 -c 1G "$ID" >/dev/null
g layout apply --version 1 >/dev/null
g key import --yes -n spike GK000000000000000000000001 0000000000000000000000000000000000000000000000000000000000000002 >/dev/null
g bucket create evidence >/dev/null
g bucket allow --read --write --owner evidence --key spike >/dev/null
echo "garage ready"
