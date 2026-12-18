# Test "Chơi lại" của TypingView đỏ chập chờn

Ngày 2026-12-18, fix test. Nguồn: một lượt `npx vitest run --coverage --maxWorkers=1` ở `apps/game` trong Docker báo
1740 passed, 1 failed, ca đỏ là "Chơi lại" của `apps/game/src/games/typing/TypingView.test.ts`. Không có thông báo lỗi.
Chạy riêng thì 3/3 xanh, CI chưa thấy. Nhánh `fix/typing-view-test-flake` (từ `origin/main` `afae2eb`), chưa commit.

## Đã làm

- **Không tái hiện được.** Đã thử:
  - chạy cả file 6 lần với `--sequence.shuffle --sequence.seed=1..6`: 9/9 mỗi lần;
  - lặp riêng ca "Chơi lại" 150 lần trong một tiến trình (sửa tạm `{ repeats: 150 }`, đã bỏ), mỗi lần một bài ngẫu nhiên
    khác (`Math.random`): xanh;
  - lặp 150 lần như trên, có độ phủ và 24 tiến trình `yes` chiếm CPU (máy 20 nhân): xanh, 150 lần hết 2,2 s;
  - chạy lại đúng lệnh gốc `npx vitest run --coverage --maxWorkers=1` cả bộ: **1740 passed, 1 failed**, nhưng ca đỏ là
    `src/packs/storePolicy.test.ts` "cả app chỉ có một chỗ v-html…" (`Test timed out in 5000ms`, 5349 ms). Ca này đọc
    đồng bộ cả cây `src/` qua ổ gắn từ Windows. Ca "Chơi lại" chỉ mất 79 ms, cả file TypingView dưới 200 ms mỗi ca.
- **Đọc code, không thấy chỗ phụ thuộc giờ thật hay thứ tự:** sau `typeAll`, `finish()` đọc `roundWin` sau một `nextTick`
  và `flushPromises` (hẹn giờ thật, `@vue/test-utils` giữ bản gốc nên đồng hồ giả không chặn) đã chờ xong trước khi xoá
  `said()`. `ResultPanel` chỉ tự đọc khi có lời báo Đèn Năng Lượng (test không cấp) hoặc lời mời Đèn Pin (chỉ khi còn ≤ 1
  Đèn Pin, `beforeEach` đặt 3). "Chơi lại" gọi `leave(..., interstitial=false)` nên đi tiếp ngay. Hẹn giờ thật còn lại
  (nảy phím 180 ms, tiếng sao) không đọc gì; jsdom không có `AudioContext` nên `playSfx` không làm gì. Kho tiến độ của
  khối đồng hồ được `disposeProgress` trả về mặc định. Mỗi file chạy cô lập nên trạng thái không rò từ file khác.
- **Kết luận có điều kiện:** nguyên nhân khả dĩ nhất là hết giờ 5 s khi máy tải nặng (cùng lớp lỗi đã ghi ở
  `alphabet-voice-e2e_2026-12-11.md`, `ui-age_2026-12-11.md`, `play-asset-delivery_2026-12-10.md`), nhưng không có bằng
  chứng ca này chậm. Không tăng giờ chờ.
- **Làm chắc test, không nới** (`TypingView.test.ts`):
  - `typeAll` kiểm bảng kết quả đã hiện ở cuối vòng: lần sau có đỏ thì báo đúng chỗ, không thành `TypeError` ở bước sau;
  - sau "Chơi lại" kiểm `said().map((s) => s[0])` bằng đúng `[typingIntro]` thay vì `said()[0]![0]`: chặt hơn (đúng
    một lời sau khi bấm), và khi đỏ in cả danh sách lời thay vì `Cannot read properties of undefined`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Chưa đạt | Không tái hiện được nên không có test đỏ trước bản sửa. Bản sửa chỉ làm assert chặt hơn và báo lỗi rõ hơn; xem "Còn lại" |
| 2 | Test xanh | Đạt | Docker, `--coverage --testTimeout=60000 --maxWorkers=1`: `apps/game` 162 file, 1741/1741; `packages/content` 1093/1093; `tools/content-sources` 219/220, đỏ `decompress.test.ts` bzip2 (lỗi môi trường container đã biết). `TypingView.test.ts` 3 lượt xáo thứ tự 9/9. Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | Chỉ đổi file test. `node scripts/coverage-changed.mjs origin/main`: "Không có file code nào cần đo", mã thoát 0 |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm -r typecheck` 5 gói Done, `pnpm format:check` "All matched files use Prettier code style!" |
| 3 | Chơi không cần mạng | Không đổi | Chỉ đổi test |
| 4 | Song ngữ, giọng đọc | Không đổi | Chỉ đổi test |
| 5 | Nhóm tuổi | Không đổi | Chỉ đổi test |
| 6 | Nội dung bài học | Không đổi | Chỉ đổi test |
| 7 | Quảng cáo, mua bán | Không đổi | Chỉ đổi test |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Chỉ đổi test |
| 9 | Cấu hình, build | Không đổi | Chỉ đổi test |
| 10 | Chạy thật, E2E | Không đổi | Không đổi gì người dùng thấy |
| 11 | Tài liệu | Đạt | Báo cáo này; không tài liệu nào lệch |
| 12 | Self review | Đạt | Đọc lại diff, 0 chỗ phải sửa |
| 13 | Review + phản biện | Đạt | 1 vòng, 0 Critical / High (xem bảng) |
| 14 | Bảo mật | Đạt | 1 reviewer riêng: không có finding |
| 15 | CI xanh | Chưa đạt | Chưa commit / push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff` (chưa commit) | 0 | 0 | 0 | 2 | 0 |
| 1 (bảo mật) | `git diff` (chưa commit) | 0 | 0 | 0 | 0 | 0 |

Low chưa sửa: (1) ca "Chơi lại" chỉ so phần đầu của lời (có thể so cả lời như dòng 69); (2) `typeTimed` của khối đồng
hồ cũng có vòng 200 bước mà không kiểm bảng kết quả ở cuối.

## Còn lại

- Không tái hiện được ca "Chơi lại". Cần thông báo lỗi của lần đỏ (hoặc log CI) để kết luận; với assert mới, lần đỏ sau
  sẽ in rõ lời nào chen vào hoặc bước nào chưa xong.
- `src/packs/storePolicy.test.ts` hết giờ 5 s ở lượt cả bộ có độ phủ trong Docker (5349 ms); `theme/tokens.test.ts`
  (4351 ms) và `App.test.ts` (4508 ms) cũng sát ngưỡng. Cần chủ repo chọn: đặt giờ chờ riêng cho các ca quét file, đổi
  cách quét, hay giữ `--testTimeout=60000` khi chạy cả bộ ở máy này.
