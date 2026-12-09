#!/bin/sh
# Chạy một lần khi volume dữ liệu PostgreSQL còn trống (docker-entrypoint-initdb.d).
# Tạo người dùng của ứng dụng `tomo_app` (chỉ DML; quyền cấp ở apps/server/migrations/roles.sql sau mỗi lần migrate)
# và DB `tomo_test` cho test API (truncate mỗi test, không đụng dữ liệu dev).
set -eu

: "${DB_APP_PASSWORD:?Thiếu DB_APP_PASSWORD}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -v app_password="$DB_APP_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE tomo_app LOGIN PASSWORD %L', :'app_password')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'tomo_app') \gexec
SELECT 'CREATE DATABASE tomo_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'tomo_test') \gexec
SQL
