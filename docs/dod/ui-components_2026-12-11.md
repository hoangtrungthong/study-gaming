# Thành phần dùng chung

Ngày 2026-12-11. Feature. Spec `ui-redesign` việc 3 (Yêu cầu 3, quyết định UI-1, UI-7). Nhánh `feat/ui-components`, cắt từ
`origin/main` `068d6ac`. Chưa commit: mọi thay đổi còn trong cây làm việc.

## Đã làm

- **Bốn thành phần mới** ở `apps/game/src/components/`, chỉ dùng token của `theme/tokens.css`:
  - `UiButton.vue`: ba loại `primary` (lá đậm, mép dưới đậm), `secondary` (giấy, viền mép), `ghost` (nút chữ); cỡ `big`;
    vùng chạm `--touch` theo nhóm tuổi (ghost tối thiểu 44 px); bấm thì lún 3 px. Nút tắt không mờ `opacity` (audit F-13)
    mà nền xám, viền gạch đứt, chữ `--ink-soft`;
  - `UiCard.vue`: thẻ giấy viền `--edge` (≥ 3:1, thay `--sea-200` 1,45:1 của audit F-07), `raised` có mép e2, `tag` đổi
    thẻ gốc (`form`);
  - `AnswerTile.vue`: ô đáp án; `feedback` (nảy + ✓ / lắc + ✗ qua `FeedbackMark`), `state` (`selected`, `right`, `done`,
    `out`, `hint`); cỡ do màn đặt qua biến `--tile-min` / `--tile-direction` trên khung chứa;
  - `TomoBubble.vue`: Tomo (tạm emoji 🤖 tới việc 9) cạnh bong bóng lời có đuôi; lời qua `text` hoặc slot.
- **Lớp phủ kết quả:** `ResultPanel.vue` không còn nằm trong màn trò mà phủ cả màn (`position: fixed`, z-index 15, dưới
  các hộp thoại của App ở 20), `role="dialog"` `aria-modal`, giữ Tab / Shift+Tab bên trong (cả khi focus đã rơi ra ngoài),
  chạm vùng tối không làm mất focus, cộng vùng an toàn (audit F-15), cuộn được khi dài hơn màn. Nút dùng `UiButton`
  ("Màn tiếp" / "Chơi lại" chính cỡ `big`, phụ là `ghost`). App đưa focus về lớp phủ (không về tiêu đề bị che) khi lớp nghỉ /
  cổng phụ huynh đóng. Lời báo lưu / đồng bộ nổi trên lớp phủ (z-index 16).
- **Đã chuyển sang thành phần dùng chung** (giữ tên lớp cũ để test và E2E không đổi):
  - ô đáp án: Nghe Chọn (`ListenView.vue`, cả nút "Tiếp →" thành `UiButton`), Ghép Đôi (`MatchView.vue`, hai cột), Tìm Chữ /
    Chọn Hình (`LetterChoiceView.vue`);
  - thẻ: thẻ kiến thức (`KnowledgeCard.vue`, `raised`), Tài khoản (`AccountView.vue`), Nguồn dữ liệu (`CreditsView.vue`);
  - bong bóng Tomo: lời báo lưu / đồng bộ (`App.vue`, nút "Mở Tài khoản" thành `UiButton`), lời Tomo ở Tài khoản.
- **Test:** `components/ui.test.ts` (mới, 13 test), sửa `components.test.ts` (nút phụ của kết quả là `ghost`),
  `games.test.ts` (ô Ghép Đôi: `fb-shake` thay `wrong`, `hint` thay `flash`, cùng hành vi), thêm một test ở `App.test.ts`.
  E2E mới `e2e/ui-components.spec.ts`: lớp phủ trùm đúng khung nhìn, nút "← Đảo" bị che, Tab không rơi ra ngoài (cả sau khi
  chạm vùng tối); ảnh `ui-match-board`, `ui-match-result`, `ui-listen`, `ui-listen-result`.
- **Tài liệu:** `tasks.md` việc 3 `[x]`; `docs/feature-checklist.md`; `docs/ai/00-overview.md`; `docs/ai/40-conventions.md`
  (dòng "file để copy" cho bốn thành phần); `docs/audio.md` (ghi chú tiếng chạm nút).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Yêu cầu 3: nút ba loại, thẻ, ô đáp án, lớp phủ kết quả, bong bóng lời Tomo đều có component và test (`ui.test.ts`); `GameHud` đã có từ việc 1.6. Lớp phủ có E2E |
| 2 | Test xanh | Đạt | `vitest run --coverage --maxWorkers=2 --testTimeout=60000` (apps/game, sau khi sửa theo review): 101 file, 1003 passed, 0 failed. Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: 12 file, mọi file 100% (`ResultPanel.vue` 47/47, `App.vue` 196/196, `AccountView.vue` 127/127). Không thêm `v8 ignore` |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm typecheck` sạch, `pnpm format:check` sạch (chạy lại sau khi sửa theo review) |
| 3 | Chơi không cần mạng | Đạt | Không thêm loại file mới (chỉ `.vue`, nằm trong chunk JS đã precache). E2E `offline.spec.ts` 10/10 ở máy tính + điện thoại (9 passed một lượt, test dài `offline:30` ở điện thoại quá 30 s vì máy chậm, chạy lại riêng: 1 passed); test này đi qua lớp phủ kết quả ("Màn tiếp") khi mất mạng |
| 4 | Song ngữ, giọng đọc | Không đổi | Không thêm câu đọc. `TomoBubble` chỉ là phụ đề, màn vẫn đọc bằng `speaker.say` như trước |
| 5 | Nhóm tuổi | Đạt | Nút và ô dùng `--touch` / `--type-scale` (Hạt, Mầm 80 px, Chồi 64 px, Cây 48 px); cỡ ô trẻ nhỏ giữ như cũ (Nghe Chọn 120 px, Tìm Chữ 140 px qua `--tile-min`). E2E `layout` (Mầm / Chồi ở 390 px) |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu bài học, không thêm hình / phông |
| 7 | Quảng cáo, mua bán | Đạt | Không đổi luật quảng cáo. Khối `AdBanner` và lời mời +3 Đèn Pin vẫn ở trong khung kết quả (giờ là lớp phủ); test `adComponents.test.ts` (ResultPanel, toàn màn hình chỉ ở "Màn tiếp") xanh |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | `AccountView.vue` chỉ đổi thẻ bọc và bong bóng lời; không đổi luồng đăng nhập, không log mới, không `v-html` |
| 9 | Cấu hình, build | Đạt | Không có biến môi trường mới. `pnpm build` xanh (game 32 s, admin 2 s), không cảnh báo |
| 10 | Chạy thật, E2E | Đạt | E2E mới `ui-components.spec.ts` 4/4 (máy tính + điện thoại); trên mã `origin/main` test Ghép Đôi đỏ đúng chỗ kiểm lớp phủ (`role=dialog`). `play` 16/16, `layout` 14/14, `offline` 10/10, tổng 44 passed, chạy theo từng nhóm `--workers=1` vì máy chung hết RAM (preview `vite` chết `ENOMEM` khi chạy cả bốn file một lượt; không phải lỗi code). Ảnh trước / sau ở khổ 390×844 (Pixel 7) và 1280×800: `ui-match-board`, `ui-match-result`, `ui-listen`, `ui-listen-result` (đính kèm PR theo UI-16, không commit) |
| 11 | Tài liệu | Đạt | `tasks.md` việc 3 `[x]`; `docs/feature-checklist.md`; `docs/ai/00-overview.md`; `docs/ai/40-conventions.md`; `docs/audio.md` |
| 12 | Self review | Đạt | Tự đọc lại diff, sửa 3 chỗ: (1) Python ghi CRLF vào 5 file tài liệu, đổi lại LF; (2) `.save-notice` của App hoà độ ưu tiên với `margin: 0` của `TomoBubble`, đổi thành `.tomo-bubble.save-notice`; (3) thẻ "Xoá tài khoản" đổi thành `form.danger-box` để thắng nền của `UiCard` |
| 13 | Review + phản biện | Đạt | 1 vòng, 0 Critical / High, 3 Medium, 7 Low. Đã sửa 3 Medium và L4, L6, L7, L10 |
| 14 | Bảo mật | Đạt | 1 lượt riêng (cùng reviewer, phần tách riêng): 0 finding. Không `v-html`, lời Tomo qua nội suy chữ (đã escape), không request / lưu trữ / link mới |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + file chưa commit (đúng sai, a11y, lớp phủ, CSS) | 0 | 0 | 3 | 7 | 0 |
| 1 | Bảo mật | 0 | 0 | 0 | 0 | 0 |

Không có finding Critical / High nên không cần phản biện. Đã sửa:

- **M1:** chạm vùng tối làm focus rơi về `<body>`, Tab sau đó xuống nút bị che. Nay giữ Tab ở cả lớp phủ, `mousedown`
  trên vùng tối bị chặn, focus ngoài khung thì Tab / Shift+Tab đưa về nút đầu / cuối. Có unit test và E2E.
- **M2:** đóng lớp nghỉ / cổng phụ huynh khi đang có kết quả thì App đưa focus về tiêu đề bị che. Nay `focusHeading`
  ưu tiên lớp phủ kết quả. Có test ở `App.test.ts`.
- **M3:** lời báo lưu / đồng bộ bị lớp phủ che. Nay `position: relative; z-index: 16`.
- **L4:** không có gì để focus thì Tab giữ ở khung (không còn `!` trên phần tử rỗng); bộ chọn thêm `input`, `[tabindex]`.
- **L6:** `overscroll-behavior: contain` để cuộn lớp phủ không kéo trang dưới.
- **L7:** bỏ `aria-live` trên hộp thoại (focus đã đọc nhãn và nội dung), tránh đọc hai lần.
- **L10:** sửa comment sai về thẻ kiến thức dưới lớp phủ.

## Còn lại

- **Low chưa sửa:**
  - L5: quảng cáo web dạng iframe trong khung kết quả: phím Tab bên trong iframe không tới `trapTab`, focus có thể thoát;
  - L8: ô bị loại (`out`) vẫn mờ `opacity: 0.3` như cũ (không phải lỗi mới), có thể đổi kiểu giống nút tắt;
  - L9: thay đổi nhìn thấy do chuyển sang thành phần chung: ô Tìm Chữ viền 2 px bo 16 px (trước 3 px / 22 px), chữ ô Nghe
    Chọn `--text-lg`, lời báo lưu thành bong bóng thay dải vàng cả bề ngang. Xem ảnh trước / sau.
- **Chưa chuyển (việc sau):** các nút `.primary` / `.back` toàn cục ở màn khác; thẻ Lật Thẻ Nhớ, chữ Xếp Câu, thẻ Viết Lại Từ
  (khác kiểu ô đáp án); lời Tomo ở bản đồ (`IslandView`, việc 7 đang làm) và trang chủ (`HomeView`, việc 6 đang làm).
- **Tiếng chạm nút** (việc 4 để lại cho nút dùng chung) chưa có: cần chọn thêm một file CC0 (Kenney) và nghe thử; chưa thêm
  để không đổi bộ âm thanh khi chưa nghe.
- Tomo vẫn là emoji tới khi có hình của hoạ sĩ (việc 9).
