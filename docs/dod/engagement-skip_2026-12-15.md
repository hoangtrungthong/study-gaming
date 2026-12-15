# Kiểm tra vượt vùng (engagement phần 3)

Ngày 2026-12-15, feature, spec `.kiro/specs/engagement/` (Yêu cầu 3, design §5 cùng các ghi chú "Chốt 2026-12-15", việc
3.1–3.4; EN-Q18…Q22 chốt (a)). Nhánh `feat/engage-skip`, tách từ `feat/engage-fresh` (PR #96) nên cần merge PR #96 trước.

## Đã làm

- `progress/skipTest.ts`:
  - `skipAllowed` (Chồi / Cây), `regionWords`.
  - `skipTarget`: vùng khoá đầu tiên trong tầng đã mở, đủ 12 từ.
  - `canTrySkip`: chưa vượt, hôm nay chưa máy nào thử.
  - `skipPlan`: 3 phần × 4 từ (Ghép Đôi, Nghe Chọn, Đúng Sai), chọn bằng băm hồ sơ + vùng + ngày.
  - `skipScore`: từ đúng ngay lần đầu và không sai.
  - `startSkip`: ghi lần thử lúc bắt đầu, giữ 14 ngày, bỏ ngày ở tương lai.
  - `recordSkip`: đạt (≥ 10) thì ghi `skips`; thẻ ôn từ đúng 7 ngày, từ sai như từ mới. Không Hạt Sáng, không đổi `levels`.
- `progress/unlock.ts`: trạng thái màn mới `skipped`.
  - Vùng đã vượt tính như đã xong khi xét cổng, nên vùng sau mở luôn.
  - Màn trùm mở, vùng không thành `done`.
  - "Chơi tiếp" tới màn mở trước, hết thì tới màn đã vượt.
- `progress/mission.ts`: nhiệm vụ ngày chọn màn đã vượt như màn mở, sau các màn mở.
- Bản đồ (`IslandView.vue`):
  - Nút "Thử vượt" ở biển vùng; Tomo đọc luật rồi mới mở bài.
  - Màn đã vượt có viền đứt và nhãn "đã vượt"; nhãn đọc màn hình giữ chữ "đã vượt" cả khi là "Bạn ở đây".
- `App.vue`:
  - `playSkip` ghi lần thử (`markSkipTry`) rồi chạy 3 phần với `hintsOff`, không quảng cáo.
  - Nghe Chọn, Đúng Sai nhận `rounds = 4`; bảng từng phần không có sao (`resultShowStarsKey`).
  - "Chơi lại" một phần không đổi điểm. Ghi bài một lần ở phần cuối, rời bảng cuối vẫn tới màn kết quả.
- `views/SkipResultView.vue`: điểm / 12, đạt hay "mai thử lại", nút và Back về đảo.
- Câu đọc mới: `mapSkipped`, `skipButton`, `skipIntro`, `skipNoHints`, `skipSeeResult`, `skipScoreBefore`, `skipScoreAfter`,
  `skipPassed`, `skipFailed`, `skipTomorrow`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 3.1: `skipTest.test.ts`. 3.2: `unlock.test.ts` "vùng đã vượt", `mission.test.ts`. 3.3: `IslandView.test.ts` "Thử vượt", `SkipResultView.test.ts`, `App.test.ts` (3 test Thử vượt), `hints.test.ts`, `components.test.ts` (bảng không sao). 3.4: `e2e/skip.spec.ts` đạt / trượt / ngày mai |
| 2 | Test xanh | Chưa đạt | Chạy từng phần trên máy: `packages/content` `src/progress` + `phrases` + `speech` 598 passed; `apps/game` 12 file liên quan 275 passed. Bộ đầy đủ OOM trên máy này, chờ CI |
| 2a | Độ phủ 100% file bị đổi | Đạt (cục bộ) | v8 100% dòng: `skipTest.ts`, `unlock.ts`, `mission.ts`, `IslandView.vue`, `SkipResultView.vue`, `hints.ts`, `map.ts` (phần mới), `backButton.ts`, `ListenView.vue`, `TrueFalseView.vue`. `App.vue` dòng mới có test (còn dòng 1074 có sẵn, test khác phủ). `ResultPanel.vue`, `store.ts` phần mới có test, phần cũ do các file test khác phủ. `coverage:changed` chờ CI |
| 2b | Lint, typecheck | Đạt | eslint + prettier các file đổi sạch; `tsc --noEmit` `packages/content` sạch; `vue-tsc --noEmit` sạch (cả trong bước build của E2E) |
| 3 | Chơi không cần mạng | Đạt | Không có file tĩnh mới; bài tính và ghi trên máy |
| 4 | Song ngữ, giọng đọc | Đạt | Câu mới trong `phrases.ts` (vào `pnpm speech-list`); số điểm đọc bằng `numberSegments`. Chưa tạo file giọng: giọng máy tới lần chạy `tools/tts` sau |
| 5 | Nhóm tuổi | Đạt | Nút chỉ Chồi / Cây (`IslandView.test.ts`: Mầm, Hạt không thấy); nút cao `--touch`; E2E không tràn ngang ở 390 px |
| 6 | Nội dung bài học | Không đổi | Không đổi bộ bài; bài dùng từ đã duyệt của vùng |
| 7 | Quảng cáo, mua bán | Đạt | `countsForAds` tắt trong bài (không banner, interstitial, lời mời +3 Đèn Pin); màn kết quả ở `'home'` (không vị trí quảng cáo) |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Chỉ thêm điểm, ngày, mã vùng vào gói tiến độ; không log, không gửi ra ngoài |
| 9 | Cấu hình, build | Đạt | Không có biến mới. `vite build` (PWA) xanh trong `pnpm e2e` |
| 10 | Chạy thật, E2E | Đạt | `e2e/skip.spec.ts` desktop + phone 4 passed (ảnh `skip-button`, `skip-passed`, `skip-map`, `skip-failed`); chạy lại `review`, `truefalse`, `play`: 24 passed (lần chạy cùng `skip.spec.ts`); lần chạy trước bản sửa sau review: `map`, `layout`, `review`, `fresh`, `goal` 32 passed |
| 11 | Tài liệu | Đạt | `tasks.md` (1.x, 2.x, 3.x), `design.md` §5 ghi các chốt, `docs/ai/00-overview.md`, `docs/feature-checklist.md` |
| 12 | Self review | Đạt | 1 chỗ tự sửa: nút Thử vượt bấm hai lần mở bài hai lần (giữ khoá sau khi mở) |
| 13 | Review + phản biện | Đạt | Vòng 1: 2 High, đều được xác nhận bằng đọc code. Một High đã sửa, một High chủ sản phẩm chọn cách sửa. Vòng 2: 0 Critical / High / Medium, 4 Low (3 đã sửa) |
| 14 | Bảo mật | Đạt | Lượt riêng: 0 Critical / High / Medium, 2 Low (1 đã sửa, 1 ghi ở "Còn lại") |
| 15 | CI xanh | Chưa đạt | Chưa push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `feat/engage-fresh...` + chưa commit (đúng sai, thiết kế / test) | 0 | 2 | 2 | 8 | 0 |
| 1 | Bảo mật | 0 | 0 | 0 | 2 | 0 |
| 2 | Các bản sửa sau vòng 1 | 0 | 0 | 0 | 4 | 0 |

Vòng 1, High:
- Bài thực tế 20–22 câu, không phải 12. Đã sửa: mỗi phần 4 câu.
- Thoát giữa bài thì làm lại được cùng đề. Chủ sản phẩm chọn: tính lượt lúc bắt đầu.

Medium:
- Nút không có chỗ hiện khi vùng khoá thuộc tầng khoá. Chủ sản phẩm chọn: chỉ nhắm tầng đã mở.
- Thiếu test "vượt B mở C" ở tầng app. Luật này có test ở `unlock.test.ts` và `mission.test.ts`.

Low đã sửa:
- Thoát lúc đang lưu thì không thấy kết quả.
- Bảng từng phần có sao.
- Nhiệm vụ bỏ màn đã vượt.
- Nhãn "Bạn ở đây" mất chữ "đã vượt".
- Tính trạng thái đảo hai lần.
- `skipTries` giữ ngày ở tương lai.

Vòng 2, Low đã sửa:
- Lời đọc (Mầm) của màn đã vượt là "Bạn ở đây" thiếu chữ "đã vượt".
- `playSkip` chưa tự kiểm lại quyền thử.
- E2E chưa kiểm số câu mỗi phần (giờ kiểm "1/4").

Còn 1 Low (thiếu test cho lúc thoát khi đang lưu), ghi ở "Còn lại".

Phản biện ba agent không chạy: hai High là việc đọc code kiểm được trực tiếp (số vòng trong `ageConfig.ts`, đường thoát không ghi), đã xác nhận rồi sửa / hỏi chủ sản phẩm.

## Còn lại

- Vượt xong một vùng thì nút chuyển sang vùng khoá kế tiếp ngay trong ngày, nên bé có thể vượt nối nhiều vùng trong một buổi. Spec cho thử mỗi vùng một lần mỗi ngày nên tôi giữ nguyên.
- Vì vượt B mở luôn C, vùng C không bị kiểm.
- `migrate.ts` (từ phần 1) không giới hạn số khoá ngày / số vùng trong `skipTries` của gói đồng bộ (bảo mật Low 2). Gói vẫn bị chặn bởi giới hạn body của máy chủ; có thể cắt sau.
- Đúng Sai 4 câu cho mỗi từ một câu đúng / sai, đoán mò trúng 50%.
- Câu đọc `skip*` đang dùng giọng của máy.
- Chưa có unit test cho trường hợp thoát khi đang lưu phần cuối (code đã xử lý: `exitGame` xét `recorded`).
