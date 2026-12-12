# Kế hoạch triển khai — Làm lại giao diện (ui-redesign)

Thứ tự theo UI-13: sửa nhanh → token và thành phần dùng chung → từng màn khi có hình. Mỗi bước một nhánh và một PR.

Mỗi việc kèm test. File code bị đổi đạt 100% dòng. E2E ở khổ điện thoại (390×844) và máy tính (1280×800) xanh, có ảnh
trước / sau. Không thêm thư viện (UI-3).

- [x] 0. Hỏi chủ sản phẩm UI-1…UI-13. Xong 2026-12-10: chốt theo đề xuất, cả UI-Q1…UI-Q3 (thành UI-14…UI-16).
- [x] 1. Sửa nhanh, nhánh `feat/ui-quick-fixes` (audit §6, Yêu cầu 1). Đã merge (PR #31)
  - [x] 1.1 Viết Lại Từ không tràn ngang; E2E "không tràn ngang ở 390 px" cho cả 9 trò
  - [x] 1.2 Thanh nút Đưa Bit dính đáy
  - [x] 1.3 Viền focus, sao, viền thẻ ≥ 3:1; chữ phụ thẻ đảo ≥ 4,5:1
  - [x] 1.4 Phản hồi đúng / sai: ✓ / ✗, giữ màu ≥ 900 ms, nảy / rung, tôn trọng reduced-motion
  - [x] 1.5 Màn kết quả: sao lần lượt, Tomo to, "Màn tiếp" là nút chính
  - [x] 1.6 `GameHud.vue` cho 9 trò: nút về, thanh tiến độ, Đèn Pin, "Nghe lại" cùng chỗ
  - [x] 1.7 Trang chủ: đảo lên trước, nhiệm vụ gọn, chuỗi ngày thành chip
  - [x] 1.8 Màn người lớn: nút nguồn dữ liệu, bỏ câu lặp, điều khiển ≥ 44 px
- [x] 2. Token và phông (Yêu cầu 2), nhánh `feat/ui-tokens`
  - [x] 2.1 Token màu / chữ / bo / khoảng cách / độ sâu / chuyển động theo hướng A, thay màu viết cứng trong `.vue` và Phaser.
    Xong 2026-12-10: `apps/game/src/theme/tokens.css` + `tokens.ts` (Phaser), test giữ hai bản khớp và chặn mã màu cứng
  - [x] 2.2 Ba mật độ theo nhóm tuổi (UI-7). Xong 2026-12-10: `<html data-age>` (`theme/density.ts`), `--touch` 80 / 64 / 48 px
    và `--type-scale` 1,25 / 1 / 0,95 (Hạt dùng mật độ Mầm), áp cho nút chính và tiêu đề thanh trên
  - [x] 2.3 Phông Baloo 2, Nunito, Andika, M PLUS Rounded 1c đóng gói offline; kiểm dấu tiếng Việt. Xong 2026-12-10 (chủ dự án
    đồng ý thêm gói): `@fontsource/{nunito,baloo-2,andika,m-plus-rounded-1c}` 5.3.1 (OFL-1.1) nạp ở `theme/fonts.ts`, thay Noto
    Sans / Noto Sans JP (gỡ hai gói); `fonts.test.ts` kiểm phông có đủ chữ có dấu tiếng Việt và kana / kanji của nội dung,
    E2E offline kiểm phông nạp được khi mất mạng; ghi công ở màn "Nguồn dữ liệu"
  - [x] 2.4 Reduced-motion cho cả Phaser. Xong 2026-12-10: `theme/motion.ts` (`sceneMotion`), Mưa Chữ và Hứng Sao chỉ mờ dần
- [x] 3. Thành phần dùng chung (Yêu cầu 3): nút, thẻ, ô đáp án, lớp phủ kết quả, bong bóng lời Tomo. Xong 2026-12-11, nhánh
  `feat/ui-components`: `components/UiButton.vue` (ba loại `primary` / `secondary` / `ghost`, cỡ `big`, nút tắt không mờ),
  `UiCard.vue` (viền `--edge`, `raised`), `AnswerTile.vue` (ô đáp án: `feedback` + `state`, cỡ qua `--tile-min`), `TomoBubble.vue`,
  `ResultPanel.vue` thành lớp phủ (`role="dialog"`, giữ Tab, cộng vùng an toàn). Đã chuyển: Nghe Chọn, Ghép Đôi, Tìm Chữ / Chọn
  Hình (ô đáp án), thẻ kiến thức / Tài khoản / Nguồn dữ liệu (thẻ), lời báo lưu / đồng bộ và Tài khoản (bong bóng). Test
  `components/ui.test.ts`, E2E `e2e/ui-components.spec.ts`. Còn lại (việc sau): nút `.primary` / `.back` toàn cục ở các màn
  khác, lời Tomo ở bản đồ / trang chủ (việc 6, 7), tiếng chạm nút (cần chọn file CC0), Tomo của hoạ sĩ (việc 9)
- [x] 4. Âm thanh hiệu ứng CC0 (Yêu cầu 4, UI-10). Chọn file, ghi nguồn, precache, công tắc. Xong 2026-12-10, nhánh
  `feat/ui-sfx`: 4 tiếng Kenney Interface Sounds (CC0) ở `public/sfx/`, `src/audio/sfx.ts`, công tắc trong Cài đặt, ghi công ở
  màn Nguồn dữ liệu (docs/audio.md mục 6). Còn lại (việc sau): tiếng chạm nút (cùng nút dùng chung, việc 3), tiếng trong trò
  Phaser / Vẽ Kana / Tô Chữ, nhạc nền bản đồ (việc 7)
- [x] 5. Bộ emoji đóng gói (Yêu cầu 5, UI-4, UI-15): Twemoji, ghi công CC-BY. Xong 2026-12-10, nhánh `feat/ui-emoji`:
  SVG Twemoji 17.0.3 cho emoji người chơi thấy ở `apps/game/public/emoji/` (precache), `EmojiIcon.vue` ở 9 chỗ hiện emoji
  bài học, `pnpm twemoji` + `packages/content/src/emoji.test.ts` (báo thiếu / thừa), nguồn `twemoji` trong `credits.json`.
  Chưa: nhãn nghĩa của Mưa Chữ (Phaser) vẫn dùng emoji của máy
- [x] 6. Theo tuổi (Yêu cầu 6): trang chủ Mầm, Cài đặt hai lớp + cổng giữ 2 giây, chuỗi ngày Mầm ở khu phụ huynh. Xong
  2026-12-11, nhánh `feat/ui-age`: `HomeView.vue` bố cục `.home-mam` (Tomo + `MissionCard` `big`, ba đảo chỉ hình và sao, không
  chuỗi ngày); `SettingsView.vue` lớp bé (âm thanh, giọng UK / US) + phần "Dành cho bố mẹ" sau `ParentHoldButton.vue` (giữ 2
  giây, chạm nhẹ thì Tomo đọc `parentHold`) và cổng phụ huynh của `App.vue` (`parentUnlocked`); chuỗi ngày Mầm ở phần bố mẹ
  (tính từ `activeDays`, không lưu thêm); Hạt mở thẳng lớp bé. Test: `ParentHoldButton.test.ts`, `SettingsProfile.test.ts`,
  `HomeView.test.ts`, `MissionCard.test.ts`, `App.test.ts`, `e2e/age.spec.ts`
- [x] 7. Bản đồ đường đi (Yêu cầu 7, UI-6). Xong 2026-12-11, nhánh `feat/ui-map`: `IslandView.vue` thành một đường đi cuộn dọc
  (hàm thuần `views/mapPath.ts`: điểm lệch theo sóng, nét SVG `preserveAspectRatio="none"` + `non-scaling-stroke`, phần đã đi tô
  đậm), bỏ tab tầng (tầng là biển tên, tầng khoá chỉ có biển), điểm "Bạn ở đây" có Tomo nhún (tắt khi giảm chuyển động), nút
  "Về chỗ của mình" dính đáy vùng bản đồ (không đè banner), điểm "Ôn" (`ReviewButton.vue`) đứng ngay trước "Bạn ở đây", cỡ điểm
  theo `--touch`, không `filter`. Test `mapPath.test.ts`, `IslandView.test.ts`, E2E `e2e/map.spec.ts`. Còn lại: nhạc nền bản đồ
  (UI-10) chờ chủ sản phẩm chọn bản nhạc CC0; đo khung hình trên Android yếu ở việc 10
- [x] 8. Quảng cáo theo UI-12 (Yêu cầu 9, UI-14): chỉ "Màn tiếp" hiện toàn màn hình. Cập nhật `mvp-ads` CC-16, `docs/ads.md`, E2E ads
  — Xong 2026-12-10, nhánh `feat/ui-ads-next`: cờ `NextStep.interstitial` (chỉ "Màn tiếp" trong `App.vue`), `ResultPanel.vue`
  chỉ gọi `maybeInterstitial()` ở nút đó; test `adComponents.test.ts`, `App.test.ts`, `e2e/ads.spec.ts`
- [ ] 9. Tomo và icon của hoạ sĩ (Yêu cầu 8, UI-2, UI-3). Chặn bởi việc thuê hoạ sĩ (chủ sản phẩm)
- [ ] 10. Đo hiệu năng trên Android cấu hình thấp (Yêu cầu 10)
