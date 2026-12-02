# Container sao lưu của docker-compose.prod.yml (CC-23): pg_dump cùng bản với db (postgres:17), age để mã hoá, rclone để chép ra
# ngoài máy ảo. Script gắn vào lúc chạy (docker/backup/backup.sh); chạy bằng người dùng `postgres` (không root).
FROM postgres:17-alpine
RUN apk add --no-cache age rclone && mkdir -p /backups && chown postgres:postgres /backups
# Volume `backups` mới tạo lấy quyền của thư mục này (người dùng postgres ghi được).
USER postgres
ENTRYPOINT []
CMD ["sh", "/backup.sh"]
