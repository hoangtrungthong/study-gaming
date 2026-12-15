# Nối cảnh kết đảo vào kết quả màn trùm (phase-2 việc 15.5, phần còn lại)

Sửa 2026-12-15: rebase lên `origin/main` 6770db0 (Nhà của Tomo 19.2, `engagement`); cảnh kết đảo chạy trước màn nhận đồ màn trùm.

- **Ngày:** 2026-12-15.
- **Loại:** feature (nối luồng có sẵn).
- **Nguồn:** spec `phase-2`, việc 15.5 dòng "**Còn:** 15.3 gọi `openIslandEnd(islandEndDue(...))` khi rời bảng kết quả màn trùm";
  design §5.4 (P2-Q20); kịch bản `docs/game-design.md` 12.2 P2-E1.
- **Nhánh:** `feat/island-end-wire`, rebase lên `origin/main` 6770db0, một commit (chưa push).

## Đã làm

- `apps/game/src/App.vue`:
  - `complete` tính `islandEndDue(levelId, activeDoc.value)` **trước** `recordLevelResult` (gói trước khi ghi) và giữ vào
    `islandEndPending` (ref). Đặt trước khi chờ ghi vì bảng kết quả màn trùm hiện ngay lúc thắng, bé có thể về đảo khi đang ghi.
    Thắng lại sau "Chơi lại" (không còn là lần đầu) không xoá cảnh đang chờ (`?? islandEndPending.value`). `start` (lượt mới) xoá.
  - `playPendingIslandEnd`: có cảnh chờ thì mở màn `islandEnd` thay cho màn định sang, đặt `focusLevelId` là màn trùm vừa chơi.
    Gọi ở mọi đường rời màn trò: `exitGame` ("Về đảo" của bảng kết quả, nút Back của Android, "← Về đảo" của lớp nghỉ, "Thoát
    ván"), `nextStep.go` ("Màn tiếp": cảnh thay cho màn sau), `closeAccount` (màn Tài khoản mở từ dải báo đồng bộ lúc ở màn trò),
    `closeBuy` (màn mua mở từ màn trò).
  - "Màn tiếp" khi có cảnh chờ: `interstitial: false` (không chen quảng cáo toàn màn hình trước cảnh).
  - `closeIslandEnd` (xong / Bỏ qua / Back ở cảnh): về đảo đó, giữ focus màn trùm, rồi mới hiện hộp nhắc Safari đang chờ
    (`showSafariIfDue`).
  - Sau rebase: lần thắng đầu `<vùng 5>-l7` cũng cho đồ màn trùm (`<vùng 5>-boss`), nên bảng kết quả có "Nhận đồ mới" thay cho
    "Màn tiếp". `openDecorReward` gọi `playPendingIslandEnd` trước (cả "Nhận đồ mới" lẫn `exitGame`), `closeIslandEnd` có đồ chờ
    thì sang màn nhận đồ; "Để sau" về đảo (rồi hộp nhắc Safari), "Bày ngay" mở Nhà. Thứ tự cảnh trước, đồ sau là đề xuất (P2-E1
    (f)). Bài Thử vượt (`skipResult`) không qua `complete` và mã màn khác `-l7`, không bị ảnh hưởng.
- `apps/game/src/App.test.ts`: describe "App — cảnh kết đảo sau màn trùm" (10 test, thêm màn `-l7` giả cho `en-r1` và `en-r5`,
  bật xem trước bản nháp; test "Màn tiếp" / Back tạm bỏ đồ màn trùm khỏi `decorFile.items`).
- Tài liệu: tasks 15.5 bỏ dòng "Còn", design §5.4 thêm đoạn "Nơi phát", `docs/ai/00-overview.md` (dòng Cảnh kết đảo, đoạn luồng
  kết quả), `docs/feature-checklist.md` (dòng màn trùm, cảnh kết đảo), kịch bản 12.2 P2-E1 thêm câu hỏi (f).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §5.4 → `App.test.ts`: "Về đảo" và "Nhận đồ mới" → cảnh → màn nhận đồ `en-r5-boss` → "Để sau" về đảo / "Bày ngay" mở Nhà; phát sau "Về đảo" (kèm hộp nhắc Safari sau cảnh), "Màn tiếp" (không quảng cáo, không vào màn sau; lượt sau đi đúng màn sau), Back (Back ở cảnh như Bỏ qua, focus màn trùm), rời khi đang ghi, đóng màn Tài khoản / màn mua, "Chơi lại" rồi thắng lần nữa (phát một lần, không phát lại); không phát: đã xem, thắng lần đầu trùm vùng không phải vùng cuối, màn thường, thua (không ghi, lần sau vẫn là lần đầu) |
| 2 | Test xanh | Đạt (trừ lỗi môi trường) | `packages/content` 955 passed; `apps/game` 1551 passed (150 file, `App.test.ts` 92); `tools/content-sources` 183 passed, 1 failed `decompress.test.ts` (thiếu `bzip2` trong container, đã biết, không do diff). Không thêm skip / todo |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" (`App.vue`, sau rebase lên 6770db0) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` Done 5 gói; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Không thêm file, không thêm tải về; cảnh dùng lại `IslandEndView.vue` có sẵn |
| 4 | Song ngữ, giọng đọc | Không đổi | Không thêm câu đọc; 7 câu `phrases.islandEnd*` đã có (âm thanh vẫn chờ, kịch bản 12.2 P2-E1) |
| 5 | Nhóm tuổi | Không đổi | Luật như nhau mọi nhóm có màn trùm (Mầm / Chồi / Cây); Hạt không có màn trùm |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu |
| 7 | Quảng cáo, mua bán | Đạt | "Màn tiếp" có cảnh chờ thì `interstitial: false` (test); nền quảng cáo của màn `islandEnd` vẫn `home` như trên main |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Chỉ trạng thái trong bộ nhớ, không gửi gì ra ngoài |
| 9 | Cấu hình, build | Đạt | Không biến mới, không thư viện mới. Chưa chạy `pnpm build` riêng, CI sẽ chạy |
| 10 | Chạy thật, E2E | Chưa đạt | Dữ liệu thật chưa có màn `-l7` (việc 15.4 chờ chủ sản phẩm) nên E2E không tới được màn trùm; chỉ có unit test App. E2E là việc 15.6 |
| 11 | Tài liệu | Đạt | tasks 15.5, design §5.4, `docs/ai/00-overview.md`, `docs/feature-checklist.md`, kịch bản 12.2 P2-E1 (f) |
| 12 | Self review | Đạt | Tự sửa 2 chỗ: thắng lại sau "Chơi lại" từng xoá cảnh đang chờ (thêm `??`); `nextStep.go` dùng `id!` (đổi sang trả `null` sớm) |
| 13 | Review + phản biện | Đạt | 1 vòng, không có Critical / High; 2 Medium đã sửa (xem dưới) |
| 14 | Bảo mật | Đạt | Reviewer riêng: không có finding |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff origin/main` (chưa commit) | 0 | 0 | 3 | 5 | 0 (không có Critical / High cần phản biện) |
| Bảo mật | như trên | 0 | 0 | 0 | 0 | 0 |

Đã sửa sau vòng 1: (M) rời màn trò qua màn Tài khoản / màn mua làm mất cảnh vĩnh viễn → `closeAccount`, `closeBuy` gọi
`playPendingIslandEnd`; (M) "Màn tiếp" chen quảng cáo toàn màn hình trước cảnh → `interstitial: false`; (M) thiếu test → thêm
test rời khi đang ghi (đã thử dời dòng gán xuống sau `await`: test đỏ), thắng lần đầu trùm vùng thường, màn Tài khoản / màn mua;
(L) mất focus màn trùm sau cảnh → giữ `focusLevelId`. Không sửa: không có kho tiến độ thì không phát (ghi vào design §5.4); ghi
thất bại thì lần mở sau có thể phát lại (chấp nhận được); `ua.mockRestore()` ngoài `finally` (theo kiểu sẵn có của file).

## Còn lại

- Câu hỏi cho chủ sản phẩm (kịch bản 12.2 P2-E1 (f), đề xuất đang làm): bấm "Màn tiếp" sau lần thắng đầu thì xem cảnh rồi về
  đảo (không vào màn sau); "Chơi lại" giữ cảnh tới lúc rời trò. Lựa chọn khác: xong cảnh vào luôn màn sau; hoặc phát cảnh ngay
  sau bảng kết quả.
- Màn `islandEnd` có nền quảng cáo `home` (có từ 15.5 trên main): Cây có thể thấy banner trang chủ dưới cảnh? Hiện luật quảng cáo
  không đặt banner ở `home`, nên chưa có; cần xác nhận khi đổi luật.
- E2E và chạy thật chờ 15.4 (dữ liệu `-l7`) và 15.6.
