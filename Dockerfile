# Standalone Vomp Admin API image.
#
# The API in ./server has zero npm dependencies (plain Node 24 ESM + node:sqlite),
# so the runtime image only needs the server sources on node:24-alpine.
#
#   docker build -t vomp-admin-api .
#   docker run -p 4100:4100 -v vomp_data:/app/data --env-file server/.env vomp-admin-api
#
# The admin SPA (./dist) is built on the host with `npm run build` and served by
# nginx — see deploy/nginx/ and docker-compose.yml.

FROM node:24-alpine

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4100 \
    DATA_DIR=/app/data

WORKDIR /app

COPY server/package.json ./server/package.json
COPY server/src ./server/src

# Writable location for the SQLite database and uploaded media.
RUN mkdir -p /app/data/uploads && chown -R node:node /app/data

USER node
EXPOSE 4100
VOLUME ["/app/data"]

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:4100/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/src/index.mjs"]
