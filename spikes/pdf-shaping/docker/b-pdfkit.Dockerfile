FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY fonts ./fonts
COPY src ./src
RUN mkdir -p /app/out && chown node /app/out
USER node
