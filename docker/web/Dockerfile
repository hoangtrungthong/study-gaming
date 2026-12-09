# Bản web tĩnh của game trong Caddy (mvp-accounts design §11.2, CC-19). Caddy là cửa duy nhất ra Internet: phục vụ game, chuyển
# /api tới container `server`, cấp HTTPS tự động. Bí mật không nằm trong image (client ID Google là thông tin công khai).
# Âm thanh tạo sẵn (apps/game/public/audio, docs/deploy.md mục 1) phải có trên máy build trước khi build image.
ARG NODE_IMAGE=node:22.22-alpine

FROM ${NODE_IMAGE} AS build
ARG PNPM_VERSION=11.28.11
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/content/package.json packages/content/
COPY apps/game/package.json apps/game/
COPY apps/admin/package.json apps/admin/
RUN pnpm install --frozen-lockfile --filter @study/game... --filter @study/admin...
COPY packages/content packages/content
COPY apps/game apps/game
COPY apps/admin apps/admin
ARG VITE_GOOGLE_WEB_CLIENT_ID=
ENV VITE_GOOGLE_WEB_CLIENT_ID=${VITE_GOOGLE_WEB_CLIENT_ID}
# Quảng cáo (spec mvp-ads, docs/ads.md): không đặt ADS_ENABLED=true thì bản build không có mã quảng cáo. Mã AdSense là
# thông tin công khai (nằm trong trang), không phải bí mật.
ARG ADS_ENABLED=
ARG VITE_ADS_CONFIG_URL=
ARG VITE_ADSENSE_CLIENT=
ARG VITE_ADSENSE_SLOT_MAP=
ARG VITE_ADSENSE_SLOT_RESULT=
ENV ADS_ENABLED=${ADS_ENABLED} VITE_ADS_CONFIG_URL=${VITE_ADS_CONFIG_URL} VITE_ADSENSE_CLIENT=${VITE_ADSENSE_CLIENT} \
    VITE_ADSENSE_SLOT_MAP=${VITE_ADSENSE_SLOT_MAP} VITE_ADSENSE_SLOT_RESULT=${VITE_ADSENSE_SLOT_RESULT}
# Hộp thư hỗ trợ mua hàng (mvp-purchases CC-11), công khai trong trang
ARG VITE_SUPPORT_EMAIL=
ENV VITE_SUPPORT_EMAIL=${VITE_SUPPORT_EMAIL}
RUN pnpm --filter @study/game build
# Trang quản trị (mvp-purchases CC-18): app riêng, base '/admin/', không nằm trong gói game
RUN pnpm --filter @study/admin build

FROM caddy:2-alpine
COPY docker/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/game/dist /srv/game
COPY --from=build /repo/apps/admin/dist /srv/admin
