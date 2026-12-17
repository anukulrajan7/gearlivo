# syntax=docker/dockerfile:1.7
# Build context is the repo root:
#   docker build -f apps/api/Dockerfile --target api .
#   docker build -f apps/api/Dockerfile --target migrator .
#
# Targets
#   api       the esbuild bundle apps/api/dist/server.js, run by the non-root `node` user.
#   migrator  packages/db with its SQL files and tsx; one-shot `pnpm --filter @gearlivo/db migrate`.
#
# Node follows .nvmrc and pnpm follows package.json#packageManager. Change them there first.

ARG NODE_IMAGE=node:24.15-alpine

FROM ${NODE_IMAGE} AS workspace
ENV CI=true
RUN npm install --global pnpm@12.11.2
WORKDIR /repo
COPY . .
# Root (tsx, turbo), the API and the db package with their dependencies. tests/* stay out.
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter gearlivo --filter "@gearlivo/api..." --filter "@gearlivo/db..."

FROM workspace AS build
RUN pnpm --filter "@gearlivo/api..." run build

FROM ${NODE_IMAGE} AS api
ENV NODE_ENV=production
WORKDIR /app
# package.json keeps "type": "module" so Node runs the ESM bundle.
COPY --from=build --chown=node:node /repo/apps/api/package.json ./package.json
COPY --from=build --chown=node:node /repo/apps/api/dist/server.js ./server.js
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "server.js"]

FROM workspace AS migrator
ENV NODE_ENV=production
USER node
WORKDIR /repo/packages/db
# tsx straight from the root bin: `pnpm run` would first try to re-sync node_modules, which the
# filtered install above makes it think are stale, and that fails as the non-root user.
CMD ["/repo/node_modules/.bin/tsx", "src/cli/migrate.ts"]
