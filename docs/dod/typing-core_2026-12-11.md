# Luyện gõ: bài, bàn phím QWERTY và luật bài (phase-2 việc 2.1–2.3)

Ngày 2026-12-11, feature. Nguồn: `.kiro/specs/phase-2/` (design §2.2–§2.4, tasks 2.1–2.3; quyết định A-1, A-2 chốt ở PR #48).
Nhánh `feat/typing-core`, rẽ từ `origin/main` `0e5482d`. Chưa commit: phiên chính commit và push.

## Đã làm

- `packages/content/src/typing.ts`:
  - `TYPING_LESSONS` gồm 18 bài đúng bảng §2.2 (A-1).
  - Ngón và tên ngón: `Finger`, `FINGERS`, `FINGER_NAMES_VI`, `FINGER_OF`; ba hàng phím `QWERTY_ROWS`.
  - `keysUpTo`, `typingLesson`, `typingWords`. `typingWords` chỉ lấy từ của vùng người chơi thấy, chữ thường a–z, dài 2–6, không trùng chữ; từ đã gặp đứng trước.
  - `lessonWords`: lấy từ theo bài.
  - `qwertyDone`: đúng khi bài 17 (`QWERTY_STAGE_LESSON`) có sao.
- `apps/game/src/components/QwertyKeyboard.vue` + `components/qwerty.ts` (`keyFromCode`, `keyFromEvent`):
  - Ba hàng phím, gờ dưới F / J, phím ⌫ khi bật.
  - Màu ngón và hai bàn tay khi `fingers`; phím sáng có `aria-current`.
  - Phím chưa học vẫn hiện nhưng không bấm được.
  - Nhận phím thật theo `event.code` trên `window`. Bỏ Ctrl / Alt / Meta, phím lặp, ô nhập chữ đang có focus, và màn đang bị lớp khoá `inert` phủ.
  - Cỡ phím theo ngoại lệ UI-7 (P2-Q3): điện thoại ≈ 36 × 48 px, màn ≥ 768 × 600 px phím 64 px.
- `apps/game/src/games/typing/TypingGame.ts`:
  - Lượt theo `TypingConfig` (20 phím / 6 từ, Mầm 12 / 4 theo A-2; bảng `TYPING_CONFIG` để cho việc 2.4).
  - Phím mới gặp lần đầu được đánh `firstMeet`, các lượt sau xen kẽ phím mới và phím ôn, không có ba lượt liền cùng một phím.
  - Gõ sai không trừ, không sang chữ khác. `mistakes` đếm số chữ sai lần đầu.
  - Sao theo `starsByMistakes`. Đèn Pin (`showHint`) tô sáng phím và ngón; đã dùng thì tối đa 2 sao.
- Tài liệu:
  - `tasks.md`: đánh dấu 2.1–2.3.
  - `docs/ai/00-overview.md`, `docs/ai/40-conventions.md`: thêm dòng file mẫu bàn phím.
  - `docs/game-design.md` mục 4: ghi ngoại lệ UI-7 của bàn phím.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Việc 2.1–2.3 có code và test: `typing.test.ts` (16 test), `QwertyKeyboard.test.ts` (13), `TypingGame.test.ts` (12). Các ca design §11 yêu cầu đều có test. Điểm design chưa nói rõ: xem "Còn lại" |
| 2 | Test xanh | Đạt | Vitest trong Docker: content `36 files, 597 passed`; game `102 files, 1014 passed`; 0 đỏ, không `skip` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: `QwertyKeyboard.vue` 29/29, `qwerty.ts` 4/4, `TypingGame.ts` 36/36, `typing.ts` 28/28, `index.ts` 0/0, "mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm typecheck` (5 gói), `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Không có file tài nguyên mới. Code thuần nằm trong bundle; chưa có màn nào dùng (việc 3) |
| 4 | Song ngữ, giọng đọc | Không đổi | Chưa có lời đọc (việc 3.1 và 6). `FINGER_NAMES_VI` mới dùng làm nhãn đọc màn hình |
| 5 | Nhóm tuổi | Đạt | `TypingConfig` có test cho cả số lượt Mầm (12 / 4) và nhóm lớn (20 / 6). Bảng `TYPING_CONFIG` theo nhóm thuộc việc 2.4 |
| 6 | Nội dung bài học | Đạt | Không thêm nội dung. Từ chỉ lấy từ vùng đã duyệt (test "chỉ từ của vùng đã duyệt") |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng quảng cáo hay mua bán |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không log, không gọi mạng, không lưu phím đã gõ (xem lượt bảo mật) |
| 9 | Cấu hình, build | Đạt | `pnpm build` thoát 0, có PWA. Một cảnh báo `ENOMEM` khi băm file: máy hết RAM, đang chạy chung với 5 agent khác, không phải do code; CI sẽ chạy lại build. Không có biến môi trường mới |
| 10 | Chạy thật, E2E | Không đổi | Chưa có màn nào gắn bàn phím / bài (việc 3, 7 làm E2E và ảnh chụp) |
| 11 | Tài liệu | Đạt | tasks.md, `docs/ai/*`, `docs/game-design.md` mục 4. `feature-checklist.md` để việc 8 (chưa có tính năng người chơi thấy) |
| 12 | Self review | Đạt | Tự sửa 3 chỗ trước khi review: kiểu tuple của `FINGER_OF`; luật lặp phím (từ "không hai lượt liền" thành "không ba lượt liền", để bài F / J không chỉ đơn điệu F J F J); test tháo listener |
| 13 | Review + phản biện | Đạt | 2 vòng (bảng dưới). 1 finding High bị phản biện bác (1/3 STANDS) nhưng vẫn sửa (chặn khi `inert`). Không còn Critical / High mở |
| 14 | Bảo mật | Đạt | Lượt riêng: 0 Critical / High / Medium, 2 Low (ô trong shadow DOM: đã sửa bằng `composedPath`; listener chạy sau lớp khoá: đã sửa bằng kiểm `inert`) |
| 15 | CI xanh | Chưa đạt | Chờ CI: chưa commit / push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | diff với `origin/main` (đúng sai + test; thiết kế + trợ năng + hiệu năng + offline) | 0 | 1 | 8 | 12 | 1 (High về lớp khoá: 1/3 STANDS, vì chưa màn nào gắn thành phần) |
| 1b | bảo mật | 0 | 0 | 0 | 2 | — |
| 2 | phần sửa sau vòng 1 | 0 | 0 | 1 | 5 | — |

Đã sửa:
- Vòng 1:
  - Chặn phím khi `inert`.
  - Bấm chuột không lấy focus của phím (`@mousedown.prevent`), nên Space / Enter không bấm lại phím cũ.
  - Phím sáng thắng màu ngón (`.key.lit`).
  - Quầng sáng chỉ đổi độ mờ, không vẽ lại bóng mỗi khung hình.
  - Phím 64 px chỉ khi màn đủ cao (điện thoại xoay ngang không bị che).
  - Bài một phím mới (H, Z) không có ba lượt liền.
  - `isEditable` nhận đúng loại ô nhập, `<select>` và shadow DOM.
  - Bỏ chữ trùng sau khi xếp (giữ thẻ đã gặp).
  - Thêm `lessonWords`.
  - Sửa tên test nói quá ("Enter / Space").
- Vòng 2: quầng sáng ôm sát phím và nằm trên phím bên cạnh; phím sáng vẫn có hình bấm xuống; thêm kiểu ô ngày / giờ vào danh sách ô nhập.

## Còn lại

- **Cần chủ sản phẩm quyết:**
  - Bài 6 hiện không có từ nào. Vùng đã duyệt (`en-r1`, `en-r2`) không có từ chỉ gồm A S D F G H J K L. 13 từ design §2.2 nhắc tới đều ở vùng draft (`en-r3`…`en-r49`). Code hiện cho bài 6 thành bài ôn phím hàng cơ sở. Cách khác: lấy cả từ chưa vào vùng nào, hoặc chờ duyệt vùng.
  - Bài 18 "từ dài hơn": code đặt 5–8 chữ (17 từ ở vùng đã duyệt). Design không ghi số.
  - Bài từ có ít từ hơn số lượt thì lặp lại từ. Bài phím: phím mới gặp lần đầu theo thứ tự, rồi xen kẽ phím mới / phím ôn (khoảng một nửa là phím mới). Design không ghi tỉ lệ.
  - Từ có chữ hoa, dấu cách hoặc dấu gạch bị bỏ, vì Shift và dấu chưa được dạy.
- **Cho việc sau:**
  - Bấm phím chưa học (bị `disabled`) không phát sự kiện nên không tính sai. Việc 3.1 quyết có báo sai hay không.
  - `press()` trả `'ok' | 'wrong' | null` (`null` khi xong bài), design ghi `'ok' | 'wrong'`. View biết hết lượt bằng `turnIndex`.
  - Prop `backspace` không có trong design §2.3 nhưng cần, vì ⌫ chỉ hiện ở Mưa Chữ / Viết Lại Từ.
  - Việc 5: từ có `-` / dấu cách (`T-shirt`) trên QWERTY cần tự chèn ký tự không phải chữ.
- **Kiểm tay:** Unikey / EVKey (bộ gõ Việt toàn hệ thống trên Windows) có thể gửi Backspace giả và chữ ghép khi gõ `aa` / `dd`. Đọc `event.code` không chặn được kiểu này. Cần thử tay ở việc 7.
- Trợ năng: 26 điểm dừng Tab, chưa có di chuyển bằng phím mũi tên trong bàn phím.
- Màn rộng 320 px: phím khoảng 25 px, nhỏ hơn mức ≈ 36 px của P2-Q3.
