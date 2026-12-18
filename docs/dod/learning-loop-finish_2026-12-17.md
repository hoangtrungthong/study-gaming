# Vòng lặp học — câu đọc và tài liệu cuối (learning-loop việc 10.1, 12.1–12.3)

Ngày 2026-12-17. Feature nhỏ + tài liệu, spec `learning-loop` (design §9, tasks 10.1, 12.1, 12.2, 12.3). Nhánh
`docs/loop-finish` từ `origin/main` `afae2eb`. Chưa commit. Việc 10.2 (tạo âm thanh), 11 (E2E), 12.5 (`docs/ads.md`,
`docs/deploy.md`), 13 không thuộc phần này.

## Đã làm

1. **Rà câu đọc (10.1).** Mọi câu của design §9 đã có trong `phrases.ts` từ việc 5, 7, 9 (`missionStars`, `missionFree`,
   `missionTyping`, `taskGone`, `chest*`, `weekChest*`, `weekProgress*`, `weekDone`, `houseLockedWeek`), đều nằm trong danh
   sách đọc vì `collectSpeech` gom mọi `Object.values(phrases)` (`packages/content/src/speech.ts:271`). Thiếu duy nhất: lời
   hứa quà của `missionIntro` (design §9 "(sửa)").
2. **Câu mới `missionGift`** "Làm xong hết thì Tomo tặng quà nhé." (`phrases.ts:105`, nháp như các câu cùng khối).
   `MissionCard.vue:205` `readSegments` đọc sau `missionIntro` chỉ khi `DAY_CHEST_HINTS` của nhóm > 0. Bản đầu gộp câu vào
   `missionIntro`; review vòng 1 chỉ ra Hạt ở trang chủ thường (góc chữ cái còn `draft`) vẫn tự nghe thẻ nhiệm vụ mà không có
   rương, nên tách câu và chặn theo nhóm.
3. **Test.** `speech-mvp.test.ts`: lời thẻ nhiệm vụ (cả `missionGift`), "Bày ngay", tên 8 đồ tuần (`decorFile`, như
   `scripts/export-speech-list.ts`), số Đèn Pin / số ngày của rương và dải tuần ≤ `SPOKEN_NUMBER_MAX` có trong danh sách đọc.
   `MissionCard.test.ts`: các chuỗi lời đọc của Chồi / Mầm có `missionGift`; ca mới Hạt không nghe `missionGift`.
4. **Tài liệu (12.1–12.3).** `docs/game-design.md` mục 9, 12.1 đã đúng code (kiểm chuỗi khoảng 1 → 2 → 5 → 13 → 34 với
   `applyOutcome`); thêm 12.2 mục 16 (câu đọc nháp của vòng lặp học), không đánh số lại. `docs/feature-checklist.md`: tách
   dòng "Rương nhiệm vụ và nhiệm vụ tuần", dòng ôn sửa máy chủ (gói 1…6) và Góc phụ huynh (`srsSummary` đã dùng qua
   `report.ts:64`). `docs/ai/00-overview.md`: thêm `file:dòng` cho `MissionCard`, `ChestReveal`, `WeekStrip`, `rewards.ts`,
   `week.ts`, `missionTask.ts`, lượt ôn, "Bày ngay" của rương tuần. `design.md` §9: ghi câu trong code khác đề xuất, sửa
   `MissionCard.vue:214`. `tasks.md`: 10.1, 12.1, 12.2, 12.3 `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | design §9 đủ câu; 12.1–12.3 theo tasks.md; test ở mục "Đã làm" 3 |
| 2 | Test xanh | Đạt | `verify.sh llfin`: content 1094 passed; game 162 file, 1742 passed; content-sources 219 passed, 1 failed (`decompress.test.ts` bzip2, lỗi môi trường đã biết, không do nhánh này) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%." |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` Done cả 5 gói; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Không thêm file tài nguyên; câu mới đọc bằng giọng máy tới khi có âm thanh (10.2) |
| 4 | Song ngữ, giọng đọc | Đạt | `missionGift` qua `viSegment`, có trong danh sách đọc (`speech-mvp.test.ts`). Chưa chạy `tools/tts` (việc 10.2, chờ chủ sản phẩm): câu mới đang dùng giọng của máy |
| 5 | Nhóm tuổi | Đạt | Hạt không nghe lời hứa quà (không có rương); Mầm / Chồi / Cây có (`MissionCard.test.ts`) |
| 6 | Nội dung bài học | Không đổi | Không đổi bộ từ / màn |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm quảng cáo; rương vẫn không quảng cáo |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gọi mạng, không log, không secret (review vòng 1, chiều bảo mật: 0 finding) |
| 9 | Cấu hình, build | Không đổi | Không biến mới, không đổi build |
| 10 | Chạy thật, E2E | Không đổi | Chỉ đổi lời đọc, không đổi giao diện; không E2E nào kiểm chuỗi lời thẻ nhiệm vụ (`grep missionIntro apps/game/e2e` rỗng). E2E rương / tuần là việc 11 |
| 11 | Tài liệu | Đạt | Mục "Đã làm" 4 |
| 12 | Self review | Đạt | 4 chỗ tự sửa: dòng ôn của checklist (máy chủ, Góc phụ huynh), `MissionCard.vue:126` cũ trong design, tên E2E, `file:dòng` lệch sau khi thêm import |
| 13 | Review + phản biện | Đạt | 2 vòng, không còn Critical / High (bảng dưới) |
| 14 | Bảo mật | Đạt | Chiều bảo mật trong review vòng 1: 0 finding |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + chưa commit (đúng sai, tài liệu, bảo mật) | 0 | 0 | 1 | 5 | 0 (không có Critical / High cần phản biện) |
| 2 | phần sửa `missionGift` (`phrases.ts`, `MissionCard.vue`, hai file test) | 0 | 0 | 0 | 2 | 0 |

Vòng 1 Medium: Hạt nghe hứa quà mà không có rương → đã sửa (tách `missionGift`). Low đã sửa: máy chủ gói 6 (không phải 5),
thiếu `e2e/mission.spec.ts` ở checklist, overview chỉ ghi Mầm tự đọc, DoD chưa có. Low giữ: phần lớn kiểm "có trong danh
sách" của `speech-mvp.test.ts` đúng theo cấu trúc (`collectSpeech` gom mọi câu); phần có ý nghĩa là tên đồ tuần, trần số và
nội dung `missionGift`. Vòng 2 Low (giữ): ca Hạt chỉ kiểm lời tự đọc, không kiểm nút nghe (cùng `readSegments`).

## Còn lại

- Việc 10.2: chủ sản phẩm duyệt chữ và nghe mọi câu nháp (kịch bản 12.2 mục 15, 16), rồi `pnpm speech-list` + `tools/tts`.
- Việc 11, 12.5, 13 (agent khác / sau).
- CI của PR.
