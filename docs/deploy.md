# Triển khai (deploy)

> Đã chốt (Q-29, 2026-11-18; spec [mvp-accounts](../.kiro/specs/mvp-accounts/requirements.md) CC-19 … CC-27): máy chủ là
> **một máy ảo Ubuntu trên cloud**, mọi thứ chạy bằng **Docker Compose**; Docker dùng cả khi phát triển. Còn chờ chủ sản phẩm
> chọn: **tên miền** (CC-21: mua tên miền riêng trước khi mở cho người dùng thật) và **nhà cung cấp máy ảo** (CC-22). Các file
> Docker đã có và đã chạy thử trên máy dev; **chưa chạy thử trên máy ảo thật** (chờ CC-21, CC-22).

## 1. Thành phần

| Thành phần                                                                                 | Chạy bằng                                                                | Đặt ở đâu                                     |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | --------------------------------------------- |
| Game (PWA, file tĩnh `apps/game/dist`)                                                     | Image `docker/web/Dockerfile` (Caddy + `dist`)                           | Máy ảo, gốc tên miền (CC-20)                  |
| Máy chủ NestJS (`apps/server`): tài khoản, đồng bộ (sau: đơn hàng, SePay, Google Play)     | Image `docker/server/Dockerfile` tầng `runtime` (không root, chỉ đọc)    | Máy ảo, sau Caddy ở `/api/`                   |
| PostgreSQL 17                                                                              | Container `db`, dữ liệu trong volume `pgdata`                            | Máy ảo, mạng nội bộ, **không mở cổng**        |
| Sao lưu PostgreSQL                                                                         | Image `docker/backup/Dockerfile` (pg_dump + age + rclone)                | Máy ảo + chép ra Cloudflare R2 (CC-23)        |
| Trang quản trị (`apps/admin`, spec `mvp-purchases`)                                        | File tĩnh trong image web                                                | Cùng tên miền, `/admin/` (CC-20)              |
| Cấu hình quảng cáo từ xa (`ads-config.json`, spec `mvp-ads`)                               | `deploy/config/ads-config.json` gắn vào Caddy (sửa không cần build lại) | Cùng tên miền                                 |
| Âm thanh tạo sẵn                                                                           | Tạo trên máy nhóm bằng `tools/tts`, đóng gói vào `apps/game/dist`        | Cùng game                                     |

Game vẫn chơi được khi máy chủ không chạy (offline-first); máy chủ chỉ cần cho đăng nhập, mua, đồng bộ.

## 2. Môi trường phát triển (Docker)

Theo cách của medicine-management: mọi dịch vụ chạy trong container. `docker-compose.yml` có:

| Service   | Việc                                                                                 | Cổng trên máy (127.0.0.1, đổi trong `.env`) |
| --------- | ------------------------------------------------------------------------------------ | ------------------------------------------- |
| `db`      | PostgreSQL 17; lần đầu tạo người dùng `tomo_app` (chỉ DML) và DB thử `tomo_test`     | `DB_PORT` (5432)                            |
| `mailpit` | Hộp thư thử: thư mã đăng nhập ở http://localhost:8025                                | `MAILPIT_PORT` (8025)                       |
| `server`  | Máy chủ NestJS: cài gói, build, **áp migration**, rồi chạy (`/api/health`)          | `SERVER_PORT` (3000)                        |
| `game`    | Vite dev server, chuyển `/api` tới `server`                                          | `GAME_PORT` (5173), 4173                    |

Lần đầu cần khoảng 3 GB trống (image + `node_modules` Linux trong volume).

```bash
cp .env.example .env                              # giá trị dev, không có bí mật thật; KHÔNG commit .env
docker compose up -d --build db mailpit server    # máy chủ: chờ `docker compose logs -f server` báo "Nest application successfully started"
curl http://localhost:3000/api/health             # {"ok":true,"db":"up","backup":{"lastSuccessAt":null}}
docker compose up -d --build game                 # game: http://localhost:5173 (đăng nhập email: mã ở http://localhost:8025)
docker compose exec -T game pnpm test             # unit test (không cần db)
docker compose exec -T game pnpm build
docker compose down                               # dừng (KHÔNG dùng -v: xoá volume là mất dữ liệu)
```

Chạy ngoài Docker (Node 22 trên máy, `AGENTS.md` mục 4): `.env` trỏ `DATABASE_URL*` tới `localhost:DB_PORT`.

| Việc                                   | Lệnh                                                                                                  |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Unit test (không cần Docker)           | `pnpm test`                                                                                           |
| Test API máy chủ (cần `db`)            | `pnpm test:api` — dùng DB `tomo_test` (`DATABASE_URL_TEST`), xoá sạch trước mỗi test                 |
| Độ phủ cả hai (cần `db`)               | `pnpm -r test:coverage && pnpm coverage:changed`                                                      |
| E2E tài khoản (cần `db mailpit server`)| `APP_ORIGIN=http://localhost:4173 docker compose up -d server` rồi `E2E_API=1 pnpm --filter @study/game exec playwright test e2e/account.spec.ts` (đổi cổng thì thêm `VITE_API_PROXY=http://localhost:<SERVER_PORT>` `MAILPIT_PORT=<cổng>`) |
| Migration                              | `pnpm --filter @study/server db:migrate` (sinh migration mới từ `src/db/schema.ts`: `pnpm --filter @study/server db:generate`) |
| Cấp / bỏ / xem quản trị viên           | `pnpm --filter @study/server cli admin:grant <email>` · `admin:revoke <email>` · `admin:list`         |

- Mã nguồn gắn từ máy vào container; sửa file là Vite tự tải lại (dò định kỳ, `VITE_USE_POLLING`). Máy chủ trong container
  **không** thấy file đổi trên ổ Windows: sửa mã máy chủ xong thì `docker compose restart server`.
- `node_modules` trong container nằm ở volume riêng; đổi `pnpm-lock.yaml` thì `docker compose restart game server`.
- Đổi bản `@playwright/test` thì sửa `PLAYWRIGHT_VERSION` trong `docker/dev.Dockerfile` cho trùng, rồi `up -d --build`.
- Ở dev, đăng nhập Google dùng token giả `fake:<sub>:<email>` (`AUTH_GOOGLE_FAKE=true`); muốn thử nút Google thật thì đặt
  `GOOGLE_WEB_CLIENT_ID` (máy chủ) và `VITE_GOOGLE_WEB_CLIENT_ID` (`apps/game/.env`) bằng client ID có origin
  `http://localhost:5173` (mục 8).

## 3. Máy ảo Ubuntu

### 3.1 Tạo máy ảo

- Nhà cung cấp: **(chờ chủ sản phẩm chọn, CC-22)**. Cỡ đã chốt: 2 vCPU, 2 GB RAM + 2 GB swap, 40 GB ổ, Ubuntu 24.04 LTS, vùng
  Singapore. Image build được cả x86_64 và ARM.
- Mở cổng **22** (SSH, chỉ IP của mình nếu được), **80**, **443** (TCP và UDP cho HTTP/3). Không mở cổng PostgreSQL.
- Đăng nhập bằng khoá SSH, tắt đăng nhập mật khẩu.

### 3.2 Cài Docker, swap và tường lửa

```bash
ssh -i <private-key> ubuntu@<PUBLIC_IP>

sudo apt update && sudo apt -y upgrade
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu && newgrp docker

sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab      # build image trên máy 2 GB cần swap

sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443 && sudo ufw --force enable
```

Một số image Ubuntu của nhà cung cấp (ví dụ Oracle) chặn cổng bằng `iptables` riêng: khi đó mở thêm theo
[docs/deploy.md của medicine-management](../../medicine-management/docs/deploy.md) mục 4.2.

### 3.3 Tên miền

Trỏ bản ghi A (và AAAA nếu có IPv6) của tên miền về Public IP của máy ảo. Tên miền: **(chờ chủ sản phẩm chọn, CC-21)** — mua
tên miền riêng trước khi mở cho người dùng thật; DuckDNS chỉ để chạy thử. Lý do: **dữ liệu PWA (tiến độ khách) gắn với tên
miền** (đổi tên miền là người chơi mất tiến độ chưa đăng nhập), Resend cần bản ghi DNS SPF/DKIM, Google OAuth cần tên miền.

## 4. Chạy lần đầu

```bash
git clone https://github.com/hoangtrungthong/study-gaming.git && cd study-gaming
cp .env.prod.example .env.prod && chmod 600 .env.prod   # điền giá trị (bảng dưới); KHÔNG commit .env.prod
mkdir -p deploy/config && echo '{}' > deploy/config/ads-config.json   # cấu hình quảng cáo (spec mvp-ads)
# deploy/rclone.conf: remote R2 cho sao lưu (mục 7); phải có file này trước khi chạy (để rỗng nếu chưa có R2)
# Âm thanh: chép apps/game/public/audio đã tạo trên máy nhóm lên máy ảo (mục 1) trước khi build
sh scripts/deploy-prod.sh                                # build, migrate, chạy, kiểm https://<tên-miền>/api/health
P="docker compose -f docker-compose.prod.yml --env-file .env.prod"
$P exec server node dist/cli.js admin:grant <email-quản-trị>   # rồi thêm email đó vào ADMIN_EMAILS và chạy lại deploy
```

Khoá của `.env.prod` (mẫu và chú thích: `.env.prod.example`; ý nghĩa: design §3 của spec mvp-accounts):

| Nhóm             | Khoá                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| Tên miền         | `SITE_ADDRESS`, `ACME_EMAIL`, `APP_ORIGIN` (`https://<tên-miền>`), `CORS_ORIGINS`, `TRUST_PROXY_HOPS`   |
| CSDL             | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `DB_APP_PASSWORD` (compose ghép `DATABASE_URL*`)   |
| Phiên            | `SESSION_IDLE_DAYS`, `SESSION_ABSOLUTE_DAYS`, `SESSION_MAX_PER_USER`, `ADMIN_SESSION_HOURS`             |
| Google           | `GOOGLE_WEB_CLIENT_ID` (cũng là `VITE_GOOGLE_WEB_CLIENT_ID` khi build web)                               |
| Thư OTP          | `MAIL_DRIVER=resend`, `RESEND_API_KEY`, `MAIL_FROM`, `OTP_PEPPER`, `OTP_*`                               |
| Đồng bộ, đồng ý  | `SYNC_*`, `CONSENT_VERSION`, `ADMIN_EMAILS`, `LOG_LEVEL`                                                 |
| Sao lưu          | `BACKUP_AGE_RECIPIENT`, `RCLONE_REMOTE`, `BACKUP_KEEP`, `BACKUP_EVERY_HOURS`                             |
| Quảng cáo web (lúc build image web, `docs/ads.md`) | `ADS_ENABLED`, `VITE_ADS_CONFIG_URL`, `VITE_ADSENSE_CLIENT`, `VITE_ADSENSE_SLOT_MAP`, `VITE_ADSENSE_SLOT_RESULT` |

Bí mật (khoá Resend, mật khẩu DB, `OTP_PEPPER`; sau: khoá SePay, tài khoản dịch vụ Google Play) chỉ nằm trong `.env.prod` trên
máy ảo. Không bao giờ commit. Máy chủ từ chối chạy khi `NODE_ENV=production` mà bật cờ chỉ dành cho test (`AUTH_GOOGLE_FAKE`,
`MAIL_DRIVER=mailpit|memory`).

**Ai nhận bí mật nào** (chốt 2026-12-01): container `server` chạy lâu chỉ nhận các biến nó cần, DB qua người dùng `tomo_app`
(chỉ DML; `audit_logs` chỉ thêm / đọc). Mật khẩu chủ sở hữu DB (`POSTGRES_PASSWORD`) chỉ vào `db`, `backup` và service `migrate`
(profile `tools`, chạy một lần bằng `$P run --rm migrate` trong `deploy-prod.sh`; dọn `audit_logs` quá 2 năm:
`$P run --rm migrate node dist/cli.js audit:prune`). `sh scripts/check-prod-compose.sh` (cũng chạy trong CI) báo lỗi nếu
`server` có biến chủ sở hữu.

**Giới hạn gửi mã email** (CC-8 + chốt 2026-12-01): mỗi email 1 mã / 60 giây, 5 / giờ, 10 / ngày; mỗi IP 20 / giờ và 20 / 24 giờ
(`OTP_PER_IP_DAY`); cả hệ thống 90 / ngày (`OTP_DAILY_CAP`, dưới trần 100 / ngày của gói Resend miễn phí).

## 5. HTTPS (Caddy, CC-19)

`docker/caddy/Caddyfile`: Caddy tự lấy chứng chỉ Let's Encrypt cho `SITE_ADDRESS`, bật HSTS và các header bảo mật, chuyển
`/api/*` tới `server:3000`, phục vụ `/ads-config.json` từ `deploy/config` (không lưu đệm), `/admin/*` (trang quản trị), còn lại là
game (`index.html`, `sw.js` không lưu đệm; `/assets/*` lưu đệm 1 năm). Chống nhúng khung (`frame-ancestors 'none'`,
`X-Frame-Options DENY`) và CSP chỉ cho cùng nguồn + Google Identity + miền AdSense (chú thích đầu Caddyfile). Thêm dịch vụ ngoài
mới (vd. bật quảng cáo ở `mvp-ads`) thì thử trước bằng header `Content-Security-Policy-Report-Only` rồi sửa Caddyfile; kiểm bằng
console trình duyệt (dòng "violates the following Content Security Policy directive").

Service worker của PWA chỉ chạy trên HTTPS: phải có chứng chỉ trước khi người chơi cài game.

## 6. Cập nhật (CC-25)

```bash
cd ~/study-gaming && sh scripts/deploy-prod.sh    # git pull, build, migrate (trước khi đổi bản), up -d, kiểm /api/health
```

Migration chỉ tiến (không có bước lùi): bản mới phải chạy được với dữ liệu của bản cũ. Tự động bằng GitHub Actions (build
image, đẩy GHCR, SSH kéo về) để sau MVP. Bản game mới: người chơi thấy banner "Đã có bản mới" và bấm Tải lại
(`apps/game/src/pwa.ts`).

## 7. Sao lưu, khôi phục và giám sát

**Sao lưu (CC-23, `docker/backup/backup.sh`):** mỗi 24 giờ `pg_dump -Fc` → kiểm `pg_restore --list` đọc được → mã hoá bằng `age`
(khoá công khai `BACKUP_AGE_RECIPIENT`) → giữ 14 bản trong volume `backups` → `rclone copy` lên `RCLONE_REMOTE` → ghi
`status.json { last_success_at, last_file, last_error, offsite_ok }`.

- **Khoá bí mật `age` không để trên máy ảo**: chủ sản phẩm tạo `age-keygen -o tomo-backup.key` trên máy mình, cất ở nơi an toàn,
  chỉ đưa dòng `public key: age1…` vào `BACKUP_AGE_RECIPIENT`.
- R2: tạo bucket + API token chỉ ghi bucket đó; `deploy/rclone.conf`:

  ```ini
  [r2]
  type = s3
  provider = Cloudflare
  access_key_id = <…>
  secret_access_key = <…>
  endpoint = https://<account-id>.r2.cloudflarestorage.com
  ```

  `RCLONE_REMOTE=r2:<bucket>`. Đặt lifecycle rule của bucket xoá bản cũ hơn 30 ngày.
- Chạy thử một lần: `$P run --rm -e BACKUP_ONCE=1 backup` rồi xem `$P exec backup cat /backups/status.json`.

**Khôi phục** (thử **mỗi tháng** vào một DB tạm, ghi ngày thử vào sổ vận hành):

```bash
rclone copy r2:<bucket>/tomo-YYYYMMDD-HHMM.dump.age .            # trên máy có khoá bí mật
age -d -i tomo-backup.key -o restore.dump tomo-YYYYMMDD-HHMM.dump.age
# Thử: chép restore.dump vào container db rồi khôi phục vào DB tạm, đếm bảng
$P cp restore.dump db:/tmp/restore.dump
$P exec db createdb -U tomo_owner restore_check
$P exec db pg_restore -U tomo_owner -d restore_check /tmp/restore.dump
$P exec db psql -U tomo_owner -d restore_check -c '\dt'
$P exec db dropdb -U tomo_owner restore_check
# Khôi phục thật (mất máy / hỏng dữ liệu): dừng server, pg_restore --clean -d tomo, chạy lại deploy-prod.sh
```

Đã thử trên máy dev (2026-12-01): sao lưu một lần (không có R2) → giải mã → `pg_restore` vào DB tạm → đủ 6 bảng.

**Giám sát (CC-27):**

- UptimeRobot (gói miễn phí) gọi `GET https://<tên-miền>/api/health` mỗi 5 phút, báo email khi không phải 200. Health trả
  200 khi app + DB chạy, 503 khi DB không trả lời; **tình trạng sao lưu không đổi mã trạng thái** (chốt 2026-12-01) mà nằm ở
  trường `backup`: thêm một monitor từ khoá của UptimeRobot báo lỗi khi nội dung có `"stale":true` (bản sao lưu cũ hơn 36 giờ).
- Log Docker `json-file` tối đa 10 MB × 3 file mỗi container. Log máy chủ là JSON (pino); không log email, mã OTP, token,
  cookie, nội dung chuyển khoản (AGENTS.md mục 2).

## 8. Liên kết ngoài

- **Google OAuth** (Google Cloud Console → APIs & Services): màn đồng ý OAuth (tên app, email hỗ trợ, tên miền đã ủy quyền,
  link Chính sách quyền riêng tư `https://<tên-miền>/privacy.html`; chỉ xin `openid email`). Tạo **OAuth client "Web
  application"**: Authorized JavaScript origins `https://<tên-miền>` (và `http://localhost:5173` cho dev) → client ID vào
  `GOOGLE_WEB_CLIENT_ID`. App Android: tạo thêm **OAuth client "Android"** với package name và SHA-1 của khoá ký (chứng chỉ
  ký ứng dụng của Google Play + khoá upload) — app vẫn gửi ID token có `aud` = Web client ID (spec mvp-android).
- **Resend**: thêm tên miền gửi, tạo các bản ghi DNS SPF / DKIM (và DMARC) theo trang Domains của Resend, chờ "Verified"; tạo
  API key chỉ quyền gửi → `RESEND_API_KEY`; `MAIL_FROM=Tomo <no-reply@<tên-miền>>`.
- Trang yêu cầu xoá tài khoản cho Google Play Data safety: `https://<tên-miền>/delete-account.html`.
- Webhook SePay trỏ về `https://<tên-miền>/api/...` (spec `mvp-purchases`).
- App Android gọi API bằng `VITE_WEB_ORIGIN` (spec `mvp-android`); `CORS_ORIGINS` phải có `https://localhost` (origin của
  Capacitor).
