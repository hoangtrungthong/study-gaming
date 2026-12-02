#!/bin/sh
# Triển khai bản mới lên máy ảo (mvp-accounts CC-25, design §11.5; docs/deploy.md). Chạy ở thư mục repo trên máy ảo:
#   sh scripts/deploy-prod.sh
# Cần .env.prod (từ .env.prod.example), deploy/config/ads-config.json, deploy/rclone.conf. Không xoá volume.
set -eu

cd "$(dirname "$0")/.."
[ -f .env.prod ] || { echo "Thiếu .env.prod (chép từ .env.prod.example)" >&2; exit 2; }
P="docker compose -f docker-compose.prod.yml --env-file .env.prod"

git pull --ff-only
$P build
# Migration trước khi đổi bản (chỉ tiến, chạy lại không lỗi)
$P up -d --wait db
$P run --rm migrate          # người dùng chủ sở hữu DB chỉ có ở bước này (service `migrate`, profile tools)
$P up -d

SITE="$(sed -n 's/^SITE_ADDRESS=//p' .env.prod)"
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
  if curl -fsS "https://$SITE/api/health"; then
    echo
    echo "Đã triển khai: https://$SITE"
    exit 0
  fi
  sleep 5
done
echo "Máy chủ chưa khoẻ sau 60 giây: xem '$P logs server'" >&2
exit 1
