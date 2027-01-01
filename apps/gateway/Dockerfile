FROM node:22-alpine
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/engine ./packages/engine
COPY apps/gateway ./apps/gateway
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @ome/engine build && pnpm --filter @ome/gateway build
EXPOSE 8080
CMD ["pnpm", "--filter", "@ome/gateway", "start"]
