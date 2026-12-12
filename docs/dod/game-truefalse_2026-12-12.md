# Đúng / Sai Siêu Tốc (G7, `truefalse`)

2026-12-12, feature. Nguồn: `.kiro/specs/phase-2/tasks.md` việc 12.2, `design.md` §4.1–4.2 (G7), `docs/game-design.md` mục 5.1 (G7).
Nhánh `feat/game-truefalse` trên `origin/main` `5dca7ad` (đã có khung chung việc 11, PR #59); chưa commit.

## Đã làm

- Luật `apps/game/src/games/truefalse/TrueFalseGame.ts`: câu "từ = nghĩa" sinh từ `LearnItem` của màn. Một nửa số câu đúng
  (lẻ thì hơn / kém một câu). Câu sai lấy nghĩa của từ khác: khác hình, khác chữ, nghĩa không gần nhau (`meaningParts` +
  `overlaps`: bỏ cặp đồng nghĩa như `mother` "mẹ" / `mom` "mẹ, cách gọi của người Mỹ"). Không lặp: lượt đầu mỗi từ một câu;
  màn ít từ thì lượt hai hỏi lại bằng câu ngược lại, không hai câu liền nhau cùng từ. Chọn sai thì nút đó bị loại, chọn lại.
  Kết quả `firstTry` / `wrong` / `hinted` cho thẻ ôn như các trò khác.
- Vuốt `swipe.ts` bằng Pointer Events (không thêm thư viện): thẻ đi theo tay, kéo ≥ 64 px rồi thả là chọn (phải = Đúng, trái =
  Sai). `touch-action: pan-y` để vuốt dọc vẫn cuộn trang. Bỏ qua ngón thứ hai và nút chuột phụ.
- Màn `TrueFalseView.vue`: `GameHud` (Nghe lại, Đèn Pin), thẻ câu, hai nút ✗ Sai / ✓ Đúng (`AnswerTile`) là lối cho bàn phím và
  trình đọc màn hình, `KnowledgeCard` khi đúng, `ResultPanel`. Tomo đọc lời hướng dẫn mới `phrases.truefalseIntro`, rồi từ
  (`termSegment`) và nghĩa được ghép (`translationSegment`: tắt tiếng Việt thì chỉ nghe từ, nhìn hình). Đèn Pin hiện nghĩa thật
  của từ, tối đa 2 sao; đã chọn sai một lần thì Đèn Pin tắt. Giảm chuyển động: thẻ không nghiêng.
- Nhóm tuổi `TRUEFALSE_CONFIG` (`ageConfig.ts`): Mầm 6 câu chỉ hình, Chồi 8 câu hình + chữ, Cây 10 câu chỉ chữ (đề xuất).
- Đăng ký: `GameKind` `'truefalse'` (`types.ts`), `gameNamesVi`, `registry.ts`, `ITEM_GAMES` (`regions.ts`) nên trò hiện và chơi
  được ở Chơi tự do cả ba đảo bằng từ của các màn đã mở. Chưa vào màn vùng.
- Tài liệu: `docs/feature-checklist.md` (G7), `docs/ai/00-overview.md`, tick việc 12.2.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Vuốt + hai nút, tỉ lệ đúng / sai, không lặp: `TrueFalseGame.test.ts` (13 ca), `swipe.test.ts` (4), `TrueFalseView.test.ts` (10) |
| 2 | Test xanh | Đạt | `packages/content` 36 file, 731 passed; `apps/game` 114 file, 1183 passed (cả hai chạy lại sau rebase lên `5dca7ad`) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: 9 file bị đổi đều 100% |
| 2b | Lint, typecheck | Đạt | `pnpm lint` 0, `pnpm -r typecheck` 0, `pnpm format:check` 0 |
| 3 | Chơi không cần mạng | Chưa đạt | Không có file tĩnh mới (emoji dùng SVG có sẵn); trò nằm trong chunk JS được precache. `e2e/offline.spec.ts` không chạy xanh được trên máy này: server `vite preview` chết vì `ENOMEM` (máy hết RAM, nhiều agent chạy song song), các ca hết giờ ở cả những màn không liên quan (Viết Lại Từ). Chờ CI |
| 4 | Song ngữ, giọng đọc | Chưa đạt | Câu mới `truefalseIntro` và tên trò `Đúng Sai Siêu Tốc` tự vào `collectSpeech` (`speech-numbers.test.ts` kiểm mọi `gameNamesVi`), nghĩa đọc bằng âm thanh thẻ có sẵn. Chưa chạy `tools/tts` cho hai câu mới: tới lúc đó dùng giọng của máy |
| 5 | Nhóm tuổi | Đạt | `TRUEFALSE_CONFIG` bốn khoá; test Mầm (6 câu, hình có tên), Chồi (8), Cây (10, chỉ chữ, ẩn tiếng Việt thì về hình); không đếm giờ cho nhóm nào |
| 6 | Nội dung bài học | Không đổi | Không thêm dữ liệu; câu sinh từ bộ từ đã duyệt |
| 7 | Quảng cáo, mua bán | Đạt | Trò là màn `playing` như mọi trò (không quảng cáo); `pnpm ads:check`: 55 file trong `dist` không có mã quảng cáo |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | `LevelResult` chỉ có id từ; không gửi, không lưu gì mới |
| 9 | Cấu hình, build | Đạt | Không có biến mới; `pnpm build` 0 |
| 10 | Chạy thật, E2E | Đạt | `e2e/truefalse.spec.ts` khổ máy tính + điện thoại: 2 passed (vuốt sai hướng → nút bị loại, vuốt / bấm / Enter đúng, kết quả "sai 1 lần", 2 sao); không tràn ngang ở 390 px; ảnh `truefalse-*`, `truefalse-solved-*` |
| 11 | Tài liệu | Đạt | `tasks.md` 12.2 `[x]`, `feature-checklist.md` G7, `docs/ai/00-overview.md` (bảng trò, số trò 14). `game-design.md` mục 5.1 không có cột trạng thái nên không đổi |
| 12 | Self review | Đạt | Tự đọc lại diff: sửa 3 chỗ (ưu tiên "sai" trong `mark`, `knowledge-card` dùng `find` cho typecheck, bỏ nhánh thừa trong `cardStyle`). Xem ảnh: thấy lỗi có sẵn của `AnswerTile` (ghi ở Còn lại) |
| 13 | Review + phản biện | Chưa đạt | Một vòng reviewer subagent (gộp các chiều, máy thiếu RAM): 1 High, 2 Medium, 4 Low. Đã sửa High (cặp đồng nghĩa), 2 Medium (Đèn Pin sau khi sai; vuốt dở khi thẻ gỡ) và 2 Low (lượt hai liền từ; `role="group"` + `aria-live`). Chưa chạy 3 phản biện độc lập cho finding High (đã sửa thẳng) và chưa có vòng 2 |
| 14 | Bảo mật | Chưa đạt | Reviewer ở mục 13 xem cả dữ liệu trẻ em: không có finding. Chưa có lượt bảo mật riêng |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + chưa commit (trước rebase) | 0 | 1 | 2 | 4 | 0 (chưa chạy phản biện) |

Không sửa: Low "màn rỗng thì `round` lỗi" (Chơi tự do trả `null` khi không có từ nên không tới được), Low "vuốt về nút đã loại
không có phản hồi" (thẻ về chỗ, nút đó đã mờ).

## Còn lại

- Tạo giọng cho `truefalseIntro` và tên trò (`pnpm speech-list`, `tools/tts`).
- Trò chưa có ở màn vùng: chờ `build-tiers` xoay trò mới cho vùng chưa duyệt (P2-Q23, việc 10 / 12 sau).
- Lọc đồng nghĩa dựa trên chữ của nghĩa; cặp đồng nghĩa khác chữ hẳn (vd. "đứa trẻ" / "trẻ con") vẫn có thể ghép thành câu
  "sai". Cần dữ liệu nhóm đồng nghĩa nếu muốn chắc chắn (câu hỏi cho chủ sản phẩm).
- Lỗi có sẵn ở `components/AnswerTile.vue` (không sửa ở PR này): style scoped `.right` / `.done` của ô cũng áp lên phần tử gốc
  của `FeedbackMark` (cùng lớp `right`, Vue gắn scope cha lên gốc con), nên lớp phủ `z-index: 1` có nền xanh che chữ của ô trong
  900 ms sau khi chọn đúng (thấy ở ảnh `truefalse-solved-*`; DOM vẫn đúng). Ảnh hưởng mọi trò dùng `AnswerTile`. Sửa: chọn
  `.answer-tile.right` thay cho `.right`.
- Số câu theo tuổi và việc không đếm giờ ("Siêu Tốc") là đề xuất, chờ chủ sản phẩm.
