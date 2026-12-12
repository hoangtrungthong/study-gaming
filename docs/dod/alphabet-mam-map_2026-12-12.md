# Nhóm "ABC" trên bản đồ của Mầm (spec alphabet việc 5.5, AB-Q9 (a))

Ngày 2026-12-12. Feature theo spec `.kiro/specs/alphabet/` việc 5.5 (requirements AB-Q9 (a), Yêu cầu 7.5; design §5.2).
Nhánh `feat/alphabet-mam-map` (worktree `sg-wt-abmam`), cắt từ `origin/main` rồi rebase lên `e429725` (PR #58); toàn bộ
thay đổi chưa commit (`git log --oneline origin/main..HEAD` rỗng).

## Đã làm

- **Luật (content)**: `packages/content/src/progress/alphabet.ts` thêm `mapAlphabetStates(doc, subject, age)` (màn chữ cái
  trên bản đồ: chỉ Mầm, rỗng khi file chữ cái chưa hiện) và `mapAlphabetLevelIds(subject, age)` (mã màn tính vào tổng sao
  đảo). Cùng cổng `alphabetHost` với góc chữ cái của Hạt, nên file còn `draft` thì chỉ bản xem trước (`VITE_SHOW_DRAFTS=1`)
  thấy. `phrases.mapAbc` = "Chữ cái".
- **Bản đồ (IslandView)**: `apps/game/src/progress/map.ts` thêm `islandAbc` và `islandHere` (có nhóm "ABC" thì theo
  `islandNext`, không thì `nextLevelId` như cũ). `views/mapPath.ts` `buildPath(tiers, next, abc)` dựng khúc "Chữ cái · ABC"
  ngay trước khúc `en-r1`, số màn đếm riêng từ 1, khúc `done` khi xong hết, không khoá (không bắt buộc). `IslandView.vue`:
  "Bạn ở đây", cuộn lúc mở, nút nổi, lượt ôn theo `islandHere`; trò của điểm tra theo mã màn (`levelById`, gồm màn chữ cái);
  biển khúc "Chữ cái" + "ABC", nhãn "Bản nháp" ở bản xem trước, nút 🔊 đọc "Chữ cái" + trạng thái.
- **Trang chủ (HomeView)**: tổng sao mỗi đảo cộng màn chữ cái cho Mầm (`mapAlphabetLevelIds`); Chồi / Cây như cũ.
- **E2E**: `apps/game/e2e/alphabet.spec.ts` thêm ca Mầm: khúc `region-abc` đứng trước `region-en-r1`, "bạn ở đây" ở
  `en-r1-abc1`, `en-r1-l1` vẫn mở, chơi Tô Chữ → 3 sao, không quảng cáo, tải lại thì trang chủ "★ 3", "bạn ở đây" sang
  `en-r1-abc2`; ảnh `mam-abc-map`.
- **Tài liệu**: `AGENTS.md` mục 2.4, `docs/game-design.md` mục 7.1 (bỏ "chưa làm: việc 5.5"), `docs/feature-checklist.md`,
  `docs/ai/00-overview.md`, `docs/ai/40-conventions.md`, `docs/content-authoring.md` mục 9a, `tasks.md` (5.5 và 5 đánh dấu
  xong, ghi chú việc 7). `docs/ads.md`: không đổi (Mầm vốn không quảng cáo; bản đồ không thêm vị trí quảng cáo).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | AB-Q9 (a): Mầm thấy nhóm ABC đầu `en-r1` (`IslandView.test` "nhóm ABC của Mầm", `mapPath.test`), không bắt buộc (`en-r1-l1` mở), "Chơi tiếp" theo `islandNext` (test + E2E), Chồi / Cây không thấy, sao màn chữ cái chỉ cộng cho Mầm (`HomeView.test`, `alphabet.test`). Nhiệm vụ hôm nay (`makeMission`) không đổi, ghi ở câu hỏi cho chủ sản phẩm |
| 2 | Test xanh | Đạt | `packages/content` 36 file, 729/729. `apps/game` 111 file, 1163/1163 (`--testTimeout=60000 --maxWorkers=2`). Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: `map.ts` 8/8, `HomeView.vue` 36/36, `IslandView.vue` 101/101, `mapPath.ts` 29/29, `phrases.ts` 2/2, `progress/alphabet.ts` 9/9 |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm -r typecheck` 5 gói sạch, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Không thêm file tĩnh; dữ liệu chữ cái đã nằm trong bundle. Ca "Hạt mất mạng" của `alphabet.spec.ts` xanh ở cả hai khổ |
| 4 | Song ngữ, giọng đọc | Đạt | Câu mới `phrases.mapAbc` ("Chữ cái") vào `pnpm speech-list` qua `phrases`; chưa tạo clip (việc 6.3 của spec), tới lúc đó đọc bằng giọng của máy như mọi câu mới. Chữ "ABC" chỉ hiện, không đọc (chưa có trong danh sách tạo sẵn) |
| 5 | Nhóm tuổi | Đạt | Mầm thấy, Chồi / Cây không (`IslandView.test`, `HomeView.test`, `alphabet.test`); Hạt ở bản thường (góc chữ cái chưa bật) giữ "bạn ở đây" như cũ (`IslandView.test`, sửa sau review) |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu bài học |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng `src/ads/`, `src/billing/`; E2E ca Mầm kiểm không có phần tử quảng cáo |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Không thêm dữ liệu lưu, không gọi dịch vụ ngoài |
| 9 | Cấu hình, build | Đạt | Không thêm biến. `vite build` bản thường, bản xem trước, bản quảng cáo giả đều xanh (trong lần chạy E2E) |
| 10 | Chạy thật, E2E | Đạt | `alphabet.spec.ts` ở `drafts-desktop` và `drafts-phone`: 4/4 mỗi khổ (gồm ca Mầm mới, ảnh `mam-abc-map`), `--workers=1`. `draft-preview.spec.ts` 2/2 khi chạy lại với `--timeout=120000` (xem "Còn lại") |
| 11 | Tài liệu | Đạt | Xem "Đã làm" |
| 12 | Self review | Đạt | Tự đọc diff: 2 chỗ tự sửa (test gỡ bản đồ trước khi cuộn xong gây lỗi chưa bắt; bỏ class `region-abc` không có CSS) |
| 13 | Review + phản biện | Đạt | 1 vòng, một reviewer gộp các chiều. 1 High (Hạt ở bản thường mất "bạn ở đây" vì `islandNext` có nhánh Hạt) đã sửa ở `map.ts` (`islandHere`) + test; không chạy phản biện vì đã sửa. 4 Low để lại |
| 14 | Bảo mật | Đạt | Lượt bảo mật trong cùng reviewer: 0 finding (không dữ liệu mới, không mạng, không quảng cáo mới, không secret) |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff origin/main` (chưa commit); đúng sai, test, a11y, bảo mật | 0 | 1 (đã sửa) | 0 | 4 | 0 |

Low để lại: nhãn bản nháp của khúc ABC so `=== 'draft'` (giống `isDraftRegion`); trình đọc màn hình nghe "Màn 1" hai lần
(khúc ABC và Bến Cảng ABC, mỗi khúc có tiêu đề riêng); `segInfo` gọi nhiều lần mỗi khúc (rẻ); thiếu test `buildPath` khi
"bạn ở đây" trỏ màn chữ cái mà không vẽ khúc ABC (sau bản sửa không còn xảy ra).

## Còn lại

- `draft-preview.spec.ts` (không đổi trong PR này) chập chờn trên máy này: lần đầu máy chủ `vite preview` cổng 4176 chết vì
  `ENOMEM` khi đọc file qua thư mục gắn từ Windows trong Docker; phục vụ bản build từ ổ trong container thì qua phần trò
  nhưng hết 30 s mặc định; chạy lại với `--timeout=120000` thì 2/2 xanh. Do máy thiếu RAM (agent khác chạy song song).
- Chưa chạy `pnpm e2e` toàn bộ (bản thường, bản quảng cáo) vì RAM; bản thường không đổi hành vi với Mầm / Chồi / Cây (file
  chữ cái `draft` nên nhóm ABC không hiện), Hạt giữ "bạn ở đây" như cũ. CI sẽ chạy đủ.
- Câu hỏi cho chủ sản phẩm (xem mô tả PR).
