# syntax=docker/dockerfile:1

# ---- Shared base: same Node version in every stage ----
FROM node:24-slim AS base
WORKDIR /app

# ---- All dependencies (needed to compile) ----
FROM base AS deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

# ---- Compile TypeScript to dist/ ----
FROM deps AS build
COPY . .
RUN npm run build

# ---- Production dependencies only ----
FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

# ---- Final image: no compiler, no dev packages, no source ----
FROM base AS runtime
ENV NODE_ENV=production \
    PORT=3000
COPY --chown=node:node package.json ./
COPY --chown=node:node --from=prod-deps /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/dist ./dist
USER node
EXPOSE 3000

# Marks the container unhealthy if the API stops answering (/api/v1/health also pings the AI service and the database,
# so only the HTTP status of a plain connection is checked here: any answer below 500 means the server is up).
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/v1/health').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"

# Reads PORT from the environment. Run migrations separately:
#   node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
CMD ["node", "dist/main"]
