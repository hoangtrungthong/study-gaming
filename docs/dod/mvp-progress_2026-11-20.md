# Tiến độ học MVP (spec mvp-progress)

Ngày 2026-11-20. Feature theo spec `.kiro/specs/mvp-progress/` (CC-1…CC-29, Yêu cầu 1–12) và kịch bản `docs/game-design.md`
mục 3, 4, 9, 11. Nhánh `feat/mvp-progress`, chưa commit (người dùng commit khi duyệt).

Chạy lại ngày 2026-11-30, không đổi code: `pnpm lint`, `pnpm format:check`, `pnpm typecheck` sạch; `pnpm -r test:coverage`
content 328 + game 493 passed; `pnpm coverage:changed` đạt; `pnpm build` xanh (precache 296 mục); `pnpm e2e` 52 passed.

## Đã làm

- **Hồ sơ** (tối đa 4, nhóm tuổi theo hồ sơ, hình đại diện, biệt danh chỉ trên máy), **cảnh mở đầu**, chọn / sửa / xoá hồ sơ
  (xoá qua cổng phụ huynh).
- **Bản đồ đảo → tầng → vùng → màn** (`IslandView.vue`): nút tầng "A1 · Khởi đầu" (CC-25), luật mở màn / vùng / tầng
  (`progress/unlock.ts`, không khoá lại màn đã mở kể cả khi nội dung thêm màn), **Chơi tự do** với trò chưa mở thì khoá (CC-22,
  CC-24), không nối Viết Lại Từ (CC-28).
- **Lưu sao** sau khi màn xong hẳn (sau Viết Lại Từ nếu có), nút **"Màn tiếp"**, **nhiệm vụ hôm nay**, **chuỗi ngày + vé nghỉ**,
  **kho Đèn Pin** theo hồ sơ (Mầm được tặng 1 / ngày học).
- **Thời gian chơi:** Chồi nhắc ở 30 phút; Mầm ở 20 phút hiện lớp nghỉ (đọc và hiện lời giải thích) rồi cổng phụ huynh phủ lên
  lượt đang chơi; hết giờ thì khoá mọi trò tới hết ngày, đổi nhóm tuổi phải qua cổng (CC-27); 20 phút thêm nhớ trong ngày
  (CC-26). Mưa Chữ / Hứng Sao đứng yên khi bị phủ.
- **Lưu trên máy bằng SQLite** (`sql.js`, file lưu IndexedDB): khoá ghi giữa các tab (Web Locks), gộp trước khi lưu, kết quả màn
  chỉ hiện sau khi lưu xong, dấu xoá hồ sơ, bản sao lưu khi dữ liệu hỏng, dữ liệu bản mới hơn chỉ đọc, mở app chậm thì báo
  "chưa lưu được".
- **Hợp đồng đồng bộ** cho `mvp-accounts`: `ProgressDocV1`, `mergeProgress` (giao hoán, kết hợp, chạy lại không đổi),
  `migrateProgress`, `SyncRequestV1` / `SyncResponseV1`.
- **Nghe và trợ năng:** câu mới trong `phrases.ts`, tên vùng / tầng / trò / số trong danh sách tạo âm thanh (1081 đoạn), Mầm
  nghe tên nút, biệt danh chỉ đọc bằng giọng trên máy, nhắc "Thêm vào màn hình chính" một lần trên Safari.
- **Lỗi bắt được khi làm:** cảnh mở đầu crash khi Tomo đọc xong (`IntroView.vue`, đã sửa, có test chặn tái phát); nhiều tab
  ghi đè dữ liệu của nhau; bảng kết quả hiện trước khi lưu xong.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Yêu cầu 1–12 + CC-1…CC-29 có code và test; `tasks.md` 1–15 đánh dấu xong |
| 2 | Test xanh | Đạt | `pnpm -r test:coverage`: content 328 passed, game 493 passed, 0 đỏ, không `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `pnpm coverage:changed`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck | Đạt | `pnpm lint` 0 lỗi; `pnpm typecheck` sạch; `pnpm format:check` sạch; không cảnh báo Vue trong log test |
| 3 | Chơi không cần mạng | Đạt | `offline.spec.ts` xanh 2 khổ: tạo hồ sơ khi mất mạng, chơi, tải lại vẫn còn sao + chuỗi; `.wasm` sql.js trong precache |
| 4 | Song ngữ, giọng đọc | Đạt | Câu mới trong `phrases.ts`; `pnpm speech-list` 1081 đoạn. **Âm thanh thật chưa tạo: đang dùng giọng của máy** |
| 5 | Nhóm tuổi | Đạt | Mầm / Chồi / Cây: đọc tên nút cho Mầm, giới hạn giờ Mầm / Chồi, Cây không giới hạn; test từng nhóm |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu từ / câu; chỉ thêm `released-level-ids.json` và trường `tier` / `status` không bắt buộc |
| 7 | Quảng cáo, mua bán | Không đổi | Chỉ có hàm `addAdHints` cho spec quảng cáo gọi sau; không có quảng cáo / mua bán |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gọi mạng; biệt danh không vào gói đồng bộ, không log, chỉ đọc bằng giọng trên máy; `deviceId` ngẫu nhiên |
| 9 | Cấu hình, build | Đạt | `pnpm build` xanh, precache 296 mục; thư viện mới `sql.js` (đã chốt SQLite); không biến môi trường mới |
| 10 | Chạy thật, E2E | Đạt | `pnpm e2e`: 52 passed (máy tính + điện thoại), gồm `progress.spec.ts` (sao còn sau tải lại, hai hồ sơ, nhiệm vụ, chuỗi + vé với `page.clock`, Chơi tự do khoá) và ảnh `shot()` |
| 11 | Tài liệu | Đạt | Spec (CC-22…CC-29, design §1–§10), `docs/game-design.md` 12.1, `docs/feature-checklist.md`, `docs/ai/00/40/50`, `docs/content-authoring.md` |
| 12 | Self review | Đạt | Tự sửa: bảng kết quả bị hộp nhắc Safari che, Mưa Chữ / Hứng Sao chạy dưới lớp nghỉ, E2E chọn nhóm Mầm theo cổng mới, quy tắc thứ tự `released-level-ids.json` trong tài liệu, cập nhật design §3.4 |
| 13 | Review + phản biện | Đạt | 2 vòng (bảng dưới); finding High duy nhất đứng 3/3 phản biện, đã sửa; vòng 2 không còn Critical / High |
| 14 | Bảo mật | Đạt | Reviewer riêng chiều riêng tư / bảo mật ở vòng 1 (dữ liệu trẻ em, mạng, log, cổng phụ huynh, kênh giữa tab): 0 Critical / High; Medium biệt danh đọc qua giọng mạng đã sửa |
| 15 | CI xanh | Chưa đạt | Chưa push — chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff main` + file mới (5 chiều: đúng sai, an toàn dữ liệu, trợ năng / trẻ em, riêng tư / bảo mật, test / hiệu năng) | 0 | 1 | 10 | 16 | 0/1 (High đứng 3/3) |
| 2 | Phần sửa sau vòng 1 (lưu dữ liệu, luồng App / cổng giờ, trợ năng / câu đọc) | 0 | 0 | 3 | 8 | — |

Đã sửa mọi finding High và Medium của cả hai vòng, và các finding Low trừ những điểm ở "Còn lại".

## Còn lại

- **Lỗ hổng đã chấp nhận (CC-29):** bé Mầm đang bị khoá giờ có thể tạo hồ sơ mới để chơi tiếp.
- **Rủi ro còn lại về lưu (design §3.4):** đóng trang ngay thì có thể mất tối đa 300 ms thay đổi nhỏ đang gom (cài đặt, Đèn Pin);
  kết quả màn và xoá hồ sơ lưu ngay, không bị ảnh hưởng. Lưu quá 10 s mà IndexedDB vẫn ghi trễ thì một bộ đếm có thể bị cộng hai
  lần.
- **Tạo âm thanh thật** (`tools/tts`) cho câu mới.
- **App Android:** `@capacitor-community/sqlite` thêm ở spec `mvp-android`.
- **CI:** chờ push.
