# Câu ngắn khi chạm màn bị chặn vì hết Đèn Năng Lượng

Ngày 2026-12-15. Sửa nhỏ theo quyết định của chủ sản phẩm 2026-12-15 (mục "Còn lại" của
`docs/dod/engagement-energy_2026-12-15.md`: `energyEmpty` dài 3 câu, bị đọc lại mỗi lần chạm). Spec `.kiro/specs/engagement/`
design §6, §9. Nhánh `fix/energy-tap-phrase`, chưa commit.

## Đã làm

- Câu mới `phrases.energyEmptyTap`: "Hết Đèn Năng Lượng rồi. Ôn một lượt để nạp đầy nhé!" (`packages/content/src/phrases.ts`).
- Chỉ lượt chạm màn bị chặn đọc câu ngắn:
  - bản đồ đảo, `tapLevel` nhánh `energyBlocks` (`apps/game/src/views/IslandView.vue`);
  - `playLevel` nhánh `energyBlocks` (`apps/game/src/App.vue`): nhiệm vụ hôm nay, "Màn tiếp", màn trùm.
- `energyEmpty` đầy đủ giữ nguyên ở thẻ nhắc của bản đồ và trang chủ, ghi chú của bảng kết quả, lời đọc khi chạm nút đèn.
- Test sửa theo: `IslandView.test.ts`, `App.test.ts` (nhóm "Đèn Năng Lượng"), `e2e/energy.spec.ts` (lời đọc sau khi chạm
  `level-en-r1-l2`). Thêm test `App.test.ts` "Cây hết đèn: nhiệm vụ hôm nay ở trang chủ…" (HomeView `playLevel`). Không xoá
  test nào.
- `docs/dod/engagement-energy_2026-12-15.md` "Còn lại": đánh dấu việc câu dài khi chạm đã làm ở nhánh này.
- Spec `engagement/design.md` §6 (chạm màn bị chặn đọc `energyEmptyTap`) và §9 (thêm tên câu mới).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Hai đường chạm đọc `energyEmptyTap`; test `IslandView.test.ts` "hết đèn: lời nhắc ôn…" và `App.test.ts` nhóm "Đèn Năng Lượng" kiểm câu ngắn, thẻ nhắc vẫn chứa `energyEmpty` |
| 2 | Test xanh | Đạt | `packages/content`: 955 passed. `App.test.ts` + `IslandView.test.ts`: 136 passed. Toàn bộ `apps/game` vitest (trước khi thêm 1 test): 1538 passed, 3 failed; 3 bài đỏ là `scripts/release-audio.test.ts` (2) và `scripts/split-audio-pack.test.ts` (1), lỗi môi trường Windows (`EPERM` khi tạo symlink, `tar` không nhận đường `C:\`). Bản checkout sạch `origin/main` (6bebc7f) trên cùng máy cũng đỏ đúng 3 bài này (3 failed, 19 passed), nên không do nhánh này |
| 2a | Độ phủ 100% file bị đổi | Đạt | `App.vue` 100% dòng, `IslandView.vue` 100% dòng (vitest `--coverage` hai file test trên, chạy lại sau khi thêm test). `phrases.ts` là dữ liệu, test content xanh |
| 2b | Lint, typecheck | Đạt | `pnpm lint` 0 cảnh báo; `pnpm typecheck` sạch mọi gói |
| 3 | Chơi không cần mạng | Không đổi | Không thêm file / tài nguyên; chỉ đổi chuỗi đọc |
| 4 | Song ngữ, giọng đọc | Đạt | Câu tiếng Việt cho Tomo đọc; `pnpm --filter @study/content speech-list` ghi 12168 đoạn, có câu mới. Chưa chạy `tools/tts`, đang dùng giọng của máy như các câu `energy*` khác |
| 5 | Nhóm tuổi | Không đổi | Chỉ Cây có đèn; luật chặn không đổi |
| 6 | Nội dung bài học | Không đổi | Không đổi deck |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Không chạm dữ liệu / mạng |
| 9 | Cấu hình, build | Đạt | Không có biến mới; bản build PWA chạy xanh trong lượt E2E (Playwright tự build) |
| 10 | Chạy thật, E2E | Đạt | `playwright test e2e/energy.spec.ts --project=desktop --project=phone`: 2 passed, có ảnh `energy-empty` |
| 11 | Tài liệu | Đạt | `.kiro/specs/engagement/design.md` §6, §9 |
| 12 | Self review | Đạt | Đọc lại diff: 0 chỗ phải sửa thêm (chỉ đổi đúng hai lời gọi `speaker.say`, các chỗ dùng `energyEmpty` khác giữ nguyên) |
| 13 | Review + phản biện | Đạt | 1 vòng, 1 reviewer (đúng sai + bảo mật): 0 Critical / High / Medium, 3 Low; đã sửa 2 (test HomeView `playLevel`, dòng "Còn lại" của DoD cũ), Low 3 là cập nhật báo cáo này. Không có finding cần phản biện |
| 14 | Bảo mật | Đạt | Cùng lượt review: 0 finding |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `main...` working tree | 0 | 0 | 0 | 3 | 0 |

## Còn lại

- CI (mục 15).
- Chưa sinh giọng `tools/tts` cho câu mới.
- 3 bài `scripts/*audio*` đỏ trên máy Windows này (cả ở `origin/main`) do symlink / `tar`; CI Linux sẽ xác nhận.
