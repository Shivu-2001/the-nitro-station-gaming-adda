# Production Dockerfile for The Nitro Station – Gaming Adda (Node.js 22 + Express 5)
# Supports native addons (`sharp`, `@node-rs/argon2`), `ws` WebSockets, SSE, and Supabase sync.
# Suitable for Cloudflare Containers, Google Cloud Run, Fly.io, Render, Railway, or VPS hosting.

FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/server ./server
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/public ./public
COPY --from=builder /app/supabase ./supabase

RUN mkdir -p data/backups data/ad-creatives data/site-images data/hero-frames data/expense-invoices data/secure_uploads && \
    chown -R node:node /app

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "start"]
