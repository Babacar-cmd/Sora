# Stage 1: Build client bundle & compile server entrypoint
FROM node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm install --legacy-peer-deps

COPY . .
RUN npm run build && npx esbuild server.ts --bundle --platform=node --format=esm --packages=external --outfile=server.mjs

# Stage 2: Production runtime (Express + WebSocket Live API + static dist)
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./
RUN npm install --omit=dev --legacy-peer-deps && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.mjs ./server.mjs
COPY --from=builder /app/skills ./skills

RUN mkdir -p /app/data/shares /app/data/projects /app/data/external-exchanges && chown -R node:node /app/data

USER node
EXPOSE 10000

CMD ["node", "server.mjs"]

