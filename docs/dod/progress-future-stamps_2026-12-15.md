# Dấu sửa ở tương lai, trần `skipTries` và trần cỡ gói sau gộp

Fix bug, 2026-12-15 (chủ sản phẩm chốt 2026-12-15 và 2026-12-16; sửa theo review vòng 1–3, ngày sửa 2026-12-16). Nguồn:
engagement design §2.1–2.2 (`.kiro/specs/engagement/design.md`). Nhánh `fix/progress-future-stamps` từ `origin/main`
(`6770db0`), chưa commit.

## Đã làm

- Triệu chứng: máy chạy giờ trước ghi `updatedAt` ở tương lai; bản đó thắng mọi bản sửa thật sau nó (`latest` trong
  `packages/content/src/progress/merge.ts`) cho tới ngày đó. Nguyên nhân: `stamp()` của `migrate.ts` nhận mọi ISO.
- `migrateProgress(raw, now, future = 'clamp')` (`now` bắt buộc): dấu muộn hơn `now` + 5 phút (`FUTURE_STAMP_SLACK_MS`) kẹp về
  `now`; `'missing'` thì thành `MISSING_STAMP_AT`. Áp cho mọi trường gộp theo bản sửa sau cùng: `profile`, `settings`, thẻ `srs`
  (gói 5 và 2…4), `decor.room`, `energy`. `mergeProgress` không đổi.
- Máy chủ `SyncService`: đọc `Clock` một lần cho cả yêu cầu, trả `serverNow` (trường tuỳ chọn mới của `SyncResponseV1`); dòng
  đang lưu và gói trả về đọc bằng `'missing'` (dòng cũ mang dấu tương lai thua mọi bản gửi lên); `checkSize` kiểm byte và số thẻ
  của gói sau gộp trước khi UPDATE, quá thì 413 `doc_too_large`, rollback cả giao dịch.
- Máy chạy giờ trước (cách (a)): `account/sync.ts` ghi giờ máy lúc gửi. `clockOffset` (`store.ts`) = giờ máy lúc gửi −
  `serverNow`; `serverNow` sai dạng hoặc lệch quá một năm (`CLOCK_OFFSET_MAX_MS`) thì giữ độ lệch cũ, lệch ≤ 5 phút thì bỏ độ
  lệch. `receiveSyncedDocs` dời mọi dấu do chính máy ghi mà chưa dời (`shiftOwnStamps`, sau mốc `clockShiftedTo`), lưu
  `clockOffsetMs` + `clockShiftedTo` trong trạng thái máy (`repo.ts`), mốc không lùi. `docsForSync` dời dấu sau mốc theo độ
  lệch đã lưu. Gói nhận từ máy chủ kẹp theo `serverNow` khi đọc được.
- Hai tab: `mergeFile` dời bên có mốc cũ hơn trong khoảng giữa hai mốc trước khi gộp; `shiftReplayed` dời dấu của hành động
  chưa lưu trong khoảng (mốc − độ lệch, mốc].
- Game kẹp theo giờ máy khi đọc SQLite (`readProgressRows`, `readNewer`, `saveProgress`).
- `energy.at` không kẹp: `settle` (`energy.ts`, `FUTURE_MAX_MS`) coi `at` xa hơn một ngày là đầy, gần hơn thì đèn chưa hồi tới
  mốc đó (như giờ máy lùi, design §6).
- `skipTries` khi đọc (`readSkipTries`): bỏ khoá ngày muộn hơn ngày của `now` + 1; giữ 14 khoá ngày gần nhất; tối đa 20 mã mỗi
  ngày, mã vùng có trong nội dung (`regions`, kể cả `draft`) giữ trước, mã lạ bị bỏ trước, kết quả tăng dần; bỏ mã dài hơn 32
  ký tự. Cắt khi đọc, gộp vẫn là hợp.
- 413 phía máy: `account.syncError = 'too_large'` (lưu `account_state`); Góc phụ huynh (`SettingsView`) và màn Tài khoản
  (`AccountView`) hiện câu mới `phrases.accountTooLarge` "Dữ liệu quá lớn, chưa đồng bộ được."; dải báo của trẻ (`App.vue`)
  không đổi.
- Test mới / sửa:
  - `migrate.test.ts`: kẹp mọi trường, ngưỡng 5 phút, thẻ gói 4, `'missing'`, trần 14 / 20 / 32, mã thật giữ trước, khoá 2027
    không đẩy hôm nay ra (`canTrySkip` false), `shiftOwnStamps` (máy mình / máy khác, khoảng, không có phòng / đèn).
  - `merge.test.ts`: chưa kẹp thì bản tương lai thắng; kẹp rồi bản sửa thật thắng (hai thứ tự); hai lần đồng bộ của máy chạy
    giờ trước có / không dời.
  - `store.test.ts`: Thử vượt vùng (phủ `store.ts`); sửa lúc chờ phản hồi + nhận lại không dời thêm (luỹ đẳng) + mở lại DB +
    phản hồi sau bị mất + `serverNow` hỏng / lệch quá một năm + máy đã đúng giờ; dời cả bản sửa offline cũ hơn giờ máy chủ, dấu
    máy khác giữ; đồng hồ chỉnh lại; gói máy chủ kẹp theo `serverNow`; `clockOffset` (dạng sai, ±1 năm); ba case hai tab (tab
    khác sửa lúc chờ, tab này chưa biết lần dời + hành động chưa lưu, tab kia lưu sau bằng trạng thái máy cũ). 2 test cũ chỉnh
    giờ đọc cho khớp dấu sửa của chúng.
  - `repo.test.ts` +1, `storeSync.test.ts` +1, `session.test.ts` (413 → `too_large`, lưu lại), `AccountView.test.ts` và
    `SettingsProfile.test.ts` (hiện câu quá lớn).
  - `apps/server/test/sync.e2e.test.ts`: kẹp + gửi lại gói đã dời sau khi dev-2 sửa; dòng cũ mang dấu tương lai thua bản gửi
    lên; 413 khi gói sau gộp quá byte / quá số thẻ; test cũ đầu file thêm `serverNow`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Mọi điểm chốt 2026-12-15 / 2026-12-16 có code và test (xem "Đã làm") |
| 2 | Test xanh | Chưa đạt | `packages/content`: 54 file, 971 passed. `apps/game` `src/progress` + `src/account` + `AccountView` + `SettingsProfile`: 11 file, 196 passed; `App.test.ts` + `views.test.ts` + 2 file trên: 4 file, 118 passed (lần chạy đủ trước đó: 3 đỏ ở `scripts/release-audio.test.ts`, `scripts/split-audio-pack.test.ts`, symlink / tar trên Windows, không liên quan diff). `apps/server` unit: 58 passed. E2E máy chủ (`test:api`) chưa chạy: Docker daemon không trả lời |
| 2a | Độ phủ 100% file bị đổi | Chưa đạt | `migrate.ts`, `types.ts`, `phrases.ts`: 100% dòng (177/177). `repo.ts`, `store.ts`, `account/sync.ts`, `account/state.ts`: 100% dòng. `AccountView.vue`, `SettingsView.vue`: 100% dòng (281/281). `sync.service.ts` chỉ phủ bằng E2E (cần PostgreSQL), chưa đo |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm typecheck` 5 project Done; `prettier --check` file đổi sạch |
| 3 | Chơi không cần mạng | Không đổi | Chỉ đổi luật đọc gói / đồng bộ, không thêm file |
| 4 | Song ngữ, giọng đọc | Đạt | Câu mới `accountTooLarge` có trong `pnpm speech-list` (12168 đoạn). Chưa chạy `tools/tts`: dùng giọng của máy cho câu này |
| 5 | Nhóm tuổi | Không đổi | Không đổi cấu hình nhóm tuổi |
| 6 | Nội dung bài học | Không đổi | Không đổi nội dung |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không log thêm; trần `skipTries` và trần gói sau gộp chặn phình; kẹp theo giờ máy chủ, không tin giờ client; câu lỗi chỉ ở chỗ của phụ huynh |
| 9 | Cấu hình, build | Đạt | Không biến mới; `pnpm --filter @study/content build` xanh. `pnpm build` toàn repo chưa chạy |
| 10 | Chạy thật, E2E | Không đổi | Chỉ thêm một dòng chữ trạng thái ở Góc phụ huynh / Tài khoản (có unit test); không đổi luồng |
| 11 | Tài liệu | Đạt | `.kiro/specs/engagement/design.md` §2.1, §2.2; `docs/ai/00-overview.md` |
| 12 | Self review | Đạt | Đọc lại diff; 3 chỗ tự sửa (bỏ `!` trong `readSkipTries`; test merge hai lần đồng bộ đổi giờ lần 2 để không thắng nhờ so `updatedBy`; test tab khác đặt giờ nhận sau bản sửa của tab kia) |
| 13 | Review + phản biện | Đạt | 3 vòng; không còn Critical / High mở (vòng 1 có 1 High, đã sửa; vòng 2, 3: 0 Critical / 0 High) |
| 14 | Bảo mật | Chưa đạt | chờ review |
| 15 | CI xanh | Chưa đạt | chờ CI (chưa push) |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `main...` (chưa commit) | 0 | 1 (máy chạy giờ trước thắng mỗi lần đồng bộ, 3/3 STANDS, đã sửa theo cách (a)) | — | 1 (dòng cũ có mốc tương lai được kẹp mới mỗi lần lấy về) | 0 |
| 2 | thay đổi sau vòng 1 | 0 | 0 | 2 (kẹp về `serverNow` làm bằng dấu; phản hồi bị mất gửi lại mốc tương lai — đã sửa) | 5 (L3 để vòng 3; L4 kiểm `serverNow`; L5 413 → `too_large`; L7 test mở lại DB; còn lại sửa trong các mục trên) | 0 |
| 3 | thay đổi sau vòng 2 | 0 | 0 | 3 (bản sửa cũ hơn độ lệch không được dời → dời mọi dấu của máy mình theo mốc; trần độ lệch một năm; câu `too_large` cho phụ huynh — đã sửa) | 4 (L3 dòng cũ → `'missing'`; L6 gói máy chủ kẹp theo `serverNow`; L7 test luỹ đẳng / offline / tab lưu sau; L4–L5 xử lý bằng mốc, phần còn lại ghi rủi ro) | 0 |

## Còn lại

- Chạy `pnpm --filter @study/server test:api` (cần PostgreSQL, `docker compose up -d db`) để xác nhận các test E2E mới và đo độ
  phủ `sync.service.ts`.
- Chạy `tools/tts` cho câu `accountTooLarge` (hiện dùng giọng của máy).
- Rủi ro còn lại (ghi ở design §2.1): hành động chưa lưu lâu hơn độ lệch lúc tab kia dời thì không được dời; đồng hồ chỉnh lại
  rồi lại chạy trước nhưng ít hơn lần trước thì dấu mới không được dời; lần dời đầu tiên (chưa có mốc) dời cả dấu ghi lúc đồng
  hồ còn đúng; lần đồng bộ đầu tiên (chưa biết độ lệch) vẫn gửi mốc tương lai và máy chủ kẹp về giờ của nó.
- Gói sau gộp quá trần trả 413 cho cả lần đồng bộ: máy đó sẽ lặp lỗi cho tới khi gói nhỏ lại (cùng hành vi với gói gửi lên quá
  trần); phụ huynh thấy câu báo.
- `energy.at` không kẹp (xem "Đã làm").
