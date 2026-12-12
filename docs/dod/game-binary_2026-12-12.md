# Đèn Nhị Phân `binary` (phase-2 việc 12.1)

Ngày 2026-12-12, feature. Nguồn: `docs/game-design.md` §5.5 I2; `.kiro/specs/phase-2/` (design §4.1–§4.2 dòng I2, B-1, B-4;
tasks 12.1; P2-Q12, P2-Q17). Nhánh `feat/game-binary`, rebase lên `origin/main` `5dca7ad` (đã có việc 11, PR #59). Chưa commit:
phiên chính commit và push.

## Đã làm

- `packages/content`: `GameKind` thêm `'binary'`; `gameNamesVi.binary = 'Đèn Nhị Phân'`; `gameAllowed` chỉ đảo IT;
  `freePlayContent` trả `{ id, game }` cho `binary` (số sinh trong luật, không cần nội dung màn), nên `freePlayHasContent` đúng và
  trò hiện, mở ngay ở Chơi tự do đảo IT; `LEVEL_CONTENT.binary` luôn đủ nội dung (màn vùng dùng trò này không cần `items`);
  `phrases.ts` thêm 5 câu `binary*`.
- `apps/game/src/games/binary/BinaryGame.ts`: luật thuần. Số mỗi lượt 1 … 2^n − 1, không lặp khi còn số khác; bật / tắt bóng;
  "Xong" sai tính một lỗi mỗi cách bật bóng (bấm lại khi chưa đổi bóng không tính thêm); Đèn Pin bật bóng lớn nhất cần sáng,
  đủ rồi thì tắt bóng thừa lớn nhất; sao `starsByMistakes`, dùng Đèn Pin tối đa 2.
- `BinaryView.vue`: `GameHud` (Nghe lại, Đèn Pin), dãy bóng lớn trước (số trên, chữ số nhị phân dưới), "Đang có: N" (Mầm, Chồi),
  nút "Xong" / "Tiếp →", `ResultPanel`. Lời đọc: hướng dẫn + "Bật đèn để ra số" + số; sai: nhắc cộng lại + số; đúng: khen + "5
  viết bằng số nhị phân là 1, 0, 1"; trẻ nhỏ nghe tổng mới sau mỗi lần bật / tắt và sau Đèn Pin. `finish` có `firstTry` /
  `wrong` rỗng (số không phải `LearnItem`).
- `BINARY_CONFIG` (`ageConfig.ts`): Mầm (và Hạt) 3 bóng × 5 lượt; Chồi 4, 4, 5, 5, 6, 6 bóng; Cây 8 bóng × 6 lượt, không hiện tổng.
- `registry.ts` thêm một dòng (💡, tải lazy). E2E `e2e/binary.spec.ts`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §4.2 I2: số bóng theo tuổi (`BinaryGame.test.ts` 40 hạt giống × 4 nhóm), Đèn Pin bóng lớn nhất (`BinaryGame.test.ts`, `BinaryView.test.ts`); §4.1: `gameNamesVi`, `registry`, `gameAllowed`, cấu hình 4 nhóm, Đèn Pin riêng. Số bắt đầu từ 1, không có 0 (lệch nhẹ "0–7" của design, ghi ở "Còn lại") |
| 2 | Test xanh | Đạt | Vitest `--coverage --maxWorkers=2` trên cây đã rebase: `packages/content` 36 file / 731 test, `apps/game` 113 file / 1171 test, 0 đỏ |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: 9 file đổi đều 100% dòng (`BinaryGame.ts` 36/36, `BinaryView.vue` 50/50, `validate.ts` 123/123…) |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm -r typecheck`, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Chưa đạt | Chỉ code + CSS (bóng vẽ bằng CSS, không ảnh / âm thanh mới), chunk JS nằm trong precache như mọi trò. `offline.spec.ts` chưa chạy xanh được trên máy này (máy quá tải: 5 container khác, lỗi hết giờ ở cả test cũ, webServer quá 180 s); chờ CI |
| 4 | Song ngữ, giọng đọc | Chưa đạt | Mọi lời đọc qua `phrases` / `numberSegments` (số ≤ 255 có file tạo sẵn), `collectSpeech` tự gom câu mới. Chưa chạy `tools/tts` cho 5 câu `binary*` và tên trò: đang dùng giọng của máy (như việc 6 của P2-A) |
| 5 | Nhóm tuổi | Đạt | `BINARY_CONFIG` đủ 4 nhóm (`shared.test.ts` "Hạt như Mầm"), view test Mầm / Chồi / Cây; không đếm giờ; bóng chạm ≥ `--touch` |
| 6 | Nội dung bài học | Không đổi | Không thêm nội dung bài học (số sinh trong luật) |
| 7 | Quảng cáo, mua bán | Không đổi | Màn trò dùng luật quảng cáo chung (`ResultPanel`), không thêm gì; `pnpm ads:check` xanh |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Không gửi, không lưu dữ liệu mới; kết quả đi qua `finish` như mọi trò |
| 9 | Cấu hình, build | Đạt | Không biến mới; `pnpm build` xanh (0 cảnh báo); `pnpm ads:check`: 55 file không có mã quảng cáo |
| 10 | Chạy thật, E2E | Đạt | `e2e/binary.spec.ts` 4 passed trên cây đã rebase (Chồi chơi hết 6 lượt, sai 1 lần → 2 sao; Cây 8 bóng xuống hàng, không tràn ở 390 px) khổ máy tính + điện thoại; ảnh `binary-round-*.png`, `binary-result-*.png`, `binary-cay-*.png` ở `apps/game/test-results/` |
| 11 | Tài liệu | Đạt | tasks.md 12.1, `docs/feature-checklist.md` (dòng I2), `docs/ai/00-overview.md` (bảng trò, 14 trò), `docs/game-design.md` §5.5 I2 (3–8 bóng theo tuổi) |
| 12 | Self review | Đạt | Tự sửa 3 chỗ: tách `bulbValues` / `toBits` dùng chung cho luật và màn; E2E chờ màn tải lazy trước khi đọc bóng; chữ câu trả lời lấy từ `phrases` |
| 13 | Review + phản biện | Đạt | 1 vòng, 1 reviewer gộp các chiều (đúng sai, test, trợ năng / tuổi, thiết kế, bảo mật). 0 Critical / High nên không cần phản biện. Đã sửa 2 Medium và 3 Low |
| 14 | Bảo mật | Đạt | Cùng lượt review: không có bề mặt mới (không mạng, không lưu, không `v-html`) |
| 15 | CI xanh | Chưa đạt | Chờ CI: chưa commit / push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + file mới | 0 | 0 | 2 | 4 | 0 |

- Medium đã sửa: câu "N viết bằng số nhị phân là …" chỉ hiện chữ, không đọc (nay đọc số + từng chữ số); bấm "Xong" nhiều lần
  không đổi bóng bị tính nhiều lỗi (nay mỗi cách bật bóng một lỗi).
- Low đã sửa: Đèn Pin của trẻ nhỏ đọc tổng mới; "Đang có" có `aria-live`; test "Xong sai" không còn phụ thuộc số ngẫu nhiên.
- Low ghi lại: số bắt đầu từ 1 thay vì 0 (mục "Còn lại").

## Còn lại

- Chủ sản phẩm quyết: Đèn Nhị Phân vào bằng Chơi tự do đảo IT (hook một dòng ở `freePlayContent`) hay đặt màn vùng IT (`build-tiers`
  việc 14.8) hay cả hai; số lượt mỗi nhóm và Cây không thấy tổng là đề xuất; số 0 có ra không.
- Âm thanh tạo sẵn cho 5 câu `binary*` và tên trò (`pnpm speech-list` → `tools/tts`, chủ sản phẩm nghe duyệt).
- CI, và `offline.spec.ts` / `mvp-games.spec.ts` chạy lại trên CI (máy dev quá tải nên hết giờ, kể cả test không liên quan).
