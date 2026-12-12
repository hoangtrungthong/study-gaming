# Gói tiến độ `schema: 4` (phase-2 việc 1)

Ngày 2026-12-11. Feature (nền dữ liệu, chưa có màn hình). Spec `phase-2` design §3 (§3.2), việc 1.1–1.3 trong
`.kiro/specs/phase-2/tasks.md`; chủ sản phẩm đã chốt X-2 (nâng một lần) và E-1 (giới hạn giờ trong `settings`)
(requirements P2-3, PR #48); ba điểm mở sau review chủ sản phẩm chốt cùng ngày (requirements P2-4). Nhánh `feat/progress-schema4` từ `origin/main` (`0e5482d`). Chưa commit
(`git log --oneline origin/main..HEAD` rỗng), mọi thay đổi còn trong cây làm việc.

## Đã làm

1. **Gói 4 (1.1).** `packages/content/src/progress/types.ts`: `PROGRESS_SCHEMA = 4`, `ProgressDocV4` thêm `typingBest?`
   (`TypingBest`: `wpm`, `accuracy`, `at`) và `decor?` (`DecorState`: `bonus`, `room`); `SlotId` tạm là `string` tới khi
   P2-D có `SLOTS`. `schemaOf` trả 4 cho mọi hồ sơ, kể cả Hạt (P2-Q28 (a)).
   - `migrate.ts`: đọc gói 1…4, gói 5 trở lên là `'newer'`. Gói 2 / 3 lên 4 không thêm trường nào. `typingBest` hỏng
     (âm, NaN, `at` sai) hoặc ngoài khoảng (wpm > 200, độ chính xác ngoài phân số 0…1, P2-4) thì bỏ. `decor`: đồ thưởng có lúc nhận sai thì bỏ đồ đó, ô chỉ giữ giá trị chuỗi, khoá
     `__proto__` bị bỏ (qua `entries`), thiếu `room` thì phòng trống mang dấu sửa sớm nhất.
   - `merge.ts`: `typingBest` ngoài khoảng coi như không có (`validTypingBest`); còn lại lấy wpm cao hơn, bằng thì độ chính xác cao hơn, vẫn bằng thì lần lập sớm hơn. `decor.bonus`
     hợp, giữ lúc sớm hơn; `decor.room` sửa sau cùng cả khối. Trường thiếu ở một bên là phần tử trung hoà, nên vẫn giao
     hoán, kết hợp, gộp lại không đổi. Gói chưa dùng tới các trường mới giữ nguyên hình dạng JSON.
2. **Cài đặt mới (1.2).** `apps/game/src/settings.ts`: `playLimit?: number | null`, `playExtra?: 10 | 15 | 20`,
   `littleQwerty?: boolean`. `parseSettings` chỉ giữ giá trị hợp lệ theo nhóm (`PLAY_LIMIT_CHOICES`), thiếu hoặc sai thì
   bỏ (= mặc định). Cây chọn 45 / 60 / 90 phút, Chồi 30 / 45 / 60 (P2-4). `assignSettings` nạp cài đặt hồ sơ vào `settings` phản ứng và xoá trường tuỳ chọn hồ sơ mới không có;
   `store.ts` dùng nó khi đổi hồ sơ (không mang giới hạn giờ của hồ sơ trước sang hồ sơ sau).
3. **Máy chủ (1.3, P2-4).** Gói app trước gói 4 (`schema` < 4) gửi lên thì `sync.service.ts` gọi `keepNewSettings`
   (`merge.ts`) trước khi gộp: `playLimit`, `playExtra`, `littleQwerty` (`SETTINGS_V4_KEYS`) lấy theo dòng đang lưu, nên
   app cũ sửa cài đặt không xoá giới hạn giờ phụ huynh. Đây là thay đổi code máy chủ duy nhất. `apps/server/test/sync.e2e.test.ts`:
   app cũ sửa cài đặt sau vẫn giữ ba trường, gói 4 bỏ giới hạn thì bỏ được; gói 3 của Hạt lưu thành 4; gói 4 có
   `typingBest`, `decor`, cài đặt mới lưu được và hai máy gộp đúng luật; gói 5 bị bỏ, dòng giữ nguyên byte; dòng gói 3
   máy chủ cũ đã lưu trả về là 4 mà không ghi lại; gói 1 / 2 lên 4.
4. **Tài liệu.** `docs/deploy.md` (máy chủ trước app, khoảng app cũ báo "Cập nhật game"), `docs/ai/00-overview.md`,
   `docs/feature-checklist.md`, `tasks.md` đánh dấu 1, 1.1–1.3.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §3.2: `PROGRESS_SCHEMA = 4`, `schemaOf` trả 4, đọc 1…4, gói 5 `'newer'`, luật gộp `typingBest` / `decor`, ba trường cài đặt. Test: `migrate.test.ts`, `merge.test.ts`, `settings.test.ts`, `repo.test.ts`, `store.test.ts`, `sync.e2e.test.ts`. Ba điểm mở (app cũ xoá cài đặt, đơn vị / trần `typingBest`, số phút của Cây) đã làm theo P2-4 |
| 2 | Test xanh | Đạt | Trong Docker: content `35 files, 704 passed`; game `100 files, 996 passed` (hai lần chạy trước đỏ 1 ca khác nhau mỗi lần ở test Đèn Pin của `WriteView` / `SentenceView` khi máy chung tải nặng; chạy riêng hai file xanh, hai lần chạy đủ cuối xanh); máy chủ (unit + API, Postgres riêng tạm thời) `17 files, 183 passed`. Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: 6 file code bị đổi (`store.ts`, `settings.ts`, `sync.service.ts`, `merge.ts`, `migrate.ts`, `types.ts`) đều 100% |
| 2b | Lint, typecheck | Đạt | `pnpm lint` 0 lỗi 0 cảnh báo; `pnpm typecheck` 5 gói xanh; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Không thêm file tĩnh; gói vẫn lưu SQLite trên máy như trước |
| 4 | Song ngữ, giọng đọc | Không đổi | Không có chữ / lời đọc mới |
| 5 | Nhóm tuổi | Đạt | `PLAY_LIMIT_CHOICES` theo bốn nhóm; test bảng nhóm × giá trị trong `settings.test.ts`. Hạt cũng lên gói 4 (test `migrate.test.ts`, `store.test.ts`) |
| 6 | Nội dung bài học | Không đổi | Không đụng dữ liệu bài học |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng `ads/`, `billing/` |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không thêm dữ liệu cá nhân: `typingBest` là số + thời điểm, `decor` là mã đồ / mã ô. Không thêm log. Đầu vào từ máy chủ / máy khác lọc như trường cũ (bỏ `__proto__`, số không hữu hạn, chuỗi sai) |
| 9 | Cấu hình, build | Đạt | Không biến mới. `pnpm build` xanh (gồm PWA) |
| 10 | Chạy thật, E2E | Không đổi | Không đổi giao diện; luồng gói được phủ bằng unit + test API. Không chạy `pnpm e2e` |
| 11 | Tài liệu | Đạt | `tasks.md` 1, 1.1–1.3 `[x]`; `docs/deploy.md`, `docs/ai/00-overview.md`, `docs/feature-checklist.md` |
| 12 | Self review | Đạt | Tự đọc diff, sửa 3 chỗ: `Object.assign` khi đổi hồ sơ để lại trường tuỳ chọn của hồ sơ trước (thêm `assignSettings`), `beforeEach` của `store.test.ts` không xoá trường tuỳ chọn, ca test máy chủ hoà dấu sửa cài đặt |
| 13 | Review + phản biện | Đạt | 3 vòng (mục Review). Finding High của vòng 1 (3/3 `STANDS`) đã sửa theo P2-4 (a); vòng 3 review bản sửa: 0 Critical, 0 High. Không còn Critical / High mở |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical, 0 High; 2 Medium (một trùng finding High ở mục 13, đã sửa; một là gói đã gộp trên máy chủ không có trần tổng, có từ trước), 4 Low. Ghi ở "Còn lại" |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff origin/main` (đúng sai + thiết kế, test, bảo mật: 3 reviewer) | 0 | 1 | 6 | 13 | 0 (High: 3/3 `STANDS`) |
| 2 | Phần sửa sau vòng 1 (`repo.ts`, test mới, `deploy.md`) | 0 | 0 | 1 | 2 | — |
| 3 | Bản sửa theo P2-4 (`keepNewSettings`, `sync.service.ts`, `validTypingBest`, `PLAY_LIMIT_CHOICES.cay`, test) | 0 | 0 | 1 | 4 | — |

- Vòng 1 đã sửa: `docs/deploy.md` ghi khoảng app cũ báo "Cập nhật game" ngay khi máy chủ lên gói 4; thêm test máy chủ cho
  dòng gói 3 đã lưu; thêm tính chất "không giảm kỷ lục, không mất đồ thưởng" và mẫu hoà dấu sửa phòng (`mayD`) vào
  `merge.test.ts`; test ghi / đọc gói 4 đủ trường qua SQLite (`repo.test.ts`).
- Vòng 2: Medium "`toGameDoc` kiểm theo nhóm của hồ sơ làm mất `playLimit` hợp lệ khi gộp" đúng, đã bỏ thay đổi đó (giữ
  `toGameDoc` như cũ); Low trỏ tới file DoD chưa có: nay đã có.
- Vòng 3: bản sửa đóng đúng đường chủ sản phẩm chọn (giá trị gói 4 đã có trên máy chủ, rồi app cũ sửa sau), không đổi tính
  chất của `mergeProgress` (`keepNewSettings` chạy ngoài nó). Medium và Low còn lại ghi ở "Còn lại", điểm 1.

## Còn lại

1. **Giới hạn của bản sửa P2-4 (a), vòng 3.** `keepNewSettings` chỉ chép được trường đã có trên dòng máy chủ:
   - (Medium) Máy gói 4 đặt `playLimit` khi mất mạng (dấu T2), app cũ sửa cài đặt (dấu T3 > T2) và đồng bộ **trước**: khối
     cài đặt của app cũ lên máy chủ, rồi khối T2 của máy mới thua khi gộp, `playLimit` mất. Hồ sơ do app cũ đồng bộ lần đầu
     cũng vậy. Cách đóng hẳn: khối cài đặt phụ huynh có dấu sửa riêng (P2-E), hoặc dòng máy chủ ghi khối thắng đến từ gói cũ.
   - (Low) Máy gói 4 xoá / đổi giới hạn khi mất mạng, app cũ sửa sau và đồng bộ trước: giá trị cũ của dòng quay lại (thiên
     về an toàn: giới hạn còn bật).
   - (Low) Dòng máy chủ không đọc được (`'invalid'`): gói cũ thay cả dòng, không giữ trường gói 4 (như mọi trường khác).
   - (Low, có từ trước) So JSON với `jsonb` (`sync.service.ts`) gần như luôn khác do Postgres xếp lại khoá, nên đồng bộ không
     đổi gì vẫn ghi dòng.
   - (Low) Kỷ lục > 200 wpm bị bỏ không báo; màn ghi kỷ lục ở việc 4 phải tự chặn trước khi lưu.
2. **Đã làm tạm, không cần quyết:** khi wpm và độ chính xác bằng nhau, giữ lần lập sớm hơn (để gộp giao hoán).
3. **Để cho P2-E (việc 18.2):** đổi nhóm tuổi thì `playLimit` không hợp nhóm mới chỉ bị ẩn khi đọc (`settingsOf`), vẫn
   nằm trong gói và hiện lại khi đổi về; `settings` phản ứng có thể giữ giá trị cũ trong phiên. Design §8.3 muốn bỏ hẳn.
   Đổi nhóm tuổi trong Cài đặt hiện không qua cổng với Chồi / Cây.
4. **Từ trước, không do thay đổi này:** gói đã gộp trên máy chủ không có trần byte / số khoá tổng (chỉ kiểm từng gói gửi
   lên); `decor.bonus` thêm một chỗ khoá tự do như `levels`, `srs`. Mã đồ thưởng chưa kiểm theo danh mục (P2-D).
5. Các test khác còn reset `settings` bằng `Object.assign` (`App.test.ts`, `games/*.test.ts`…): chưa sao vì không test nào
   đặt trường tuỳ chọn; khi P2-E thêm test thì đổi sang `assignSettings`.
6. Test API chạy trên Postgres tạm (container riêng, không dùng `docker compose`), CI chạy lại bằng `pnpm test:api`.
