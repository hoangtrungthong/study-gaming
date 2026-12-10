# Góc chữ cái và điều hướng của Hạt (alphabet việc 5.1–5.4)

Ngày 2026-12-10, feature. Nguồn: spec `.kiro/specs/alphabet/` (AB-Q1 (a), AB-Q5 (a), AB-Q6 (a), AB-Q13 (a); design §8;
tasks 5.1–5.4). Nhánh `feat/alphabet-corner` từ `feat/alphabet-games` (PR #37), một commit.

## Đã làm

- `views/AlphabetHomeView.vue` (màn `'abc'`): Tomo (chạm thì chào), tiêu đề "Góc chữ cái", nút "Chơi" lớn mở màn chữ cái
  chưa xong kế tiếp (hết thì chơi lại ngẫu nhiên một màn đã xong), dải 26 chữ (chữ đã học sáng, chạm đọc tên chữ + từ ví
  dụ), nút đổi hồ sơ, nút Cài đặt. Mọi nút đọc tên trước khi chuyển (`readLabel`).
- `App.vue`: `hatCorner` (hồ sơ Hạt và màn chữ cái đã hiện); một watcher `[screen, hatCorner]` đưa mọi đường về trang
  chủ / đảo của Hạt (rời trò, Back, đổi hồ sơ, đổi nhóm tuổi) vào `'abc'`, nhóm khác không ở `'abc'`; Hạt không mở màn
  không phải chữ cái (mã màn từ, Chơi tự do, ôn); "Màn tiếp" sau màn chữ cái là màn chữ cái kế tiếp (hết màn chữ cái thì
  Hạt dừng, nhóm khác đi tiếp theo bản đồ); `AD_SCREEN.abc = 'home'`.
- Cổng phụ huynh chung `parentGateNext`: Cài đặt của Hạt (AB-Q13 (a)); nút "Mở Tài khoản" của dải báo đồng bộ với hồ sơ
  Hạt / Mầm đã đăng nhập (finding bảo mật có từ trước, sửa luôn). Đổi màn bằng đường khác thì cổng đóng.
- `native/backButton.ts`: `'abc'` là màn gốc, Back thoát app.
- `SettingsView.vue`: Hạt học hết 26 chữ thì hiện lời nhắc phụ huynh (`abcParentDone`), không tự đổi nhóm (AB-Q6 (a)).
- `@study/content` câu mới: `abcHello`, `abcPlay`, `abcAllDone`, `abcParentDone`.
- Tài liệu: design §8.1 (watcher thay `homeScreen()`, cổng), tasks 5.1–5.4 `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 5.1: `App.test.ts` "góc chữ cái của Hạt" + `backButton.test.ts`; 5.2: `AlphabetHomeView.test.ts` (5 test); 5.3: `App.test.ts` (chặn mã màn từ, "Màn tiếp", rời trò về góc); 5.4: `App.test.ts` (cổng Cài đặt, đổi nhóm tuổi), `SettingsView` lời nhắc. 5.5 chưa làm (xem "Còn lại") |
| 2 | Test xanh | Đạt | content `563 passed`; game `914 passed`. Không thêm skip / todo |
| 2a | Độ phủ 100% file bị đổi | Đạt | `coverage-changed feat/alphabet-games`: `App.vue` 194/194, `backButton.ts`, `AlphabetHomeView.vue` 30/30, `SettingsView.vue` 51/51, `phrases.ts` đều 100% |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm typecheck`, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Màn mới là component trong bundle chính, không file tải thêm; E2E `offline.spec.ts` xanh |
| 4 | Song ngữ, giọng đọc | Đạt | Câu mới trong `phrases` nên vào `pnpm speech-list`; tên chữ đọc bằng `letterSegments`; đang dùng giọng của máy tới việc 6 |
| 5 | Nhóm tuổi | Đạt | Góc chữ cái chỉ cho Hạt; Mầm chơi màn chữ cái từ bản đồ, "Màn tiếp" đi tiếp theo bản đồ khi hết chữ cái (`App.test.ts`); Chồi / Cây không đổi |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu |
| 7 | Quảng cáo, mua bán | Đạt | `AD_SCREEN.abc = 'home'`, luật quảng cáo từ chối Hạt; `pnpm ads:check` sạch |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Cài đặt và Tài khoản (đã đăng nhập) của trẻ nhỏ sau cổng phụ huynh; xem mục 14 |
| 9 | Cấu hình, build | Đạt | Không biến mới; `pnpm build` xanh (gồm PWA); `pnpm ads:check`: 48 file không có mã quảng cáo |
| 10 | Chạy thật, E2E | Đạt | `CI=1 pnpm exec playwright test`: `112 passed, 8 skipped, 2 failed`. 2 đỏ là `ads-off.spec.ts` nhóm Hạt, vì Cài đặt của Hạt giờ qua cổng phụ huynh: thêm `passParentGate`, chạy lại `ads-off.spec.ts` `8 passed`. E2E riêng góc chữ cái ở việc 7 (file chữ cái còn `draft`) |
| 11 | Tài liệu | Đạt | design §8.1, tasks 5.1–5.4 |
| 12 | Self review | Đạt | Tự sửa 2 chỗ: ParentGate nằm trong `inert` / `dialogOpen`, Back đóng cổng trước |
| 13 | Review + phản biện | Đạt | 1 vòng, không Critical / High; 1 Medium + 2 Low đã sửa (bảng dưới) |
| 14 | Bảo mật | Đạt | Lượt riêng: 0 Critical / High; 1 Medium có từ trước (Tài khoản mở từ dải báo đồng bộ không qua cổng với hồ sơ trẻ nhỏ) đã sửa |
| 15 | CI xanh | Chưa đạt | Chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 (đúng sai, điều hướng, test) | `feat/alphabet-games` + chưa commit | 0 | 0 | 1 | 5 | 0 |
| 1 (bảo mật) | như trên | 0 | 0 | 1 (có từ trước) | 0 | 0 |

Đã sửa: "Màn tiếp" của Mầm sau màn chữ cái cuối đi tiếp theo bản đồ (chỉ góc của Hạt dừng ở chữ cái); cổng phụ huynh đóng
khi màn đổi bằng đường khác; ghi chú watcher thay `homeScreen()` ở code và design; cổng cho Tài khoản từ dải báo đồng bộ
(chỉ khi đã đăng nhập, chưa đăng nhập thì màn Tài khoản tự có cổng, không chặn hai lần). Không sửa (Low, ghi lại): Tomo
không tự chào khi vào góc (chạm mới chào); ô chữ vừa chạm giữ viền; chưa có test Safari prompt / đổi hồ sơ Hạt→Mầm qua
màn chọn hồ sơ (đổi nhóm tuổi ở Cài đặt đã có test); cổng nằm ngoài chuỗi `lock` (hiện `lock` chỉ có lúc đang chơi).

## Còn lại

- 5.5: nhóm "ABC" trên bản đồ của Mầm, `islandNext`, tổng sao ở `HomeView`.
- Góc chữ cái chỉ hiện khi file chữ cái hết `draft` (việc 9, chủ nội dung duyệt) hoặc ở bản xem trước; bản phát hành hiện
  tại Hạt vẫn dùng trang chủ thường.
- Nhãn "Về đảo" / "← Đảo" ở bảng kết quả và thanh trò vẫn ghi "đảo" với Hạt (bấm vẫn về góc chữ cái); quà gợi ý hằng ngày
  của Hạt vẫn chạy.
- E2E riêng góc chữ cái và ba trò ở việc 7.
