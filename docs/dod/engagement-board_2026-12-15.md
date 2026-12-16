# Bảng tuần gia đình + chính mình (engagement phần 5)

Sửa 2026-12-16: thêm bản sửa sau review vòng 1 (6 Low chung, 2 Low bảo mật); chốt thứ tự dòng, nút cho Hạt ở trang chủ
thường, tên trùng hình có số.

Ngày 2026-12-15 (xong 2026-12-16), feature, spec `.kiro/specs/engagement/` (Yêu cầu 5, design §7, §9; việc 5.1–5.2; EN-Q13…Q17
phần đợt 1). Chủ sản phẩm chốt 2026-12-15: mọi nhóm tuổi; Hạt có bảng, lối vào ở góc chữ cái, chỉ thấy thanh, chạm thì nghe
lời động viên; Mầm / Chồi / Cây thấy số. Nhánh `feat/engage-board` tách từ `origin/main` (sau PR #98), chưa commit.

## Đã làm

- `packages/content/src/progress/weekBoard.ts`:
  - `weekBoard(docs, today, activeId)`: mỗi gói một dòng, giữ thứ tự `docs`. Điểm là `weekXp(mondayOf(today))`. Tuần trước
    chỉ có ở dòng của hồ sơ đang chơi. `share` là độ dài thanh 0…1 so với dòng cao nhất; cả bảng 0 điểm thì mọi thanh 0.
  - `weekBoardNumbers(age)`: Hạt `false`, nhóm khác `true`.
- `apps/game/src/progress/store.ts`: `profileDoc(profileId)` đọc gói của một hồ sơ trên máy, kiểu `Readonly<GameDoc>`. Đã
  đăng nhập thì gồm cả hồ sơ đồng bộ về.
- `apps/game/src/progress/repo.ts`: biệt danh đọc từ bộ nhớ máy cũng qua `cleanNickname` (bỏ khoảng trắng, tối đa 12 ký tự).
- `apps/game/src/views/WeekBoardView.vue` (màn `weekBoard`):
  - Mỗi dòng có hình, biệt danh trên máy, thanh Hạt Sáng. Không có biệt danh thì tên hình; trùng hình thì thêm số theo thứ tự
    dòng ("Mèo", "Mèo 2"), cả ở chữ hiện và `aria-label`. Mầm / Chồi / Cây thấy thêm "✨ N"; dòng của
    mình thêm "Tuần trước: N".
  - Mở màn: Tomo đọc `weekBoardTitle`. Nhóm có số nghe thêm điểm tuần này và tuần trước của mình; Hạt nghe `weekBoardCheer`.
  - Chạm một dòng: Hạt nghe lời động viên. Nhóm khác nghe điểm của dòng đó (dòng của mình thì thêm tuần trước).
  - Nút "← Quay lại": Hạt / Mầm nghe tên nút rồi mới về.
  - Màn mở qua 0 giờ: ngày được xem lại mỗi 30 giây và mỗi lần chạm một dòng, sang thứ Hai thì bảng sang tuần mới.
  - Không gọi máy chủ, không xếp hạng.
- Lối vào:
  - `HomeView`: nút `open-week-board` ở hàng nút phụ, cả bố cục Mầm và bố cục thường. Hạt còn dùng trang chủ thường (khi chưa
    có góc chữ cái) cũng thấy nút này, làm đường dự phòng (chốt 2026-12-16). Chỉ hiện khi có hồ sơ.
  - `AlphabetHomeView`: nút tròn 📊 cạnh vòng Hạt Sáng, đọc tên rồi mới mở.
- `App.vue`: màn `weekBoard`, quảng cáo nền `home` (không quảng cáo). Nút quay lại về trang chủ; Hạt có góc chữ cái thì về góc
  chữ cái (qua watcher sẵn có).
- `native/backButton.ts`: Back của Android ở `weekBoard` về trang chủ.
- Câu đọc mới: `weekBoardName`, `weekBoardTitle`, `weekBoardMine`, `weekBoardLast`, `weekBoardOther`, `weekBoardCheer`.
- Tài liệu: tasks 5.1–5.2, design §7 (điểm chốt, thứ tự dòng chốt 2026-12-16), §9, `docs/ai/00-overview.md`,
  `docs/feature-checklist.md`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Yêu cầu 5.1, 5.2 và các điểm chốt 2026-12-15 / 2026-12-16 có code và test: `weekBoard.test.ts` (content), `WeekBoardView.test.ts` (Chồi, Hạt, Mầm, qua 0 giờ thứ Hai, không có hồ sơ đang chơi, thiếu gói, nhận gói đồng bộ lúc đang mở, tên trùng hình có số), `HomeView.test.ts`, `AlphabetHomeView.test.ts`, `App.test.ts` ("Bảng tuần"), `backButton.test.ts`, `storeSync.test.ts`, `repo.test.ts`, `e2e/week-board.spec.ts`. Yêu cầu 5.3 (bảng công khai) đúng là chưa làm |
| 2 | Test xanh | Đạt | Content `vitest run src`: 958 passed. App chạy theo nhóm thư mục (cả bộ một lần bị OOM trên máy): views + native + progress + App 413 (chạy lại 2026-12-16), components 135, games 600, các thư mục còn lại 369; 0 đỏ. Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | Có `--coverage.include` cho từng file: `weekBoard.ts` (content), `WeekBoardView.vue`, `HomeView.vue`, `AlphabetHomeView.vue`, `App.vue`, `store.ts`, `repo.ts`, `backButton.ts`: đều 100% dòng (đo lại sau bản sửa review). `phrases.ts`, `index.ts` chỉ là dữ liệu / xuất lại. CI chạy `coverage:changed` |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm typecheck` sạch (admin, content, game, server, tools). Prettier sạch trên các file đổi |
| 3 | Chơi không cần mạng | Đạt | Chỉ đọc gói trên máy, không gọi mạng (E2E kiểm không có request `/api/`). Không thêm file tĩnh. `e2e/offline.spec.ts` xanh |
| 4 | Song ngữ, giọng đọc | Đạt | Mọi chữ giải thích mới được Tomo đọc (tiêu đề, điểm, tuần trước, lời động viên). Số đọc bằng `numberSegments`. `pnpm --filter @study/content speech-list` ghi 12173 đoạn, có các câu `weekBoard*`. Chưa chạy `tools/tts`, đang dùng giọng của máy |
| 5 | Nhóm tuổi | Đạt | Hạt chỉ thanh, không số (unit + E2E). Mầm / Chồi / Cây thấy số. Hạt / Mầm nghe tên nút rồi mới chuyển. Nút theo `var(--touch)` |
| 6 | Nội dung bài học | Không đổi | Không đổi bộ từ / câu hỏi |
| 7 | Quảng cáo, mua bán | Đạt | Màn mới có nền quảng cáo `home` (bộ luật không có vị trí nào), không bán gì |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gửi thêm dữ liệu: chỉ đọc gói đã có trên máy. Biệt danh vẫn chỉ ở máy, không vào gói đồng bộ. Không log |
| 9 | Cấu hình, build | Đạt | Không thêm biến. `pnpm build` xanh, gồm PWA (precache 502 mục) |
| 10 | Chạy thật, E2E | Đạt | `e2e/week-board.spec.ts`: hai hồ sơ (Mầm, Chồi) rồi thêm Hạt, điểm gán theo mã hồ sơ, giữ bộ đếm của máy thật; desktop + phone xanh (chạy lại sau bản sửa review: 2 passed); ảnh `home-week-board-entry`, `week-board-mam`, `week-board`, `week-board-hat`. Lượt E2E liên quan: week-board, offline, layout, parent, progress, play, goal, energy = 56 passed; 4 ca `play.spec.ts` (phone) đỏ khi chạy song song do máy chậm, chạy lại riêng 7/7 passed |
| 11 | Tài liệu | Đạt | Tasks 5.1–5.2 đã đánh dấu, design §7 / §9, `docs/ai/00-overview.md`, `docs/feature-checklist.md` |
| 12 | Self review | Đạt | Tự sửa 2 chỗ: phần trống của thanh màu `--edge` trông như thanh đầy (đổi sang `--gray-200`); file viết bằng CRLF, Prettier báo lỗi (đã format lại) |
| 13 | Review + phản biện | Đạt | 1 vòng: 0 Critical / High / Medium, 6 Low. Không có C/H nên không cần phản biện. Đã sửa cả 6 Low (bảng dưới) |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical / High / Medium, 2 Low. Đã sửa cả 2 |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `main` + thay đổi chưa commit, chung | 0 | 0 | 0 | 6 | 0 (không có C/H) |
| 1 | Bảo mật | 0 | 0 | 0 | 2 | 0 |

Đã sửa:

- Màn mở qua 0 giờ thứ Hai vẫn hiện tuần cũ: `today` thành `ref`, xem lại mỗi 30 giây và khi chạm dòng; có test qua nửa đêm.
- Biệt danh nạp từ bộ nhớ máy không qua `cleanNickname`: `parseDeviceState` gọt biệt danh; test biệt danh quá dài bị cắt.
- `profileDoc` trả kiểu `Readonly<GameDoc>`, JSDoc cấm sửa phần bên trong; test `@ts-expect-error` khi gán. Không dùng
  `DeepReadonly` vì mảng `readonly` không đưa được vào `weekXp` / `missionComplete` của `@study/content`.
- Test cờ `alive` không chứng minh được gì: Vue đã bỏ `emit` của thành phần đã gỡ, nên cờ là thừa. Đã bỏ cờ. Test viết lại bằng
  fake timers (không chờ 1,6 giây thật): giọng treo thì sau 1,5 giây vẫn về; rời màn trong lúc chờ (lượt đọc không bị cắt) thì
  không về.
- Thêm test: nhiều dòng mà không có hồ sơ đang chơi; hồ sơ đang chơi không có gói; bảng tự thêm dòng khi `receiveSyncedDocs` lúc
  đang mở.
- E2E gán điểm theo `doc.profileId` (mã đọc ở màn chọn hồ sơ), thêm bộ đếm `e2e-dev` bên cạnh bộ đếm của máy thật.

## Còn lại

- Lối vào ở góc chữ cái chỉ có unit test. Góc chữ cái chỉ hiện ở bản xem trước bản nháp, nên E2E của Hạt chạy ở trang chủ
  thường.
- Chưa tạo giọng thu sẵn cho các câu `weekBoard*` (`tools/tts`). Máy không có giọng tiếng Việt sẽ không đọc được, giống phần 3–4.
- Bảng bạn bè / công khai, giải đấu có hạng: chưa làm, chờ ý kiến pháp lý (EN-Q13 (a)).
