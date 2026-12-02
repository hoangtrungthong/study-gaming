# Máy chủ NestJS (apps/server), nhiều tầng (design §11.1):
#   dev      compose dev: mã gắn từ máy (bind mount), node_modules trong volume
#   build    cài phụ thuộc, build @study/content + server, `pnpm deploy --prod` ra /out
#   runtime  chỉ dist + phụ thuộc production, chạy bằng người dùng `node` (không root), có HEALTHCHECK
# Build được cho amd64 và arm64 (image node:22-alpine có cả hai).
ARG NODE_IMAGE=node:22.22-alpine

FROM ${NODE_IMAGE} AS base
ARG PNPM_VERSION=11.28.11
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /repo

FROM base AS dev
ENV CI=true
EXPOSE 3000
# Lệnh chạy ở docker-compose.yml (cài theo lockfile, build content, tsc --watch + node --watch).
CMD ["sh", "-c", "pnpm install --frozen-lockfile && pnpm --filter @study/server dev"]

FROM base AS build
ENV CI=true
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/content/package.json packages/content/
COPY apps/server/package.json apps/server/
RUN pnpm install --frozen-lockfile --filter @study/server...
COPY packages/content packages/content
COPY apps/server apps/server
RUN pnpm --filter @study/content build \
 && pnpm --filter @study/server build \
 && pnpm --filter @study/server deploy --prod --legacy /out

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "dist/main.js"]
