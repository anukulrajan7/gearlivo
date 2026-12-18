FROM node:24-bookworm-slim
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/pw
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund \
 && npx playwright-core install --with-deps --only-shell chromium \
 && rm -rf /var/lib/apt/lists/*
COPY fonts ./fonts
COPY src ./src
RUN useradd -m render && mkdir -p /app/out && chown render /app/out
USER render
