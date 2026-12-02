#!/bin/sh
# Kiểm docker-compose.prod.yml hợp lệ với các khoá của .env.prod.example (CI job `docker`, mvp-accounts 10.3), và container
# `server` chạy lâu không nhận thông tin chủ sở hữu DB (chốt 2026-12-01: chỉ service `migrate` có).
# Dùng file tạm với giá trị giả cho các khoá bắt buộc; không đụng tới .env.prod thật. Cần Docker Compose và Node.
set -eu
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cp docker-compose.prod.yml "$tmp/"
mkdir -p "$tmp/docker/postgres" "$tmp/docker/backup"
sed -e 's/^POSTGRES_PASSWORD=$/POSTGRES_PASSWORD=ci-owner-secret/' \
  -e 's/^DB_APP_PASSWORD=$/DB_APP_PASSWORD=ci-app/' \
  -e 's/^OTP_PEPPER=$/OTP_PEPPER=ci-pepper-0123456789abcdef0123456789abcdef/' \
  -e 's/^BACKUP_AGE_RECIPIENT=$/BACKUP_AGE_RECIPIENT=age1ci/' \
  .env.prod.example > "$tmp/env.prod"
P="docker compose -f $tmp/docker-compose.prod.yml --env-file $tmp/env.prod --profile tools"
$P config -q
$P config --format json > "$tmp/config.json"

# Biến môi trường của một service (JSON một dòng)
envOf() {
  node -e 'const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
console.log(JSON.stringify(c.services[process.argv[2]].environment || {}));' "$tmp/config.json" "$1"
}

if envOf server | grep -E 'ci-owner-secret|DATABASE_URL_MIGRATE|POSTGRES_PASSWORD|BACKUP_AGE'; then
  echo "Lỗi: service server nhận thông tin chủ sở hữu DB / sao lưu" >&2
  exit 1
fi
envOf migrate | grep -q 'DATABASE_URL_MIGRATE' || {
  echo "Lỗi: service migrate thiếu DATABASE_URL_MIGRATE" >&2
  exit 1
}
echo "docker-compose.prod.yml hợp lệ; server không có thông tin chủ sở hữu DB"
