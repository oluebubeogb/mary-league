# One image for both the web app and the worker (the worker runs: npm run worker).
FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim AS run
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg poppler-utils ca-certificates tini curl \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data/media && chown -R node:node /data
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 MEDIA_DIR=/data/media
COPY --from=build --chown=node:node /app/package.json /app/package-lock.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/src ./src
COPY --from=build --chown=node:node /app/drizzle ./drizzle
# Bundled Bible text and lectionary citations, imported by db:seed (skipped when unchanged).
COPY --from=build --chown=node:node /app/data/bible/dra.json.gz ./data/bible/
COPY --from=build --chown=node:node /app/data/lectionary/olm.json ./data/lectionary/
COPY --from=build --chown=node:node /app/next.config.ts /app/tsconfig.json ./
COPY --chown=node:node --chmod=755 docker/entrypoint.sh /entrypoint.sh
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1
ENTRYPOINT ["/usr/bin/tini", "--", "/bin/sh", "/entrypoint.sh"]
CMD ["web"]
