# CPE Platform: one container serves the API and the web app.
# Build:  docker build -t cpe .      Run:  docker run -p 3000:3000 -e JWT_SECRET=... -e GEMINI_API_KEY=... cpe

FROM node:22-bookworm-slim AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci --no-audit --no-fund
COPY web ./
RUN npm run build

FROM node:22-bookworm-slim AS server
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --no-audit --no-fund
COPY server ./
RUN npx nest build && npm prune --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim
ENV NODE_ENV=production \
    PORT=3000 \
    DEMO_MODE=true \
    DB_TYPE=sqlite \
    SQLITE_PATH=/app/server/data/cpe.sqlite \
    STORAGE_DIR=/app/server/storage \
    WEB_DIST=/app/web/dist
WORKDIR /app/server
COPY --from=server /app/server/node_modules ./node_modules
COPY --from=server /app/server/dist ./dist
COPY --from=server /app/server/package.json ./package.json
COPY --from=server /app/server/demo-cache ./demo-cache
COPY --from=web /app/web/dist /app/web/dist
RUN mkdir -p data storage && chown -R node:node /app
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main"]
