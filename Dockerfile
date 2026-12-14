# Vyoma OTT Platform - Production Multi-Stage Dockerfile for AWS App Runner / ECS
FROM node:20-alpine AS base

# Install dependencies required by Prisma and native modules on Alpine
RUN apk add --no-cache libc6-compat openssl

WORKDIR /app

# Step 1: Dependencies installation
FROM base AS deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY prisma ./prisma/

RUN npm ci

# Schema image (docker build --target schema): only the Prisma CLI, the schema and the script that
# applies it. The deploy workflow runs it as a one-off ECS task before rolling out the new app
# (see prisma/apply-schema.mjs). Not part of the app image below.
FROM base AS schema
WORKDIR /app
COPY --from=deps /app/node_modules/prisma ./node_modules/prisma
COPY --from=deps /app/node_modules/@prisma ./node_modules/@prisma
COPY prisma/schema.prisma prisma/apply-schema.mjs ./prisma/
USER node
CMD ["node", "prisma/apply-schema.mjs"]

# Step 2: Build the Next.js standalone application
FROM base AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate Prisma client
RUN npx prisma generate

# NEXT_PUBLIC_* values are compiled into the app by `next build` (also in server code), so they
# must be build arguments; setting them on the running container has no effect.
#   docker build --build-arg NEXT_PUBLIC_BASE_URL=https://ott.example.org ...
ARG NEXT_PUBLIC_BASE_URL=""
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY=""
# Build id for version-skew protection (next.config.ts deploymentId); the deploy passes the git commit
ARG NEXT_DEPLOYMENT_ID=""
ENV NEXT_PUBLIC_BASE_URL=$NEXT_PUBLIC_BASE_URL \
    NEXT_PUBLIC_VAPID_PUBLIC_KEY=$NEXT_PUBLIC_VAPID_PUBLIC_KEY \
    NEXT_DEPLOYMENT_ID=$NEXT_DEPLOYMENT_ID

# Disable telemetry during build
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV BUILD_STANDALONE=true

RUN npm run build

# Step 3: Minimal production runner container
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
# Pages regenerated before the container reports healthy (see src/lib/warmup.ts)
ENV WARMUP_PATHS="/,/explore,/trending"

# Create unprivileged system user for container security
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copy RDS SSL certificate bundle
COPY global-bundle.pem ./global-bundle.pem

# Copy public static assets and standalone server build
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]
