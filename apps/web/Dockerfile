FROM node:22-alpine
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/engine ./packages/engine
COPY apps/web ./apps/web
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @ome/engine build && pnpm --filter @ome/web prisma:generate
ENV NEXT_TELEMETRY_DISABLED=1
EXPOSE 3000
CMD ["sh", "-c", "pnpm --filter @ome/web prisma:migrate && pnpm --filter @ome/web seed && pnpm --filter @ome/web build && pnpm --filter @ome/web start"]
