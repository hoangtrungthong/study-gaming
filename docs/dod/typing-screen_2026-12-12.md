# Luyện Gõ: gắn trò vào app (phase-2 việc 2.4, 3.1, 3.2)

Ngày 2026-12-12, feature. Nguồn: `.kiro/specs/phase-2/` (design §2.1–§2.4, tasks 2.4, 3.1, 3.2; quyết định A-2, A-5 chốt ở
P2-3). Nhánh `feat/typing-screen`, rẽ từ `origin/main` `1093655`. Chưa commit: phiên chính commit và push.

## Đã làm

- Việc 2.4 (`packages/content`, `apps/game/src/games`):
  - `GameKind` thêm `'typing'`; `gameNamesVi.typing = 'Luyện Gõ'`.
  - `isCornerGame` (ba trò chữ cái + Luyện gõ); `gamesFor` lọc theo hàm này, nên Luyện gõ không có ở Chơi tự do.
  - `validateRegions` báo lỗi "trò typing chỉ ở góc Luyện Gõ" khi màn vùng dùng trò này.
  - `registry.ts` thêm một dòng (`TypingView`, tải lazy). `TYPING_CONFIG` theo nhóm trong `ageConfig.ts` (A-2: 20 phím / 6 từ, Mầm 12 / 4).
  - `typing.ts` thêm `typingStates`, `nextTypingLesson`, `typingLessonAfter` (bài đầu mở, bài sau mở khi bài trước xong).
  - `collectSpeech` gom thêm tên ngón (`FINGER_NAMES_VI`). `phrases.ts` thêm 7 câu `typing*`.
- Việc 3.1 `games/typing/TypingView.vue`:
  - Dùng `GameHud` (nút "← Luyện Gõ", "Nghe lại"), `HintButton`, `QwertyKeyboard` (màu ngón, phím chưa học không bấm được), `ResultPanel` (nút "Về Luyện Gõ").
  - Lời đọc: hướng dẫn, rồi lần đầu gặp phím mới "Tìm phím" + tên chữ (`letterNameSegment`) + tên ngón; lần sau chỉ tên chữ. Bài từ đọc từ (`termSegment`) + nghĩa (`translationSegment`).
  - Gõ sai: phím đúng nhấp nháy, Tomo đọc "Tìm phím" + chữ, không trừ gì, không sang chữ khác.
  - `finish` có `firstTry` / `wrong` rỗng; `levelId` là mã bài thật.
  - `GameHud` / `ResultPanel` thêm prop chữ nút (`backLabel`, `exitLabel`), mặc định như cũ.
- Việc 3.2:
  - `AppScreen` thêm `'typing'`; Back của Android: góc → trang chủ; bài xong → góc.
  - `AD_SCREEN.typing = 'island-map'` (A-5). Trong bài là `'playing'` như mọi trò.
  - Nút "⌨️ Luyện Gõ" trên `HomeView.vue`, ẩn với Hạt (một nút + một emit, dễ áp lại sau PR #55).
  - `views/TypingHomeView.vue`: Tomo, "Chơi" vào bài kế tiếp, dải 18 bài (xong có sao, bài kế mở, bài khoá chạm thì Tomo nói vì sao). Mầm nghe tên nút rồi mới chuyển.
  - `App.vue`:
    - `playTyping` dùng lại màn `'game'` qua `start()`, nên có cổng hết giờ, đếm phút, ghi sao.
    - Không mở bài khoá, mã lạ, hay hồ sơ Hạt. Không đổi đảo vừa chơi.
    - "Màn tiếp" là bài sau. Rời bài (nút, Back, màn mua, màn Tài khoản) về góc Luyện Gõ.
    - Hồ sơ thành Hạt khi đang ở góc thì về trang chủ.
- E2E khói `e2e/typing.spec.ts`: Mầm vào góc, gõ bài 1 nửa bằng phím thật, nửa chạm phím, 3 sao, về góc thấy bài 2 mở; kiểm không tràn ngang ở 390 px; ảnh chụp.
- Tài liệu: tasks.md (2, 2.4, 3, 3.1, 3.2), `docs/feature-checklist.md` (dòng P2-A), `docs/ai/00-overview.md`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Mọi điểm của 2.4, 3.1, 3.2 có code và test: `regions.test.ts`, `validate-mvp.test.ts`, `typing.test.ts`, `speech-numbers.test.ts`, `shared.test.ts` (gamesFor), `TypingView.test.ts` (7), `TypingHomeView.test.ts` (5), `HomeView.test.ts`, `backButton.test.ts`, `App.test.ts` (7 ca góc Luyện Gõ). Điểm design chưa rõ: xem "Còn lại" |
| 2 | Test xanh | Đạt | Vitest trong Docker: content `36 files, 727 passed`; game `108 files, 1106 passed`; 0 đỏ, không `skip` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: 15 file đều 100% (vd. `App.vue` 199/199, `TypingView.vue` 56/56, `TypingHomeView.vue` 28/28, `typing.ts` 31/31) |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm typecheck` (5 gói), `pnpm format:check` sạch; test không có cảnh báo Vue |
| 3 | Chơi không cần mạng | Đạt | Không có tài nguyên mới; `TypingView` là chunk JS trong precache. `e2e/offline.spec.ts` xanh (5 ca × 2 khổ). Bài gõ khi mất mạng sẽ thêm ở việc 7 |
| 4 | Song ngữ, giọng đọc | Đạt | Mọi lời hướng dẫn đọc bằng `viSegment`; nghĩa của từ là `translationSegment`. 7 câu `typing*` và 8 tên ngón nằm trong `collectSpeech` (`pnpm speech-list`). Chưa chạy `tools/tts`: câu mới dùng giọng của máy tới việc 6 |
| 5 | Nhóm tuổi | Đạt | `TYPING_CONFIG` (Mầm 12 / 4, Chồi / Cây 20 / 6), test số lượt Mầm (12) và Chồi (20). Không đồng hồ. Hạt không thấy nút, `openTyping` / `playTyping` chặn Hạt (test) |
| 6 | Nội dung bài học | Không đổi | Không thêm nội dung; từ lấy từ vùng đã duyệt như PR #49 |
| 7 | Quảng cáo, mua bán | Đạt | Góc là `'island-map'` (A-5): `decide()` từ chối Hạt / Mầm trước mọi màn; trong bài là `'playing'` (bận). `pnpm ads:check`: 53 file không có mã quảng cáo. Màn mua mở từ bảng kết quả bài gõ quay về góc (test) |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không log, không gọi mạng; phím gõ không lưu. Gói chỉ thêm `levels['typing-lN']` |
| 9 | Cấu hình, build | Đạt | `pnpm build` thoát 0, PWA precache 458 mục. Không có biến môi trường mới |
| 10 | Chạy thật, E2E | Đạt | `e2e/typing.spec.ts` + `play.spec.ts` + `offline.spec.ts`: 26 passed (khổ máy tính + điện thoại), ảnh `typing-home-*.png`, `typing-lesson-*.png` ở `apps/game/test-results/` |
| 11 | Tài liệu | Đạt | tasks.md, `docs/feature-checklist.md`, `docs/ai/00-overview.md`. `docs/game-design.md` mục 5 (Luyện gõ) để việc 8 theo design §13 |
| 12 | Self review | Đạt | Tự sửa 3 chỗ: thứ tự comment trong `nextLevel`, gộp hai `defineEmits` trùng, token màu không có (`--danger` → token có sẵn) |
| 13 | Review + phản biện | Đạt | 1 vòng, 3 chiều (đúng sai + test; thiết kế / trợ năng / offline / hiệu năng; bảo mật). 0 Critical / High nên không cần phản biện. Đã sửa các Medium và phần lớn Low (bảng dưới) |
| 14 | Bảo mật | Đạt | Lượt riêng: 0 Critical / High / Medium, 2 Low, đã sửa cả hai (bài khoá không mở qua `playTyping`; mã bài lạ ghi vào bài 1, không thêm khoá lạ vào gói) |
| 15 | CI xanh | Chưa đạt | Chờ CI: chưa commit / push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff origin/main` + file mới (đúng sai + test) | 0 | 0 | 3 | 6 | — |
| 1 | thiết kế + trợ năng + offline + hiệu năng | 0 | 0 | 4 | 2 | — |
| 1b | bảo mật | 0 | 0 | 0 | 2 | — |

Đã sửa:
- Màn mua / màn Tài khoản mở từ bảng kết quả bài gõ: quay lại góc Luyện Gõ, không về đảo (`gameExitScreen`).
- Nút quay lại của góc: Mầm nghe "Quay lại" trước, cao 48 px.
- Bài khoá chạm được, Tomo nói vì sao (như màn khoá trên bản đồ).
- Bài phím không hiện Đèn Pin (phím đã sáng sẵn).
- Từ đang gõ có chữ ẩn cho trình đọc màn hình (thay `aria-label` trên `<p>`).
- Viền "giảm chuyển động" của phím đúng dùng `--sun`, không dùng màu lỗi.
- Hồ sơ thành Hạt khi đang ở góc: về trang chủ.
- `playTyping` không mở bài khoá. Mã bài lạ ghi vào bài 1.
- Thêm test: Mầm hết giờ ở góc (lớp nghỉ → cổng → vào bài, "Về" ra góc); màn mua / Tài khoản quay về góc; khẳng định hộp "Thoát ván này?" đóng; `speaker.stop` được đặt lại trước khi kiểm; vòng gõ của E2E chờ sang lượt mới.

Không sửa:
- "Giữ phím thật lặp lại": `keyFromEvent` đã bỏ `event.repeat` (`components/qwerty.ts`), reviewer nhầm.
- Bấm sai liên tục thì lời "Tìm phím…" bị cắt và đọc lại: giữ, vì đó là phản hồi mỗi lần sai như các trò khác.
- "Chơi lại" trong bảng kết quả rồi Back không hỏi "Thoát ván này?": hành vi chung của mọi trò, không riêng Luyện gõ.

## Còn lại

- **Cần chủ sản phẩm quyết:**
  - Phím sáng và Đèn Pin. Design ghi cả "phím cần gõ sáng" (Yêu cầu 2.1) lẫn "Đèn Pin tô sáng phím". Code đang làm:
    - bài phím: phím luôn sáng, không có Đèn Pin;
    - bài từ: phím không sáng (phần phải nhớ), chỉ sáng khi dùng Đèn Pin hoặc sau một lần gõ sai, tới khi gõ đúng.
  - Xong cả 18 bài thì "Chơi" mở bài 18 (tổng hợp). Góc chữ cái chọn ngẫu nhiên (AB-Q6); Luyện gõ chưa có quyết định.
  - Việc 7 ghi "sai một lần vẫn 3 sao", nhưng luật trên `main` (`starsByMistakes`, PR #49) cho 2 sao khi sai 1 lần. Hai chỗ lệch nhau.
  - Bài 6 không có từ và bài 18 dùng từ 5–8 chữ: giữ như PR #49 (chưa quyết).
- Lớp nghỉ giữa bài gõ vẫn có nút "← Về đảo" (chữ chung của App); bấm thì về góc Luyện Gõ.
- Câu mới và tên ngón dùng giọng của máy tới việc 6. Tên chữ dùng âm thanh của góc chữ cái (file chữ cái còn `draft`, giọng tạo sẵn theo alphabet 6.3).
- Việc 4 (tốc độ, Cây "Thử thách tốc độ") và E2E đầy đủ (việc 7: Cây, Hạt, mất mạng) chưa làm.
- PR #55 viết lại `HomeView.vue`: khi rebase chỉ cần áp lại nút `open-typing` + emit `typing` + hàm `openTyping`.
