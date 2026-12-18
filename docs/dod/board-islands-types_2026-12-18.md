# Kiểu đảo cờ (chess việc 1)

Ngày 2026-12-18. Feature. Spec `chess` việc 1 (1.1–1.4), design §2 và §3.3, quyết định CH-Q7 (b), CH-Q26, CH-Q30, CH-Q42
câu 2. Nhánh `feat/board-islands-types`, rẽ từ `origin/main` `395ad27`. Chưa commit: mọi thay đổi còn trong cây làm việc.
`origin/main` đã sang `5723cdd` (PR #128, chỉ e2e và tài liệu, không trùng file): cần rebase trước khi mở PR.

## Đã làm

- **Kiểu (1.1):** `types.ts` thêm `BoardIsland`, `IslandId`, `BOARD_GAMES` / `BoardGame` (vào `GameKind`), trường `lesson`,
  `drills`, `puzzles`, `duel` của `Level`, `BoardRegion`, `AnyRegion`. `board/types.ts` (mới): `BoardLesson`, `BoardDrill`,
  `BoardPuzzle`, `BoardDuel`, `BoardIslandFile`, cùng `BoardSize`, `PieceCode`, `AiLevel` (design dùng mà chưa định nghĩa).
  `gameNamesVi` có tên 5 trò cờ (design §7.1).
- **`islands.ts` (1.2, mới):** `SUBJECTS`, `BOARD_ISLANDS`, `ISLANDS` (thứ tự lưới trang chủ), `isSubject`, `isBoardIsland`,
  `isIslandId`, `islandOfLevel`, `regionsOfIsland`, `isBoardRegion`, `islandOf`, `islandTiers`. Thay chỗ tách tiền tố viết tay
  ở `report.ts`, `ParentCornerView.vue` (`hardest`), `install.ts` (`subjectOf`). `review.ts:59` không tách tiền tố (tra thẻ trong
  bộ từ) nên giữ nguyên.
- **Tiến độ nhận đảo cờ (1.3):**
  - `regions.ts`: `boardRegions` rỗng, `allIslandRegions`, `BOARD_TIER = 'base'`, `regionTier` / `isDraftRegion` nhận
    `AnyRegion`, `visibleRegions`, `isBoardGame`, `gameAllowed` chặn trò cờ ở đảo bộ từ. `findLevel` / `findPlayableLevel`
    tìm cả vùng cờ.
  - `unlock.ts`: `levelStates`, `tierStates`, `nextLevelId` nhận `IslandId` + `AnyRegion[]`; `IslandStates<I>`.
  - `islandEnd.ts`: `ISLAND_END_REGION` có `chess-r10`, `xiangqi-r10`.
  - `report.ts`: `starsBySubject` → `starsByIsland` (5 đảo).
  - App: `playLevel` chưa mở màn đảo cờ, cảnh kết chỉ phát cho đảo bộ từ (việc 7, 8.2); `energyBlocks` dùng `islandOf`;
    `islandStates` (`map.ts`) nhận `IslandId`.
- **`lastIsland` (1.4):** `DeviceStateV1.lastIsland`, đọc bằng `isIslandId`; `lastSubject` đọc bằng `isSubject`.
- Dữ liệu cờ còn rỗng: người chơi thấy app như cũ.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 1.1–1.4 có code và test: `islands.test.ts`; `regions.test.ts`, `unlock.test.ts`, `islandEnd.test.ts` với vùng cờ mẫu; `report.test.ts` 5 đảo; `repo.test.ts` `lastIsland`; `packs.test.ts` `subjectOf` |
| 2 | Test xanh | Đạt | `packages/content` 1111 passed; `apps/game` 162 files, 1742 passed; `tools/content-sources` 219 passed, 1 failed (`decompress.test.ts`, bzip2 không có trong container, lỗi môi trường đã biết, không liên quan) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%." |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` Done cả 5 gói; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Không thêm file tĩnh; dữ liệu cờ chưa có |
| 4 | Song ngữ, giọng đọc | Đạt | 5 tên trò cờ vào `collectSpeech` qua `gameNamesVi` (`speech-numbers.test.ts` kiểm). Chưa tạo âm thanh: `manifest.json` đang rỗng, dùng giọng của máy; tạo ở việc 12.2 |
| 5 | Nhóm tuổi | Không đổi | Không đổi luật theo nhóm |
| 6 | Nội dung bài học | Không đổi | Không thêm nội dung; `content.test.ts` xanh |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm quảng cáo / mua bán |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | `lastIsland` chỉ trên máy, không đồng bộ, không log; review bảo mật không có finding |
| 9 | Cấu hình, build | Đạt | Không thêm biến; `pnpm --filter @study/content build` xanh. `pnpm build` toàn repo chưa chạy riêng (typecheck cả app xanh) |
| 10 | Chạy thật, E2E | Không đổi | Không đổi giao diện người dùng thấy (dữ liệu cờ rỗng) |
| 11 | Tài liệu | Đạt | `tasks.md` đánh dấu 1, 1.1–1.4 xong kèm ghi chú |
| 12 | Self review | Đạt | 2 chỗ tự sửa: bỏ thêm `lastIsland` vào `store.ts` (ngoài phạm vi, chưa có test), bỏ `subjects` thừa trong `install.ts` |
| 13 | Review + phản biện | Đạt | 1 vòng, 0 Critical / High, không cần phản biện |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical / High / Medium |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff origin/main` + file mới | 0 | 0 | 1 | 4 | 0 |
| 1 (bảo mật) | như trên | 0 | 0 | 0 | 1 (có từ trước) | 0 |

- Medium: báo cáo DoD chưa có lúc review. Đã viết (file này).
- Low:
  - cần rebase lên `origin/main` mới;
  - `appContentKey` đổi vì `gameNamesVi` có trò cờ: mỗi máy thử lại gói đã từ chối một lần (mục "Còn lại");
  - `store.ts` `keep` / `move` chưa có `lastIsland` (việc 8.1);
  - `findLevel` nhận `Partial<Record<IslandId, …>>` nên `{ en: undefined }` qua được kiểu. Chưa có chỗ gọi nào truyền vậy.

## Còn lại

- `appContentKey` (`packs/validate.ts:35`) đổi một lần sau bản này. Chờ chủ dự án chọn: giữ (vô hại, chỉ thử lại gói) hay bỏ
  trò cờ khỏi khoá.
- Việc 8.1: hàm ghi `lastIsland` trong `store.ts`, thêm vào `keep` (`store.ts:284`) / `move` (`store.ts:1277`).
- Việc 5.1: thay `boardRegions` rỗng bằng dữ liệu `board/data.ts`; `board/` chưa có đường nhập riêng trong `exports` của gói.
- Việc 7: khi đăng ký trò cờ, bỏ chặn `isBoardRegion` ở `App.vue` `playLevel`; test registry ở `IslandView.test.ts` tự chặt lại.
- Âm thanh 5 tên trò cờ: việc 12.2.
- CI: chờ push.
