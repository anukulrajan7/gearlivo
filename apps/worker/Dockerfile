# syntax=docker/dockerfile:1.7
# Build context is the repo root:
#   docker build -f apps/worker/Dockerfile --target worker .
#
# The worker is one esbuild bundle (apps/worker/dist/main.js) run by the non-root `node` user.
# Node follows .nvmrc and pnpm follows package.json#packageManager. Change them there first.

ARG NODE_IMAGE=node:24.15-alpine

FROM ${NODE_IMAGE} AS workspace
ENV CI=true
RUN npm install --global pnpm@12.11.2
WORKDIR /repo
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter gearlivo --filter "@gearlivo/worker..."

FROM workspace AS build
RUN pnpm --filter "@gearlivo/worker..." run build

FROM ${NODE_IMAGE} AS worker
ENV NODE_ENV=production
WORKDIR /app
# package.json keeps "type": "module" so Node runs the ESM bundle.
COPY --from=build --chown=node:node /repo/apps/worker/package.json ./package.json
COPY --from=build --chown=node:node /repo/apps/worker/dist/main.js ./main.js
USER node
EXPOSE 3100
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3100) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "main.js"]
