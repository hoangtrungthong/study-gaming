#!/bin/sh
# Sao lưu PostgreSQL của docker-compose.prod.yml (mvp-accounts CC-23, design §11.6; theo medicine-management/docker/backup).
#
# Mỗi $BACKUP_EVERY_HOURS giờ: pg_dump -Fc → kiểm `pg_restore --list` đọc được → mã hoá bằng `age` (khoá công khai
# $BACKUP_AGE_RECIPIENT; khoá bí mật KHÔNG nằm trên máy ảo) → giữ $BACKUP_KEEP bản mới nhất → `rclone copy` lên $RCLONE_REMOTE
# (để trống thì chỉ giữ trên máy) → ghi $BACKUP_DIR/status.json. Máy chủ đọc status.json: GET /api/health trả `backup.stale`
# khi bản thành công gần nhất cũ hơn 36 giờ.
#
# BACKUP_ONCE=1: chạy một lần rồi thoát (thử script, docs/deploy.md mục 7).

set -eu

DIR="${BACKUP_DIR:-/backups}"
KEEP="${BACKUP_KEEP:-14}"
EVERY="${BACKUP_EVERY_HOURS:-24}"
HOST="${BACKUP_DB_HOST:-db}"
REMOTE="${RCLONE_REMOTE:-}"
: "${BACKUP_AGE_RECIPIENT:?Thiếu BACKUP_AGE_RECIPIENT (khoá công khai age)}"
: "${POSTGRES_USER:?}" "${POSTGRES_DB:?}" "${POSTGRES_PASSWORD:?}"
export PGPASSWORD="$POSTGRES_PASSWORD"
mkdir -p "$DIR"

now() { date -u +%Y-%m-%dT%H:%M:%SZ; }

last_success=""
last_file=""
[ -f "$DIR/.last_success" ] && last_success="$(cat "$DIR/.last_success")"
[ -f "$DIR/.last_file" ] && last_file="$(cat "$DIR/.last_file")"

write_status() {
  # $1 = lỗi gần nhất (rỗng khi thành công), $2 = đã chép ra ngoài (true / false)
  error="$(printf '%s' "$1" | tr '"\\' "''")"
  printf '{"last_success_at":"%s","last_file":"%s","last_error":"%s","offsite_ok":%s,"updated_at":"%s"}\n' \
    "$last_success" "$last_file" "$error" "$2" "$(now)" > "$DIR/status.json.tmp"
  mv "$DIR/status.json.tmp" "$DIR/status.json"
}

run_once() {
  name="tomo-$(date -u +%Y%m%d-%H%M).dump.age"
  tmp="$DIR/.work.dump"
  if ! pg_dump -Fc -h "$HOST" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f "$tmp" 2> "$DIR/.error" \
     || ! pg_restore --list "$tmp" > /dev/null 2>> "$DIR/.error" \
     || ! age -r "$BACKUP_AGE_RECIPIENT" -o "$DIR/$name.tmp" "$tmp" 2>> "$DIR/.error"; then
    rm -f "$tmp" "$DIR/$name.tmp"
    message="$(tr '\n' ' ' < "$DIR/.error" | cut -c1-300)"
    write_status "${message:-dump failed}" false
    echo "$(now) sao lưu LỖI: ${message:-dump failed}" >&2
    return 1
  fi
  rm -f "$tmp"
  mv "$DIR/$name.tmp" "$DIR/$name"
  # Giữ $KEEP bản mới nhất
  ls -1t "$DIR"/tomo-*.dump.age 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm -f
  offsite=false
  if [ -z "$REMOTE" ]; then
    echo "$(now) RCLONE_REMOTE trống: bản sao lưu chỉ nằm trên máy này" >&2
  elif rclone copy "$DIR/$name" "$REMOTE" 2> "$DIR/.error"; then
    offsite=true
  else
    message="rclone: $(tr '\n' ' ' < "$DIR/.error" | cut -c1-280)"
    last_success="$(now)"
    last_file="$name"
    echo "$last_success" > "$DIR/.last_success"
    echo "$last_file" > "$DIR/.last_file"
    write_status "$message" false
    echo "$(now) sao lưu xong nhưng chưa chép ra ngoài: $message" >&2
    return 1
  fi
  last_success="$(now)"
  last_file="$name"
  echo "$last_success" > "$DIR/.last_success"
  echo "$last_file" > "$DIR/.last_file"
  write_status "" "$offsite"
  echo "$(now) sao lưu xong: $name ($(du -h "$DIR/$name" | cut -f1)), chép ra ngoài: $offsite"
}

if [ "${BACKUP_ONCE:-}" = 1 ]; then
  run_once
  exit $?
fi
while true; do
  run_once || true
  sleep "$((EVERY * 3600))"
done
