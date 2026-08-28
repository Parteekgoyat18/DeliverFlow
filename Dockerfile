# Multi-stage build producing a minimal production image via Next.js
# "standalone" output (next.config.mjs). Not the deployment path this
# project actually recommends (see DEPLOYMENT.md — Vercel + MongoDB Atlas),
# but useful for running the whole stack locally with one command, or for
# deploying to any container host that isn't Vercel.

# ---- deps: install once, cached separately from source changes ----
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- builder: compile the production build ----
FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# `next build` loads server/config/env.js while collecting route data, so it
# needs schema-valid values even though this stage never connects to a real
# database or third-party service (same reasoning as .github/workflows/ci.yml's
# build job). These are placeholders baked into the image only for the build
# step itself — real secrets are supplied at container *runtime* via
# docker-compose's env_file/environment, never baked into a layer here.
ENV NODE_ENV=production \
    NEXT_PUBLIC_APP_URL=http://localhost:3000 \
    MONGODB_URI=mongodb://127.0.0.1:27017/deliverflow_build_unused \
    JWT_ACCESS_SECRET=docker-build-only-access-secret-not-a-real-secret-0 \
    JWT_REFRESH_SECRET=docker-build-only-refresh-secret-not-a-real-secret \
    CSRF_SECRET=docker-build-only-csrf-secret-not-a-real-secret-00000000

RUN npm run build

# ---- runner: minimal runtime image, only the standalone output ----
FROM node:20-alpine AS runner
WORKDIR /app

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# .next/standalone already contains a pruned node_modules + a minimal
# server.js (see next.config.mjs's `output: "standalone"` comment); no
# separate `public/` copy — this project has no public/ directory today
# (favicon.ico is served via the src/app/ file convention, already traced
# into the standalone output).
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000

CMD ["node", "server.js"]
