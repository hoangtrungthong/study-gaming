# Luyện gõ: tốc độ và kỷ lục (phase-2 việc 4)

Ngày 2026-12-12, feature. Nguồn: `.kiro/specs/phase-2/` (requirements P2-Q8 (a), P2-4 (2), Yêu cầu 3; design §2.5, §12 A-3;
tasks việc 4). Nhánh `feat/typing-speed`, rẽ từ `origin/main` `cdcaf0e`. Chưa commit: phiên chính commit và push.

## Đã làm

- **Chồi, công tắc "Đếm giờ"** (A-3):
  - Công tắc nằm trên `TypingHomeView.vue` (`typing-clock-switch`, `role="switch"`), mặc định tắt.
  - Bật thì `TypingView.vue` hiện thời gian và kỷ lục giờ của bài. Đồng hồ chạy từ phím đầu tiên (`TypingGame.elapsedMs`,
    `now` tiêm được).
  - Xong bài thì Tomo đọc thời gian, và đọc "Kỷ lục giờ mới" khi phá kỷ lục. Sao vẫn theo số lỗi.
  - Công tắc và kỷ lục giờ chỉ lưu trên máy (`DeviceStateV1.typingClock`, `setTypingClock` / `saveLessonTime`), vì gói 4
    không có trường cho chúng.
- **Cây, "Thử thách tốc độ"**:
  - Nút trên góc Luyện Gõ, kèm dòng kỷ lục. Chưa xong bài nào thì nút khoá và Tomo giải thích.
  - Màn `TypingSpeedView.vue` và luật `TypingSpeed.ts`:
    - 60 giây tính từ phím đầu. Từ đã duyệt chỉ gồm phím đã học (`learnedTypingKeys`); chưa có từ nào thì gõ từng chữ.
    - Từ / phút = (chữ đúng / 5) / phút, tối đa 200. Độ chính xác là phân số 0…1.
    - Đồng hồ dừng khi App giữ trò (`gamePaused`). App bị ẩn giữa lượt thì giữ trò (`onVisibility` của `App.vue`).
  - Kỷ lục `typingBest` ghi bằng `recordTypingBest` (`progress/merge.ts`, cùng luật gộp) qua `saveTypingBest`. Không gõ
    đúng chữ nào thì không ghi.
  - Mã `typing-speed` không ghi sao (`isStarLevel`). `ResultPanel` có `stars` tuỳ chọn (không hiện hàng sao).
  - `App.vue` mở thử thách bằng `playTypingSpeed` (chế độ `'free'`); `registry.ts` có thêm `typingSpeedView`.
- **Câu đọc mới** trong `phrases.ts`: 13 câu `typingClock*` / `typingTime*` / `typingSpeed*`.
- **E2E** `e2e/typing.spec.ts`: thêm hai ca, Chồi bật đồng hồ và Cây Thử thách tốc độ (dùng `page.clock`).
- **Tài liệu**: `tasks.md` việc 4, `docs/game-design.md` (bảng nhóm tuổi, câu hỏi 12.2 số 8),
  `docs/feature-checklist.md`, `docs/ai/00-overview.md`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | P2-Q8 (a) và Yêu cầu 3.1 có test: luật đo bằng đồng hồ giả (`TypingSpeed.test.ts`, `TypingGame.test.ts`), lưu / gộp kỷ lục (`merge.test.ts`, `store.test.ts`), màn (`TypingSpeedView.test.ts`, `TypingView.test.ts`, `TypingHomeView.test.ts`, `App.test.ts`). P2-4 (2): độ chính xác là phân số, wpm tối đa 200 |
| 2 | Test xanh | Đạt | Docker, `--maxWorkers=1`: game `113 files, 1182 passed`; content `36 files, 734 passed`. 0 đỏ, không `skip` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs cdcaf0e`: 15 file đều 100% (vd. `TypingSpeedView.vue` 46/46, `store.ts` 332/332, `merge.ts` 26/26) |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm -r typecheck`, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Không có tài nguyên mới; màn mới nằm trong chunk đã precache (`precache 464 entries`) |
| 4 | Song ngữ, giọng đọc | Chưa đạt | 13 câu mới nằm trong `phrases` nên `pnpm speech-list` tự lấy. Chưa tạo âm thanh (`tools/tts`), chưa có người nghe duyệt (việc 6 của phase-2); tạm dùng giọng của máy |
| 5 | Nhóm tuổi | Đạt | Mầm không có đồng hồ. Chồi có công tắc. Cây có thử thách. Hạt không vào góc. Có test cho từng nhóm (`TypingHomeView.test.ts`, `TypingView.test.ts`, `App.test.ts`) |
| 6 | Nội dung bài học | Không đổi | Chỉ dùng từ đã duyệt qua `typingWords` |
| 7 | Quảng cáo, mua bán | Đạt | Trong thử thách nền quảng cáo là `'playing'` (`App.test.ts`). Không đụng mua bán |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gọi mạng mới, không log. Kỷ lục đi theo gói đồng bộ có sẵn |
| 9 | Cấu hình, build | Đạt | `pnpm build` thoát 0, có PWA. Không thêm biến môi trường, không thêm thư viện |
| 10 | Chạy thật, E2E | Đạt | `playwright test e2e/typing.spec.ts --workers=1`: `6 passed` (desktop + phone). Đã xem ảnh `typing-speed-phone.png`, `typing-speed-result-phone.png`, `typing-clock-phone.png` |
| 11 | Tài liệu | Đạt | `tasks.md`, `docs/game-design.md` (mục 4 và 12.2), `docs/feature-checklist.md`, `docs/ai/00-overview.md` |
| 12 | Self review | Đạt | Tự sửa 2 chỗ: `recordTypingBest` không thêm khoá `undefined` khi cả hai kỷ lục hỏng; `setTypingClock` không ném lỗi khi chưa mở kho |
| 13 | Review + phản biện | Đạt | 1 vòng, 1 reviewer gộp mọi chiều. 0 Critical / High, nên không cần phản biện. Xem bảng dưới |
| 14 | Bảo mật | Đạt | Xem trong cùng lượt review: 0 finding |
| 15 | CI xanh | Chưa đạt | Chờ CI: chưa commit, chưa push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff cdcaf0e` + file mới | 0 | 0 | 3 | 8 | — |

**Đã sửa sau vòng 1:**
- Medium: đồng hồ thử thách không dừng khi App giữ trò hoặc app bị ẩn. Nay có `pause` / `resume` theo `gamePaused`, và
  `onVisibility` coi thử thách là trò chạy theo giờ. Có test cho luật, màn và App.
- Low: từ / phút đầu lượt nhảy rất cao. Thanh đầu hiện "–" trong 5 giây đầu.
- Low: lượt không gõ đúng chữ nào được tính là kỷ lục. Nay không ghi.
- Low: kỷ lục hỏng (ngoài khoảng) vẫn hiện. Nay coi như chưa có.
- Low: công tắc đồng hồ vẫn nói khi chưa có hồ sơ. Nay không làm gì.

**Chưa sửa:**
- Medium: hồ sơ chỉ đọc (gói của bản mới hơn) vẫn báo "Kỷ lục mới" dù không lưu. Đây là cách sao của màn đang làm.
- Low: đồng hồ của Chồi vẫn tính lúc hỏi "Thoát ván này?" hoặc app bị ẩn. Chỉ làm thời gian chậm hơn.
- Low: "Chơi lại" trên bảng kết quả không đi qua `start()` của App, giống mọi trò hiện có. Lượt chơi lại không có cổng hết
  giờ, và app bị ẩn thì không giữ trò.
- Low: hai tab có thể cùng báo "Kỷ lục giờ mới" cho một bài. Dữ liệu vẫn đúng vì lấy `Math.min`.

## Còn lại

- **Cần chủ sản phẩm quyết** (`docs/game-design.md` mục 12.2, số 8):
  - (a) Công tắc và kỷ lục giờ của Chồi chỉ lưu trên máy. Muốn đồng bộ thì phải nâng gói lên 5.
  - (b) Cây chưa xong bài nào thì thử thách khoá.
  - (c) Mới học hàng cơ sở thì gõ từng chữ.
  - (d) Thử thách không tự đọc từng từ mới, chỉ có nút "Nghe lại".
  - (e) Đồng hồ chạy từ phím đầu tiên.
- Âm thanh tạo sẵn cho 13 câu mới: việc 6 của phase-2.
- Trước khi mở PR phải rebase theo `origin/main`: `main` đã có PR #61 sau `cdcaf0e`.
