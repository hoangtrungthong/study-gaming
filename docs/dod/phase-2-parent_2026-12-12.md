# Góc phụ huynh (phase-2 P2-E)

Ngày 2026-12-12. Feature. Spec `phase-2` việc 18.1–18.6 (design §8, P2-Q29…P2-Q33; chủ sản phẩm đã chốt 15 điểm ở §12).
Nhánh `feat/parent-corner-core`, cắt từ `origin/main` `cdcaf0e`. Chưa commit: mọi thay đổi còn trong cây làm việc.

## Đã làm

- **Báo cáo (18.1):** `packages/content/src/progress/report.ts` `parentReport(doc, today, file)`, hàm thuần, không gửi đi
  đâu. Phút chơi 7 ngày (cũ tới mới) và 30 ngày cộng mọi máy, số ngày học trong 30 ngày, chuỗi ngày (`computeStreak`),
  `srsSummary`, sao mỗi đảo (theo tiền tố mã màn), số bài Luyện gõ có sao, kỷ lục gõ (`typingBest`, chỉ đọc), phần của Hạt
  (số chữ đã học, gợi ý chuyển sang Mầm như ở Cài đặt).
- **Giới hạn giờ theo hồ sơ (18.2):** `apps/game/src/progress/playTime.ts` đọc `settings.playLimit` / `playExtra` trong gói
  của hồ sơ đang chơi (`limitMinutes`, `extraMinutes`; kiểm lại theo nhóm bằng `parseSettings`). Chưa đặt thì như cũ (Hạt 15,
  Mầm 20, Chồi nhắc 30, Cây không). `null`: trẻ nhỏ không giới hạn, nhóm lớn tắt nhắc. Cây bật nhắc 45 / 60 / 90.
- **Cổng khi đổi hồ sơ (18.3):** `switchNeedsGate(from, to)` ở `packages/content/src/ages.ts`. `ProfilePickerView.vue`
  hỏi `ParentGate` khi rời hồ sơ Hạt / Mầm sang Chồi / Cây; giữa trẻ nhỏ, từ nhóm lớn sang trẻ nhỏ, chọn lại chính mình thì
  không. Cổng đang mở thì chạm hồ sơ khác (bàn phím tới được) bị bỏ qua.
- **Màn Góc phụ huynh (18.4):** `AppScreen` thêm `'parent'` (`AD_SCREEN.parent = 'parent'`, không quảng cáo; nằm trong
  `SETTINGS_AREA` nên lớp bố mẹ vẫn mở khi quay lại; Back của Android về Cài đặt). `views/ParentCornerView.vue` bốn thẻ:
  - Báo cáo: cột phút 7 ngày, 30 ngày, chuỗi, từ vựng, sao mỗi đảo, Luyện gõ, chữ cái của Hạt, 10 từ hay sai có hình,
    nghĩa và nút nghe.
  - Thời gian chơi: ô chọn phút mỗi ngày theo nhóm (`PLAY_LIMIT_CHOICES`), "Không giới hạn" / "Tắt nhắc nghỉ", phút mở
    thêm 10 / 15 / 20 cho trẻ nhỏ.
  - Hồ sơ: tên hồ sơ, giải thích cổng khi đổi hồ sơ, nút Tài khoản (phần đồng ý của phụ huynh chờ Q-5).
  - Bỏ quảng cáo: mở màn mua có sẵn, đã mua thì lời cảm ơn.
  - Nút "Góc phụ huynh" trong phần "Dành cho bố mẹ" của Cài đặt (sau nút giữ 2 giây + cổng, UI-8).
- **Đổi nhóm tuổi ở Cài đặt** (`SettingsView.vue` `applyAge`): giá trị giờ chơi không hợp nhóm mới về mặc định (design
  §8.3); `null` cũng bỏ khi đổi giữa trẻ nhỏ và nhóm lớn vì đổi nghĩa.
- **E2E (18.5):** `apps/game/e2e/parent.spec.ts`: vào qua cổng, đặt 10 phút cho Mầm, `page.clock` chạy 10 phút trong màn
  chơi thì hiện lớp nghỉ và cổng; Mầm → Cây qua cổng (Thôi thì ở lại); Cây → Mầm, Mầm ↔ Hạt không cổng.
- **Tài liệu (18.6):** `tasks.md` việc 18 `[x]`; design §8.2, §8.4 khớp code; `docs/game-design.md` mục 4 (dòng phụ huynh
  chỉnh giờ) và mục 9 (Góc phụ huynh); `docs/feature-checklist.md`; `docs/ai/00-overview.md`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Yêu cầu 9.1–9.6: lối vào sau cổng (`SettingsProfile.test.ts`, `App.test.ts`), báo cáo (`report.test.ts`, `ParentCornerView.test.ts`), giới hạn giờ (`playTime.test.ts` bảng nhóm × giá trị), đổi hồ sơ (`ages.test.ts`, `ProfilePickerView.test.ts`), chuỗi Mầm và gợi ý Hạt → Mầm ở báo cáo, chỉ trên máy. Phần tài khoản chờ Q-5 (spec ghi rõ) |
| 2 | Test xanh | Đạt | `packages/content`: 37 file, 735 passed. `apps/game`: 112 file, 1172 passed, 0 failed (`vitest run --coverage --maxWorkers=1`). Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs cdcaf0e`: 9 file, mọi file 100% (`ParentCornerView.vue` 41/41, `playTime.ts` 53/53, `report.ts` 14/14, `App.vue` 203/203). Không thêm `v8 ignore` |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm -r typecheck` sạch, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Chưa đạt | Không thêm file tĩnh; màn mới nằm trong bundle đã precache. `offline.spec.ts` khổ máy tính: 4 / 5 passed, ca "thẻ ôn đến hạn hôm sau" quá giờ rồi máy chủ preview chết vì `ENOMEM` (máy chạy nhiều agent); khổ điện thoại không chạy được vì máy chủ đã chết. Đã thử lại 1 lần, cùng lỗi. Chờ CI |
| 4 | Song ngữ, giọng đọc | Không đổi | Màn của người lớn, không thêm câu đọc. Nút nghe từ hay sai dùng `termSegment` có sẵn |
| 5 | Nhóm tuổi | Đạt | Lựa chọn giờ theo nhóm (Hạt / Mầm 10–60 + không giới hạn, Chồi 30 / 45 / 60 + tắt, Cây 45 / 60 / 90), có test cho từng nhóm (`playTime.test.ts`, `ParentCornerView.test.ts`, `SettingsProfile.test.ts`) |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu bài học |
| 7 | Quảng cáo, mua bán | Đạt | `AD_SCREEN.parent = 'parent'` (`App.test.ts` kiểm `adActivity.base`). Thẻ Bỏ quảng cáo chỉ mở màn mua có sẵn. `ads-off.spec.ts` khổ máy tính 4 / 4 passed; khổ điện thoại không chạy được (máy chủ preview chết vì `ENOMEM`) |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | `parentReport` thuần, màn không gọi mạng; giờ chơi nằm trong `settings` của gói, chỉ đi theo đồng bộ có sẵn (E-1). Không có secret |
| 9 | Cấu hình, build | Đạt | Không có biến mới. Bản build của E2E (`vue-tsc` + `vite build` + preview) chạy được |
| 10 | Chạy thật, E2E | Đạt | `parent.spec.ts` 4 passed (máy tính + điện thoại); `progress.spec.ts` 10 passed. Ảnh `parent-corner` chụp ở hai khổ (`test-results/`) |
| 11 | Tài liệu | Đạt | Xem "Đã làm", mục tài liệu |
| 12 | Self review | Đạt | Tự đọc lại diff, sửa 2 chỗ: `pick()` bỏ qua khi cổng đang mở; ô chọn giờ hiện "Mặc định" khi Cây có `null` |
| 13 | Review + phản biện | Đạt | 2 lượt review (lõi 18.1–18.3, màn 18.4–18.5): 0 Critical / High. Đã sửa Medium "đổi nhóm tuổi giữ giờ cũ" và 2 Low; 1 Medium / Low còn lại là câu hỏi cho chủ sản phẩm |
| 14 | Bảo mật | Đạt | Chiều bảo mật / dữ liệu trẻ em trong cả hai lượt review: không finding. Lỗ "tạo hồ sơ Chồi để chơi tiếp" ghi ở "Còn lại" |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | 18.1–18.3 (đúng sai, test, bảo mật) | 0 | 0 | 1 | 3 | 0 |
| 2 | 18.4–18.5 (đúng sai, điều hướng, quảng cáo, a11y, token, E2E, bảo mật) | 0 | 0 | 1 | 3 | 0 |

Không có Critical / High nên không cần phản biện. Đã sửa:

- **Vòng 2 Medium:** đổi nhóm tuổi giữ `playLimit` cũ trong bộ nhớ (ô chọn trống, đổi lại nhóm thì giá trị cũ lưu lại). Nay
  `applyAge` chuẩn hoá bằng `parseSettings` + `assignSettings`, có test.
- **Low:** chạm hồ sơ khác khi cổng đang mở (vòng 1); `null` của Cây làm ô chọn trống (vòng 2); `null` giữ khi đổi Chồi → Mầm
  thành không giới hạn (vòng 1). Kiểm "không quảng cáo" trong `parent.spec.ts` không thể đỏ nên bỏ, dựa vào test `App.test.ts`.

## Còn lại

- **Câu hỏi cho chủ sản phẩm:** bé Hạt / Mầm hết giờ vẫn tạo được hồ sơ Chồi mới (Thêm hồ sơ chỉ hỏi cổng khi chọn Cây) và
  chơi tiếp. Design §8.4 ghi "Tạo … qua cổng như nay" nên chưa đổi. Có hỏi cổng cho "Thêm hồ sơ" khi hồ sơ đang chơi là trẻ
  nhỏ không?
- Giới hạn giờ chỉnh cho hồ sơ đang chơi; muốn chỉnh hồ sơ khác thì đổi hồ sơ rồi mở lại góc.
- Phần tài khoản / đồng ý của phụ huynh trong góc chờ Q-5.
- E2E `offline.spec.ts`, `ads-off.spec.ts` khổ điện thoại chưa chạy xong trên máy này (`ENOMEM`), chờ CI.
- `origin/main` đã có PR #61 (alphabet trên bản đồ Mầm) chạm `docs/ai/00-overview.md`, `docs/feature-checklist.md`,
  `docs/game-design.md`: rebase có thể phải gộp tay các dòng tài liệu.
