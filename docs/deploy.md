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
| Gói nội dung tải về (spec `engagement` §8)                                                 | `deploy/packs/` gắn vào Caddy ở `/packs/` (mục 7b)                       | Cùng tên miền                                 |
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
| E2E tài khoản (cần `db mailpit server`)| `APP_ORIGIN=http://localhost:4173 docker compose up -d server` rồi `E2E_API=1 pnpm --filter @study/game exec playwright test e2e/account.spec.ts`; đồng bộ rương hai máy `e2e/mission-sync.spec.ts` chạy riêng sau `docker compose restart server` (giới hạn đăng nhập Google 30 / 10 phút theo IP) và cần `SYNC_PER_10_MIN` ≥ 60 trong `.env` (đổi cổng thì thêm `VITE_API_PROXY=http://localhost:<SERVER_PORT>` `MAILPIT_PORT=<cổng>`) |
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
| Apple            | `APPLE_CLIENT_IDS` (bundle ID app iOS, cách nhau dấu phẩy; bỏ trống = tắt đăng nhập Apple, mục 8)         |
| Thư OTP          | `MAIL_DRIVER=resend`, `RESEND_API_KEY`, `MAIL_FROM`, `OTP_PEPPER`, `OTP_*`                               |
| Đồng bộ, đồng ý  | `SYNC_*`, `CONSENT_VERSION`, `ADMIN_EMAILS`, `LOG_LEVEL`                                                 |
| Sao lưu          | `BACKUP_AGE_RECIPIENT`, `RCLONE_REMOTE`, `BACKUP_KEEP`, `BACKUP_EVERY_HOURS`                             |
| Quảng cáo web (lúc build image web, `docs/ads.md`) | `ADS_ENABLED`, `VITE_ADS_CONFIG_URL`, `VITE_ADSENSE_CLIENT`, `VITE_ADSENSE_SLOT_MAP`, `VITE_ADSENSE_SLOT_RESULT` |
| Không đặt ở bản phát hành | `VITE_SHOW_DRAFTS` (bản xem trước vùng `draft`, chỉ cho dev, docs/content-authoring.md mục 10)          |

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

Gói tiến độ đổi `schema` (vd. gói 3 của hồ sơ Hạt, spec `alphabet`; gói 4 của mọi hồ sơ, spec `phase-2` §3): máy chủ phải
chạy bản `@study/content` mới **trước** khi app Android / iOS có bản đó phát hành. Với gói 4 điều này quan trọng hơn: mọi hồ
sơ (không chỉ Hạt) ghi ra gói 4 ngay lần lưu đầu, máy chủ cũ bỏ gói đó (chỉ ghi log "Gói của bản game mới hơn máy chủ") nên
hồ sơ ngừng đồng bộ tới khi máy chủ lên bản mới; máy chủ không đổi code, chỉ cần bản `@study/content` mới. Chiều ngược lại:
ngay khi máy chủ lên bản gói 4, mọi hồ sơ trả về đều là gói 4, nên app cửa hàng bản cũ báo "Cập nhật game để đồng bộ" cho mọi
hồ sơ (không chỉ Hạt) và không nhận gộp từ máy khác tới khi cập nhật. Chuẩn bị sẵn bản app để gửi duyệt ngay sau
`deploy-prod.sh`, cho khoảng này ngắn nhất. App cũ vẫn gửi gói 2 / 3 của nó lên và máy chủ vẫn gộp; trường cài đặt
của gói 4 (`playLimit`, `playExtra`, `littleQwerty`) thì máy chủ lấy theo dòng đang lưu (`keepNewSettings`,
`sync.service.ts`, phase-2 P2-4), nên app cũ sửa cài đặt không xoá được giới hạn giờ phụ huynh đã đặt. Bản web build cùng lúc với máy chủ trong `deploy-prod.sh` nên không lệch; app
cửa hàng thì chỉ gửi duyệt sau khi `deploy-prod.sh` của bản mới đã chạy. Hạ bản máy chủ sau khi đã có gói mới: máy chủ cũ
giữ nguyên dòng mang gói mới hơn nó, không ghi đè (`sync.service.ts`), hồ sơ đó ngừng đồng bộ tới khi lên lại bản mới.

**Gói 5 (spec `learning-loop`, design §3.4):** như gói 4, máy chủ không đổi code, chỉ cần bản `@study/content` gói 5, và phải
lên **trước** khi app cửa hàng có gói 5 (LL-Q18: app cửa hàng chỉ phát hành gói 5 một lần, khi đủ ôn thích ứng, nhiệm vụ đa dạng
+ rương, nhiệm vụ tuần). Sau `deploy-prod.sh`, mọi hồ sơ trả về là gói 5, nên app cửa hàng bản cũ (gói 4) báo "Cập nhật game
để đồng bộ" cho mọi hồ sơ tới khi cập nhật; nó vẫn gửi gói 4 lên và máy chủ vẫn gộp: thẻ ôn gói 4 được đổi sang thẻ gói 5
(`fromV4`: khoảng theo bậc 1 / 3 / 7 / 14 / 30 ngày, hệ số dễ suy từ số lần quên), rương đã nhận (`claims`) của dòng đang lưu
giữ nguyên (gói 4 không có trường này). Mất mát chấp nhận được: thẻ app cũ vừa ôn thắng theo dấu sửa và mang hệ số dễ suy từ
số lần quên, nên phần hệ số dễ thẻ đó đã học trên app mới bị mất; lần ôn sau tự chỉnh lại. Kiểm sau khi lên: `pnpm test:api`
có ca gói 5, gói 4 của app cũ gộp vào dòng gói 5, gói mới hơn máy chủ bị bỏ (`apps/server/test/sync.e2e.test.ts`, chạy ở CI
trước khi merge); trên máy chủ thật thì kiểm `/api/health` và một lần đồng bộ của tài khoản thử trả đúng `PROGRESS_SCHEMA`
của bản vừa lên (`packages/content/src/progress/types.ts`). **Sửa 2026-12-17 (learning-loop việc 12.5):** từ engagement việc 1
(`PROGRESS_SCHEMA = 6`, `types.ts:18`) `main` đã là gói 6, nên deploy `main` trả `schema: 6` chứ không phải 5; test máy chủ hiện
kiểm "gói 7 bị bỏ, dòng gói 6 giữ nguyên" (`sync.e2e.test.ts:179`) và gói 5 của app cũ vẫn gộp được (`:166`). Hai đoạn dưới áp
dụng như nhau cho gói 6 (thứ tự máy chủ trước app cửa hàng, không hạ bản).

- **Khoảng app cũ không nhận gộp dài hơn gói 4:** `deploy-prod.sh` kéo `main`, nên lần deploy đầu tiên (vì bất kỳ lý do gì)
  sau khi PR gói 5 vào `main` là máy chủ đã lên gói 5, trong khi app cửa hàng gói 5 chỉ gửi duyệt khi đủ ba phần (LL-Q18).
  Không mất dữ liệu (máy chủ vẫn gộp gói 4 gửi lên), nhưng app cũ không thấy tiến độ từ máy khác suốt khoảng đó. Chủ sản phẩm
  chọn: không deploy `main` lên máy chủ thật giữa lúc merge phần A và lúc có bản app gói 5 để gửi duyệt (sửa gấp thì deploy từ
  nhánh / tag trước gói 5), hoặc chấp nhận khoảng dài đó.
- **Sau khi gói 5 đã lên thì chỉ sửa tiến, không hạ bản:** máy chủ cũ bỏ mọi gói 5 gửi lên, và bản web cũ (build cùng máy chủ)
  đọc gói 5 trong máy là "bản mới hơn", chỉ đọc (`repo.ts` `readNewer`): trẻ chơi được nhưng tiến độ trong khoảng hạ bản không
  được lưu, tải lại là mất.

**Đồ của tuần (learning-loop việc 9.2, nhánh `feat/loop-week-decor`):** gói không đổi `schema`, nhưng luật gộp `claims` đổi:
cùng khoá tuần thì giữ `decor` của bản có đồ (`merge.ts` `firstClaim`). App bản #119 (chưa có đồ của tuần) gộp trên máy theo
luật cũ nên có thể bỏ `decor` của rương tuần máy khác đã nhận; máy chủ bản mới gộp lại thì có lại `decor`. Vì vậy deploy máy
chủ (và bản web) **trước** khi phát hành app cửa hàng có đồ của tuần, như mọi lần đổi luật gộp; không cần migration.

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

## 7a. Gói bỏ quảng cáo: chuyển khoản, SePay, Google Play, quản trị (spec `mvp-purchases`)

Mọi biến ở `.env.prod.example` (mục "Gói bỏ quảng cáo"), giá trị mẫu là **giả**. Thiếu biến của phần nào thì phần đó tắt, máy
chủ vẫn chạy và ghi một dòng log `Đang tắt: …` lúc khởi động (`apps/server/src/billing/config.ts`): chưa có `BANK_*` → không
bán chuyển khoản; chưa bật SePay → chỉ duyệt tay; chưa có Google → không xác minh Google Play.

**Giá (CC-6).** `PRICE_WEB` (59000), giá ra mắt `PRICE_WEB_LAUNCH` (39000) trong khung `LAUNCH_PRICE_FROM` /
`LAUNCH_PRICE_UNTIL` (giờ Việt Nam, `YYYY-MM-DD` hoặc `YYYY-MM-DDTHH:mm`; đặt bằng ngày mở bán và +30 ngày). Giá chốt vào đơn
lúc tạo, giữ trong 24 giờ của đơn (`ORDER_TTL_HOURS`).

**Tài khoản nhận (CC-3).** `BANK_BIN` (mã BIN NAPAS 6 số của ngân hàng, vd. MBBank 970422), `BANK_ACCOUNT_NO`,
`BANK_ACCOUNT_NAME` (không dấu), `BANK_SHORT_NAME`. Chỉ đổi ở biến môi trường (không có màn sửa), đổi xong `deploy-prod.sh`.
Sau khi đặt: tạo một đơn thử trên web, quét QR bằng **hai app ngân hàng** (việc thủ công 12.4) — QR do máy dựng theo chuẩn
VietQR (`packages/content/src/vietqr.ts`), không gọi dịch vụ ngoài.

**SePay (CC-1, CC-2, CC-5).**

1. Đăng ký SePay (gói miễn phí 50 giao dịch / tháng), liên kết tài khoản nhận ở trên.
2. Cấu hình → **Nhận diện mã thanh toán**: tiền tố `TOMO` (trùng `ORDER_CODE_PREFIX`), độ dài 6 ký tự sau tiền tố.
3. Tích hợp → **Webhook**: URL `https://<tên-miền>/api/billing/webhooks/sepay`, sự kiện "Có tiền vào", kiểu xác thực **API
   Key**; tạo khoá ngẫu nhiên (`node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`) → dán vào SePay
   và `SEPAY_API_KEY`; `SEPAY_ENABLED=true`. Tuỳ chọn: `SEPAY_IP_ALLOWLIST` = danh sách IP SePay công bố.
4. Thử: SePay có nút "Gửi thử" — máy chủ trả `200 {"success": true}`; bảng `webhook_events` có một dòng `auth_ok = true`.

**Webhook lỗi / gửi lại.** SePay thử lại 7 lần trong ~33 phút. Máy chủ chết lâu hơn thế: vào lịch sử webhook của SePay bấm
**Gửi lại** từng giao dịch (máy chủ chống trùng theo mã giao dịch SePay, gửi lại không cộng tiền hai lần). Khoản tiền không khớp
mã đơn nằm ở trang quản trị → "Giao dịch chưa khớp" để gán tay.

**Google Play (CC-12..CC-15).**

1. Play Console → app → **Kiếm tiền → Sản phẩm → Sản phẩm trong ứng dụng**: tạo sản phẩm một lần mã `no_ads` (trùng
   `GOOGLE_PLAY_PRODUCT_ID` và `VITE_PLAY_PRODUCT_ID` của app), giá 79.000đ (hoặc mức gần nhất), kích hoạt.
2. **Đăng ký chương trình phí dịch vụ 15%** (Play Console → Cài đặt → Chương trình phí dịch vụ); không đăng ký thì Google thu 30%.
3. Google Cloud Console (cùng dự án liên kết với Play Console): bật **Google Play Android Developer API**, tạo **tài khoản dịch
   vụ**, tạo khoá JSON. Play Console → **Người dùng và quyền** → mời email của tài khoản dịch vụ, cấp quyền **"Xem dữ liệu tài
   chính"** và **"Quản lý đơn hàng và gói thuê bao"** cho app.
4. Trên máy chủ: `GOOGLE_PLAY_PACKAGE` (mã app, `com.trungthong.tomo`), `GOOGLE_SERVICE_ACCOUNT_JSON` = nội dung JSON trên **một
   dòng** (không commit, không dán vào chat), `PURCHASE_ACCOUNT_HMAC_KEY` ≥ 32 ký tự ngẫu nhiên (đổi khoá là mọi
   `obfuscatedAccountId` cũ không còn khớp — đừng đổi sau khi mở bán).
5. Hoàn / huỷ: lệnh định kỳ 4:30 sáng mỗi ngày đọc Voided Purchases API và thu hồi quyền (chậm tối đa 1 ngày, CC-14).
6. Thử trên máy thật (việc thủ công 12.4): track **kiểm thử nội bộ**, thêm tài khoản Gmail vào **Kiểm thử giấy phép**, mua /
   thanh toán chờ / Khôi phục / hoàn tiền trong Play Console rồi chờ lệnh định kỳ (hoặc khởi động lại máy chủ sau 4:30).

**App Store (phase-2 việc 20.5, design §9.4).** Phần máy chủ đã có; phần app iOS còn chờ (việc 20.5 phần app, 20.6).

1. App Store Connect → app → **Mua trong ứng dụng**: tạo sản phẩm **Non-Consumable** mã `no_ads` (trùng
   `APP_STORE_PRODUCT_ID`), giá 79.000đ (hoặc mức gần nhất); **không** bật Family Sharing (đề xuất, `game-design.md` 12.2 số 12).
   Đăng ký **App Store Small Business Program** để Apple thu 15%.
2. App Store Connect → app → **Thông tin app** → **App Store Server Notifications**: URL bản thật và bản Sandbox đều là
   `https://<tên-miền>/api/billing/apple/notifications`, phiên bản **Version 2**. Nút "Request a Test Notification" gửi loại `TEST`:
   bảng `webhook_events` có một dòng `provider = 'app_store'`, `result = 'ignored'`.
3. Biến trên máy chủ (chỉ tên; giá trị không phải bí mật trừ khoá HMAC dùng chung với Google Play):
   - `APP_STORE_BUNDLE_ID`: mã app (`com.trungthong.tomo`, P2-Q39);
   - `APP_STORE_PRODUCT_ID`: mã sản phẩm (`no_ads`);
   - `APP_STORE_APP_ID`: Apple ID (dãy số) của app, ở App Store Connect → Thông tin app; bắt buộc khi nhận `Production`;
   - `APP_STORE_ENVIRONMENTS`: mặc định `Production,Sandbox` (Apple duyệt app bằng giao dịch sandbox, đề xuất); `Sandbox` khi
     chạy máy chủ thử;
   - `PURCHASE_ACCOUNT_HMAC_KEY`: dùng chung với Google Play (`appAccountToken` của StoreKit suy từ `purchaseAccountId`).
   Thiếu `APP_STORE_BUNDLE_ID` / `APP_STORE_PRODUCT_ID` / khoá HMAC thì phần App Store tắt (`POST /billing/apple/verify` trả 503,
   thông báo trả 404).
4. Máy chủ kiểm chữ ký bằng chứng chỉ gốc Apple Root CA - G3 đóng sẵn trong image (`apps/server/certs/apple/`, README ghi nguồn
   và dấu vân tay) và hỏi OCSP của Apple (`ocsp.apple.com`): máy ảo phải ra được Internet qua cổng 80. OCSP lỗi mạng thì trả 503
   (app thử lại, Apple gửi lại thông báo).
5. Hoàn / thu hồi: thông báo `REFUND`, `REVOKE` thu hồi nguồn `app_store` ngay (không cần lệnh định kỳ như Google). Gỡ migration:
   `apps/server/migrations/down/0003_app_store.sql` (chỉ khi chưa có dòng App Store).

**Quản trị (CC-18, CC-19).** Trang quản trị là `https://<tên-miền>/admin/` (app `apps/admin`, build vào image web). Cấp quyền:
người đó đăng nhập game bằng Google một lần, thêm email vào `ADMIN_EMAILS`, rồi
`docker compose -f docker-compose.prod.yml --env-file .env.prod exec server node dist/cli.js admin:grant <email>`. Bỏ quyền:
`admin:revoke <email>` (thu hồi phiên quản trị ngay). Phiên quản trị hết hạn sau 12 giờ.

**Quy trình hoàn tiền web (CC-20).** Người mua xin hoàn trong 7 ngày (hoặc tiền chuyển thừa / trùng bất kỳ lúc nào): quản trị
chuyển khoản trả tay từ app ngân hàng, rồi trên trang quản trị mở đơn → **Đã hoàn tiền** (ghi chú bắt buộc) → quyền nguồn web
bị thu hồi, ghi nhật ký. Google Play: theo chính sách của Google, quyền tự thu hồi khi Google báo huỷ.

**Dữ liệu (CC-23).** Nội dung chuyển khoản chỉ lưu trong bảng `bank_transactions` (cắt 140 ký tự), xoá sau 90 ngày với giao dịch
đã khớp; `webhook_events` giữ 90 ngày; không log nội dung, token, khoá. Gỡ migration (hiếm khi cần, sau khi sao lưu):
`apps/server/migrations/down/0001_billing.sql`.

**Phát triển.** Biến mẫu trong `.env.example`; test API dùng khoá SePay thử của `apps/server/test/app.ts`. E2E mua hàng
(`apps/game/e2e/purchases.spec.ts`, `E2E_API=1`) cần máy chủ có `SEPAY_ENABLED=true`, `SEPAY_API_KEY` trùng `E2E_SEPAY_KEY`,
`ADMIN_EMAILS` có `boss@example.com`, đã build `apps/server/dist` (lệnh `admin:grant` chạy từ máy) — trang quản trị chạy ở
cổng 4175 (`playwright.config.ts`).

## 7b. Gói nội dung tải về (spec `engagement` §8, việc 6.2)

Vùng đã duyệt và đã `release` tới người chơi dưới dạng gói tải về, không cần cập nhật app. Gói chỉ là dữ liệu (JSON + âm
thanh), ký ECDSA P-256; app chỉ nhận gói ký bằng khoá công khai có trong `PACK_KEYS`
(`packages/content/src/packs/keys.ts`). Còn chờ tên miền và máy ảo (CC-21, CC-22): chưa có thì chưa phát gói thật.

**Việc của chủ sản phẩm trước gói đầu tiên (khoá, CP-Q2, CP-Q3).** Repo **không có khoá thật nào**: `PACK_KEYS` đang rỗng, nên
app hiện **không nhận gói nào** (Góc phụ huynh ghi "Bản này chưa nhận nội dung mới.").

1. Trên máy của chủ sản phẩm, tạo **hai** cặp khoá (đang dùng + dự phòng), ghi ra **ngoài repo** (lệnh từ chối đường trong repo
   và không ghi đè tệp có sẵn):
   ```bash
   pnpm content-sources pack-keygen ~/tomo-keys/pack-a.pem ~/tomo-keys/pack-a.pub.json
   pnpm content-sources pack-keygen ~/tomo-keys/pack-b.pem ~/tomo-keys/pack-b.pub.json
   ```
2. Mỗi lệnh in một dòng `'<keyId>': {…JWK…},`: chép **cả hai** dòng vào `PACK_KEYS`, **khoá đang dùng trước, khoá dự phòng
   sau** (app chỉ nhận danh mục cho thôi dùng khoá đứng trước khoá ký nó), commit, phát hành bản app / web có khoá.
   Chỉ khoá công khai vào repo.
3. Cất khoá riêng: mã hoá bằng `age` (`age -p -o pack-a.pem.age pack-a.pem`, tương tự cho `pack-b`) và để bản mã hoá ở nơi
   ngoài máy (ổ ngoài / két mật khẩu). Mất cả hai khoá riêng thì phải phát bản app mới với khoá mới.
4. Trên Windows, quyền `0600` lệnh đặt cho tệp khoá riêng không có tác dụng: đặt thư mục khoá ở trong hồ sơ người dùng (vd.
   `C:\Users\<tên>\tomo-keys`), bỏ quyền thừa kế và chỉ cho tài khoản của mình đọc
   (`icacls C:\Users\<tên>\tomo-keys /inheritance:r /grant:r "%USERNAME%":F`), hoặc chỉ giữ bản `age` trên máy.

**Phát một lô gói** (sau `release`; chi tiết lệnh: [content-authoring.md](content-authoring.md) mục 10):

```bash
pnpm content-sources pack en 3-5 --id 2027-01-en          # ghi dist-packs/<mã gói>/ + nối packages/content/data/packs.json
export PACK_SIGNING_KEY=~/tomo-keys/pack-a.pem             # khoá đang dùng
pnpm content-sources pack-sign 2027-01-en                  # mỗi gói một lần
pnpm content-sources catalog-sign                          # dist-packs/catalog.json + .sig
# Chép thư mục gói TRƯỚC, danh mục SAU CÙNG: app thấy gói trong danh mục thì tệp của gói đã có sẵn
rsync -a --exclude 'catalog.json*' dist-packs/ <máy ảo>:~/study-gaming/deploy/packs/  # chỉ thêm, không xoá thư mục gói cũ
rsync -a dist-packs/catalog.json dist-packs/catalog.json.sig <máy ảo>:~/study-gaming/deploy/packs/
```

Commit `packages/content/data/packs.json` cùng lúc. Caddy phục vụ `deploy/packs/` ở `https://<tên-miền>/packs/`
(`docker/caddy/Caddyfile`, gắn trong `docker-compose.prod.yml`): thư mục gói lưu đệm 1 năm (`immutable`, tên theo mã gói, không
bao giờ ghi đè: sửa gói = gói mới), `catalog.json` / `.sig` là `no-cache`; trả CORS cho origin `https://localhost` của bản app.
Biến build `VITE_PACKS_ORIGIN` (`apps/game/.env.example`): gốc nơi phát cho bản app; để trống thì dùng `VITE_WEB_ORIGIN`, web
để trống = cùng tên miền. App kiểm `catalog.json` mỗi ngày một lần khi mở trang chủ, chỉ tự tải khi Wi-Fi; mạng khác thì bố mẹ
bấm "Tải (N MB)" ở Góc phụ huynh. Yêu cầu tải không kèm cookie hay mã máy / mã hồ sơ.

**Thu hồi gói.** Thêm mã gói vào `revoked` của `packages/content/data/packs.json`, chạy lại `catalog-sign`, chép `catalog.json`
+ `.sig` lên máy ảo. Lần kiểm sau, app gỡ vùng của gói và gói `requires` nó; sao và lịch ôn đã có của bé giữ nguyên. Danh mục
cũ hơn danh mục app đã nhận (`issuedAt`) bị bỏ, nên không phát lại được để gỡ lệnh thu hồi. Sau khi đã chép danh mục mới, xoá
thư mục của gói bị thu hồi trên máy ảo (`rm -r ~/study-gaming/deploy/packs/<mã gói>`) để không ai tải được nữa.

**Gói bị máy từ chối.** App nhớ gói không qua kiểm (không hợp với bản app, ký sai, tệp sai) và không tải lại tới khi dòng của gói
trong danh mục đổi hoặc bản app đổi. Sửa gói = xuất gói mới bằng `pack` với **mã đợt mới** (mã gói mới, `seq` mới; lệnh `pack`
không cho dùng lại mã đợt), không chép đè thư mục gói cũ; gói cũ bỏ khỏi `packs.json` hoặc thu hồi.

**Đổi khoá.** Lộ / nghi lộ khoá đang dùng: ký bằng khoá dự phòng từ đây, thêm `keyId` khoá cũ vào `retiredKeys` của
`packs.json`, ký lại các gói đang phát và `catalog-sign`; app thôi tin khoá cũ ngay khi nhận danh mục mới. Tạo khoá dự phòng
mới và đưa vào **cuối** `PACK_KEYS` ở bản app sau. Ngoại lệ của luật "thư mục gói không ghi đè": ký lại thì `pack.json` / `pack.json.sig`
đổi ở cùng đường mà Caddy cho lưu đệm `immutable` 1 năm, nên trình duyệt / proxy đã giữ bản cũ có thể không thấy bản mới. Khi
đổi khoá, xuất lại các gói đang phát thành **gói mới** (mã gói + `seq` mới) thay vì ký đè, rồi thu hồi gói cũ. Gói đã cài trên
máy ký bằng khoá cũ vẫn giữ, chỉ gỡ khi thu hồi (chủ sản phẩm chốt 2026-12-17).

**Cửa hàng (SP-2).** Khi phát bản app đầu tiên biết tải gói, người giữ tài khoản Google Play xem lại câu trả lời Data safety và
xếp hạng nội dung (engagement design §8.11.4). Bản iOS sau này: đối chiếu nguyên văn Apple 5.1.4 trước khi nộp (§8.11.3).

## 8. Liên kết ngoài

- **Google OAuth** (Google Cloud Console → APIs & Services): màn đồng ý OAuth (tên app, email hỗ trợ, tên miền đã ủy quyền,
  link Chính sách quyền riêng tư `https://<tên-miền>/privacy.html`; chỉ xin `openid email`). Tạo **OAuth client "Web
  application"**: Authorized JavaScript origins `https://<tên-miền>` (và `http://localhost:5173` cho dev) → client ID vào
  `GOOGLE_WEB_CLIENT_ID`. App Android: tạo thêm **OAuth client "Android"** với package name và SHA-1 của khoá ký (chứng chỉ
  ký ứng dụng của Google Play + khoá upload) — app vẫn gửi ID token có `aud` = Web client ID (spec mvp-android).
- **Đăng nhập với Apple** (phase-2 việc 20.4): trên Apple Developer bật capability "Sign in with Apple" cho App ID
  `com.trungthong.tomo` (P2-Q39); đặt `APPLE_CLIENT_IDS=<bundle ID>` (identity token của app iOS có `aud` = bundle ID). Máy chủ
  tải khoá công khai ở `https://appleid.apple.com/auth/keys` (giữ 24 giờ, `kid` lạ thì tải lại tối đa mỗi phút): máy ảo phải
  gọi ra được tên miền này; tải lỗi mà chưa có khoá thì `POST /api/auth/apple` trả 503. Không có khoá bí mật nào (không dùng
  client secret / khoá `.p8` vì máy chủ chỉ kiểm identity token). Khi có bản iOS: thêm origin của Capacitor iOS
  (`capacitor://localhost`, trừ khi đổi `iosScheme`) vào `CORS_ORIGINS`. Người dùng chọn ẩn email thì tài khoản mang email
  `…@privaterelay.appleid.com`; thư OTP gửi tới địa chỉ này chỉ tới nơi khi tên miền gửi của Resend được khai ở "Sign in with
  Apple for Email Communication" (**đề xuất**, chờ chốt, `docs/dod/apple-signin-server_2026-12-15.md`).
- **Resend**: thêm tên miền gửi, tạo các bản ghi DNS SPF / DKIM (và DMARC) theo trang Domains của Resend, chờ "Verified"; tạo
  API key chỉ quyền gửi → `RESEND_API_KEY`; `MAIL_FROM=Tomo <no-reply@<tên-miền>>`.
- Trang yêu cầu xoá tài khoản cho Google Play Data safety: `https://<tên-miền>/delete-account.html`.
- Webhook SePay trỏ về `https://<tên-miền>/api/billing/webhooks/sepay` (mục 7a).
- App Android gọi API bằng `VITE_WEB_ORIGIN` (spec `mvp-android`); `CORS_ORIGINS` phải có `https://localhost` (origin của
  Capacitor).
