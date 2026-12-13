# Luyện gõ bàn phím (phase-2 nhóm P2-A)

Ngày 2026-12-13. Báo cáo cả nhóm P2-A, việc 1–7 của `.kiro/specs/phase-2/tasks.md` (requirements Yêu cầu 1–4, P2-Q1…P2-Q10,
P2-3, P2-4; design §2, §3). Đây là việc 8, chỉ sửa tài liệu. Nhánh `docs/typing-group-dod`, rẽ từ `origin/main` `6064ec0`.
Chưa commit. Mỗi dòng checklist dưới đây lấy bằng chứng từ báo cáo của từng việc và từ CI của PR. Việc 8 không chạy lại test.

## Đã làm

| Việc | Nội dung | PR | Báo cáo |
|---|---|---|---|
| 1 | Gói `schema: 4` (`typingBest`, `decor`), cài đặt `playLimit` / `playExtra` / `littleQwerty`, máy chủ `keepNewSettings` | #50 | [progress-schema4_2026-12-11.md](progress-schema4_2026-12-11.md) |
| 2.1–2.3 | 18 bài, ngón, `QwertyKeyboard.vue` + `keyFromEvent`, luật `TypingGame.ts` | #49 | [typing-core_2026-12-11.md](typing-core_2026-12-11.md) |
| 2.4, 3 | `GameKind` `'typing'`, `TYPING_CONFIG`, màn `TypingView.vue`, góc `TypingHomeView.vue`, nút trang chủ, Back, quảng cáo `island-map` | #58 | [typing-screen_2026-12-12.md](typing-screen_2026-12-12.md) |
| 4 | Chồi công tắc "Đếm giờ", Cây "Thử thách tốc độ" (`TypingSpeed.ts`, `TypingSpeedView.vue`), kỷ lục `typingBest` | #67 | [typing-speed_2026-12-12.md](typing-speed_2026-12-12.md) |
| 5.1, 5.2 | `littleKeyboard`, QWERTY của Mầm trong Mưa Chữ / Viết Lại Từ | #56 | [little-keyboard_2026-12-12.md](little-keyboard_2026-12-12.md) |
| 5.3 | Công tắc "QWERTY cho Mầm" sau cổng trong Cài đặt | #60 | [little-qwerty-setting_2026-12-12.md](little-qwerty-setting_2026-12-12.md) |
| 6 | Giọng tạo sẵn cho câu mới | — | Chưa làm: chờ alphabet 6.2–6.3 và chủ sản phẩm nghe duyệt |
| 7 | E2E: Mầm bài 1, sai một lần, Hạt không có nút, ảnh 390 px, một bài khi mất mạng | #71 (chờ merge) | `typing-e2e_2026-12-13.md` trên nhánh `test/typing-e2e` |
| 8 | Tài liệu nhóm (PR này) | — | Báo cáo này |

Tài liệu của việc 8:

- `.kiro/specs/phase-2/design.md`: §2.7 mới ghi phần đã làm khác hoặc chi tiết hơn §2.1–§2.6 (file, luật theo nhóm tuổi, kỷ
  lục, bàn phím, giọng). §13 ghi phần Luyện gõ đã xong.
- `docs/game-design.md`:
  - mục 5.7 mới: Luyện gõ;
  - mục 12.1: thêm dòng P2-Q1…P2-Q10, P2-4;
  - mục 12.2: thêm số 9, các câu chờ chủ sản phẩm.
- `docs/feature-checklist.md`: dòng P2-A thêm file, trạng thái việc 6 / 7, câu chờ.
- `docs/ai/00-overview.md`, `docs/ai/40-conventions.md`: đã so với code (`App.vue`, `registry.ts`, `store.ts`, `qwerty.ts`,
  `keyboardMode.ts`), không lệch, không sửa.
- `tasks.md`: đánh dấu việc 5 (5.1–5.3 đã xong). Ghi chú việc 8, chưa đánh dấu.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Chưa đạt | Yêu cầu 1–4 có code và test (báo cáo từng việc). Còn thiếu Yêu cầu 1.4 "mọi từ có âm thanh tạo sẵn" (việc 6). Một câu lệch giữa việc 7 và luật sao chung: kịch bản 12.2 số 9 (a) |
| 2 | Test xanh | Chưa đạt | Mỗi PR #49, #50, #56, #58, #60, #67 có job "Lint, kiểu, unit + API test + độ phủ, build" xanh. Run CI của `main` `6064ec0` (sau khi merge #67) đỏ 1 ca: `RainView.test.ts:109` "Mầm xong chặng, tiếng Nhật: gõ romaji bằng phím thật…" (`expected +0 to be 1`), 1260 / 1261 passed. Cùng ca này đã đỏ chập chờn một lần ở báo cáo việc 5.3. Việc 8 chỉ sửa tài liệu nên không sửa ca này |
| 2a | Độ phủ 100% file bị đổi | Đạt | Mỗi PR có `coverage:changed` 100% (báo cáo từng việc; CI chạy cùng lệnh). Việc 8 không đổi code |
| 2b | Lint, typecheck | Đạt | Sạch ở mỗi PR. Việc 8: `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Chưa đạt | Không có tài nguyên mới; màn gõ là chunk JS trong precache. Ca "một bài khi mất mạng" nằm ở `offline.spec.ts` của PR #71, chưa merge |
| 4 | Song ngữ, giọng đọc | Chưa đạt | 20 câu `typing*` trong `phrases.ts` và 8 tên ngón (`FINGER_NAMES_VI`) nằm trong `pnpm speech-list`. Chưa chạy `tools/tts`, chưa có người nghe duyệt (việc 6): các câu này đang dùng giọng của máy |
| 5 | Nhóm tuổi | Đạt | Hạt không có nút và bị chặn ở `openTyping` / `playTyping`. Mầm: 12 phím / 4 từ, không đồng hồ. Chồi: 20 / 6, có công tắc đồng hồ. Cây: 20 / 6, có Thử thách tốc độ. Có test cho từng nhóm (`TypingHomeView.test.ts`, `TypingView.test.ts`, `App.test.ts`, `keyboardMode.test.ts`) |
| 6 | Nội dung bài học | Đạt | Không thêm nội dung. Từ chỉ lấy từ vùng đã duyệt (`typing.test.ts`). Bài 6 chưa có từ: câu chờ 12.2 số 9 (b) |
| 7 | Quảng cáo, mua bán | Đạt | Góc là `'island-map'` (A-5), trong bài và thử thách là `'playing'` (`App.test.ts`). Không đụng mua bán |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gọi mạng mới, không log, không lưu phím đã gõ. `typingBest` chỉ gồm số và thời điểm, có kiểm khoảng (`validTypingBest`) |
| 9 | Cấu hình, build | Đạt | Không thêm biến môi trường hay thư viện. `pnpm build` (có PWA) xanh ở mỗi PR. `docs/deploy.md`: máy chủ lên gói 4 trước app |
| 10 | Chạy thật, E2E | Chưa đạt | Trên `main` đã có: `typing.spec.ts` (Mầm bài 1, Chồi đếm giờ, Cây thử thách) và `little-keyboard.spec.ts`; job E2E của #67 xanh. Các ca sai một lần, Hạt, ảnh 390 px, mất mạng ở PR #71, chưa merge. Chưa thử trên máy thật, chưa thử bộ gõ Unikey / EVKey trên Windows |
| 11 | Tài liệu | Đạt | Xem "Đã làm" |
| 12 | Self review | Đạt | Đọc lại các tài liệu đã sửa, so `file:dòng` với code. Sửa 3 chỗ: dòng của `wordMode` (`TypingView.vue:108`); bỏ khoảng dòng sai của `phrases.ts`; mục 5.7 nói rõ bài phím không có Đèn Pin |
| 13 | Review + phản biện | Đạt | Mỗi PR có một vòng review, không còn Critical / High mở (#49: 1 High bị phản biện bác nhưng vẫn sửa; #50: 1 High đã sửa theo P2-4). Việc 8 chỉ sửa tài liệu |
| 14 | Bảo mật | Đạt | Lượt bảo mật của mỗi PR: 0 Critical / High |
| 15 | CI xanh | Chưa đạt | CI của `main` `6064ec0` đỏ (mục 2). PR #71: job unit xanh, E2E đang chạy lúc viết. PR của việc 8 chưa push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| — | Việc 8 chỉ sửa tài liệu, không có review riêng. Số liệu review từng PR nằm trong báo cáo của PR đó | — | — | — | — | — |

## Còn lại

**Câu chờ chủ sản phẩm** (`docs/game-design.md` mục 12.2 số 8, 9):

1. Sai một lần thì mấy sao? Việc 7 ghi 3 sao, luật chung `starsByMistakes` cho 2 sao.
2. Bài 6 không có từ (vùng đã duyệt không có từ chỉ gồm hàng cơ sở). Hiện bài này chơi như bài ôn phím.
3. Bài 18 dùng từ 5–8 chữ.
4. Tỉ lệ phím mới / phím ôn trong bài phím. Bài từ có ít từ thì lặp từ.
5. Phím sáng và Đèn Pin: bài phím luôn sáng, không có Đèn Pin. Bài từ không sáng, trừ khi dùng Đèn Pin hoặc sau khi gõ sai.
6. Xong cả 18 bài thì "Chơi" mở bài 18, không chọn ngẫu nhiên.
7. Tốc độ:
   - (a) công tắc và kỷ lục giờ của Chồi chỉ lưu trên máy;
   - (b) thử thách của Cây khoá tới khi xong bài 1;
   - (c) chưa có từ thì gõ từng chữ;
   - (d) không tự đọc từng từ;
   - (e) đồng hồ chạy từ phím đầu.
8. QWERTY của Mầm không gõ được từ có `-` / `'`. Cụm có dấu cách cũng không phá được hạt trong Mưa Chữ (lỗi có từ trước).
   Phải quyết trước khi duyệt vùng có từ như vậy.
9. Công tắc "QWERTY cho Mầm" hiện với mọi nhóm tuổi và cũng áp dụng cho Hạt.

**Việc còn lại của nhóm:**

- Việc 6: tạo âm thanh cho 20 câu `typing*` và 8 tên ngón bằng `tools/tts`, chủ sản phẩm nghe duyệt. Việc này chờ alphabet
  6.2–6.3.
- Việc 7: merge PR #71. PR này và #71 cùng sửa dòng P2-A của `feature-checklist.md`, nên merge sau phải gộp tay. #71 cũng
  sửa ghi chú việc 7 trong `tasks.md` (PR này không sửa dòng đó).
- CI `main`: `RainView.test.ts:109` đỏ chập chờn. Cần một việc sửa test riêng.

**Chưa sửa từ các PR** (Medium / Low, không chặn):

- Hồ sơ chỉ đọc vẫn báo "Kỷ lục mới" dù không lưu.
- Đồng hồ của Chồi vẫn chạy khi hỏi "Thoát ván này?" hoặc khi app bị ẩn.
- "Chơi lại" không qua cổng hết giờ (chung mọi trò).
- Lớp nghỉ giữa bài gõ có nút "← Về đảo" nhưng bấm thì về góc Luyện Gõ.

**Kiểm tay:**

- Bộ gõ Unikey / EVKey trên Windows (có thể gửi Backspace giả).
- Điện thoại xoay ngang, màn 320 px (phím khoảng 25 px).
- Máy thật.

Khi xong việc 6, 7: sửa báo cáo này (mục 1, 3, 4, 10, 15), dòng P2-A của `feature-checklist.md`, rồi đánh dấu việc 8.
