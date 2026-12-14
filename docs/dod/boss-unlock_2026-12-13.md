# Màn trùm: luật mở khoá (`unlock.ts`)

2026-12-13, feature. Nguồn: `.kiro/specs/phase-2/tasks.md` việc 15.2, `design.md` §5.3, B-3 (đã chốt ở việc 0), `requirements.md`
P2-Q18 (a), Yêu cầu 6.2. Nhánh `feat/boss-unlock` trên `origin/main` `6064ec0`; chưa commit.

## Đã làm

- `packages/content/src/progress/unlock.ts`:
  - `isBossLevel(level)` (xuất ra ngoài): màn trùm nhận bằng `kind: 'boss'` có sẵn ở `types.ts`, không đổi `types.ts`
    (việc 15.1 thêm `GameKind` `'boss'`).
  - `regionState`: "vùng xong" chỉ tính màn thường. Vùng đã xong 6 màn vẫn `done` khi thêm `-l7` trùm. Màn trùm mở khi màn
    trước nó xong, như màn thường; `LevelStateInfo.boss: true` để màn bản đồ / nút trùm (việc 15.4) nhận ra.
  - `gatePassed`: bỏ màn trùm khỏi danh sách tìm cổng, nên trùm không bao giờ là cổng vùng / tầng sau, kể cả khi mã trùm được
    phát hành trước vùng sau.
  - `nextLevelId` ("Chơi tiếp", "Bạn ở đây"): bỏ qua màn trùm (B-3). Hết màn thường của đảo thì `null` dù trùm chưa chơi.
  - `levelAfter` ("Màn tiếp" ở bảng kết quả): cũng bỏ qua trùm, vì B-3 chỉ mời trùm ở màn nhận đồ và nút riêng trên bản đồ.
    Từ màn 6 hay từ màn trùm đều sang màn đầu vùng sau.
- Test `unlock.test.ts`: không sửa test cũ nào (chỉ thêm `isBossLevel` vào dòng import), thêm 7 ca màn trùm.
- Tài liệu: `docs/ai/00-overview.md` (đoạn Tiến độ), tick việc 15.2.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Gói mẫu `en-r1` xong 6 màn + `en-r1-l7` trùm: `en-r1` vẫn `done`, `en-r2-l1` vẫn mở, "Chơi tiếp" sang `en-r2-l1` (cả khi mã trùm nối cuối và khi phát hành ngay trước `en-r2`); trùm cuối tầng không chặn tầng sau; "Màn tiếp" bỏ qua trùm |
| 2 | Test xanh | Đạt | Xem mục "Số liệu" |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main` |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm -r typecheck`, `pnpm format:check` |
| 3 | Chơi không cần mạng | Không đổi | Hàm thuần, không có file tĩnh mới |
| 4 | Song ngữ, giọng đọc | Không đổi | Không có câu mới |
| 5 | Nhóm tuổi | Không đổi | Luật mở không đọc nhóm tuổi (CC-12). Trùm theo tuổi (P2-Q19) là việc 15.3 |
| 6 | Nội dung bài học | Không đổi | Chưa thêm `-l7` vào dữ liệu (việc 15.4); bản đồ hiện tại không có màn trùm nên trạng thái mọi hồ sơ không đổi |
| 7 | Quảng cáo, mua bán | Không đổi | — |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Không lưu cờ mới; trạng thái vẫn tính lại từ `doc.levels` |
| 9 | Cấu hình, build | Không đổi | Không có biến, thư viện mới |
| 10 | Chạy thật, E2E | Không áp dụng | Chưa có màn trùm trong dữ liệu; E2E `boss.spec.ts` là việc 15.6 |
| 11 | Tài liệu | Đạt | `tasks.md` 15.2 `[x]`, `docs/ai/00-overview.md` |
| 12 | Self review | Đạt | Đọc lại diff; người gọi (`App.vue` `nextLevel`, `map.ts` `islandHere`, `mapPath.ts`, `mission.ts`, `alphabet.ts`, `HomeView.vue` tổng sao) đã đối chiếu, các điểm còn mở ghi ở "Cần chủ sản phẩm quyết" |
| 13 | Review + phản biện | Chưa đạt | Chưa chạy reviewer riêng |
| 14 | Bảo mật | Không đổi | Hàm thuần, không vào / ra mới |
| 15 | CI xanh | Chưa đạt | Chưa push |

## Số liệu

- `pnpm lint` 0, `pnpm -r typecheck` 0 (5 gói), `pnpm format:check` sạch.
- `packages/content`: 749 passed (749). `apps/game`: 119 file, 1261 passed (1261).
- `tools/content-sources`: 155 passed, 1 failed `decompress.test.ts` (bzip2 không có trong container, lỗi môi trường có sẵn,
  không liên quan).
- `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%".

## Cần chủ sản phẩm quyết

- Tổng sao của đảo ở trang chủ (`HomeView.vue:51-62`) tính mọi màn của vùng đã duyệt × 3. Khi thêm `-l7` (việc 15.4), mẫu số
  tăng 3 mỗi vùng: trùm có tính vào "sao có thể lấy" không? Đề xuất: không tính (trùm không bắt buộc), sao trùm vẫn cộng vào
  "sao đã lấy" hoặc tách riêng.
- Nhiệm vụ hôm nay (`mission.ts:75`) lấy "màn mở chưa xong" theo thứ tự bản đồ, nên khi vùng xong thì màn trùm (đang mở) có thể
  thành task nhiệm vụ trước màn đầu vùng sau. Có cho trùm vào nhiệm vụ không?
- Đường đi bản đồ (`mapPath.ts:93`, `reachedCount`) dừng ở màn đầu tiên chưa xong của khúc, nên khúc vùng có trùm chưa chơi sẽ
  không tô hết nét dù vùng `done`. Thuộc việc 15.4 (nút trùm riêng, có thể không vẽ trùm như một điểm trên đường).
- `levelAfter` ("Màn tiếp") bỏ qua trùm: đã làm theo cách đọc B-3 (trùm chỉ mời ở màn nhận đồ và nút trên bản đồ). Khi chơi lại
  màn 6 của vùng đã xong (không có màn nhận đồ), bé không được mời trùm ở bảng kết quả. Xác nhận.

## Còn lại

- Việc 15.1 (`validate.ts`), 15.3 (`BossGame`), 15.4 (dữ liệu + nút trùm), 15.5, 15.6.
