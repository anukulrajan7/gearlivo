# syntax=docker/dockerfile:1.7
# Build context is the repo root:
#   docker build -f apps/worker/Dockerfile --target worker .
#
# The worker is one esbuild bundle (apps/worker/dist/main.js) run by the non-root `node` user.
# Node follows .nvmrc and pnpm follows package.json#packageManager. Change them there first.
#
# The build stages stay on Alpine. The runtime stage is Debian (bookworm-slim) because Playwright's Chromium is built for glibc and is not
# downloadable for Alpine. Chromium renders the contract PDF (S2-T10, H-39, DS-060). playwright-core is installed next to the bundle at the
# version pinned in apps/worker/package.json (keep PLAYWRIGHT_VERSION equal to it); the browser is chromium-headless-shell only, in /opt/pw.
# Image size is in docs/explainers/contract-pdf.md.

ARG NODE_IMAGE=node:24.15-alpine
ARG RUNTIME_IMAGE=node:24.15-bookworm-slim
ARG PLAYWRIGHT_VERSION=1.66.0

FROM ${NODE_IMAGE} AS workspace
ENV CI=true
RUN npm install --global pnpm@12.11.2
WORKDIR /repo
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter gearlivo --filter "@gearlivo/worker..."

FROM workspace AS build
RUN pnpm --filter "@gearlivo/worker..." run build

FROM ${RUNTIME_IMAGE} AS worker
ARG PLAYWRIGHT_VERSION
ENV NODE_ENV=production \
    PLAYWRIGHT_BROWSERS_PATH=/opt/pw \
    FONTS_DIR=/app/assets/fonts \
    HOME=/tmp
WORKDIR /app
# The stub package.json lets npm install playwright-core alone (the real one lists workspace packages npm cannot resolve); the real one is copied over it below.
RUN echo '{"private":true,"type":"module"}' > package.json \
 && npm install --omit=dev --no-audit --no-fund playwright-core@${PLAYWRIGHT_VERSION} \
 && node node_modules/playwright-core/cli.js install --with-deps --only-shell chromium \
 && rm -rf /var/lib/apt/lists/* /root/.npm \
 && chmod -R a+rX /opt/pw
# package.json keeps "type": "module" so Node runs the ESM bundle.
COPY --from=build --chown=node:node /repo/apps/worker/package.json ./package.json
COPY --from=build --chown=node:node /repo/apps/worker/dist/main.js ./main.js
COPY --from=build --chown=node:node /repo/apps/worker/assets ./assets
USER node
EXPOSE 3100
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3100) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "main.js"]
