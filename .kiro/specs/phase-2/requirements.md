# Tài liệu yêu cầu — Giai đoạn 2 "Mở rộng" (phase-2)

> Viết ngày 2026-12-10. Chưa code. Chủ sản phẩm chốt 2026-12-10: **mọi câu P2-Q1…P2-Q40 theo phương án đề xuất** (bảng
> "Đã chốt" dưới; P2-Q9 là (b), còn lại (a)).

## Giới thiệu

Kịch bản ghi giai đoạn 2: "Đủ khuôn game, mỗi đảo 4–5 vùng, ôn tập thông minh, Nhà của Tomo, góc phụ huynh, iOS → Phát
hành chính thức" (`docs/game-design.md:542`). Ôn tập thông minh đã xong (spec `review-srs`, `docs/feature-checklist.md:69`).
Chủ sản phẩm muốn có "kịch bản" cho phần còn lại, và thêm một trò mới: **Luyện gõ bàn phím**.

Spec này chia việc thành sáu nhóm:

| Nhóm | Nội dung |
|---|---|
| **P2-A** | Trò mới "Luyện gõ bàn phím" (chủ sản phẩm yêu cầu, làm trước) |
| **P2-B** | Các khuôn trò chưa làm: E1, E3, J2, J3, trò riêng IT (I2–I9), màn trùm (§5.6); G6–G8 tuỳ P2-Q11 |
| **P2-C** | Mỗi đảo 4–5 vùng: duyệt thêm vùng `draft` theo quy trình `content-sources` |
| **P2-D** | Nhà của Tomo (§9) |
| **P2-E** | Góc phụ huynh: báo cáo, giới hạn giờ, đổi hồ sơ |
| **P2-F** | Bản iOS: App Store, mua bỏ quảng cáo bằng Apple IAP (§10.5) |

Mỗi nhóm sẽ có `design.md` / `tasks.md` riêng (hoặc spec con) khi các câu của nhóm đó đã chốt.

**Ngoài phạm vi:**

| Phần | Thuộc |
|---|---|
| E2 Đọc Theo Tomo (chấm phát âm) | chờ Q-7; kịch bản để chấm phát âm ở giai đoạn 3 (`game-design.md:543`) |
| Thi đấu, bảng xếp hạng, công cụ giáo viên | giai đoạn 3 (`game-design.md:543`), liên quan Q-14 |
| Bảng chữ cái, nhóm Hạt, góc chữ cái | spec `alphabet` (đang làm trên nhánh `feat/alphabet-corner`) |
| Hình Tomo, icon, token, bản đồ đường đi, Cài đặt hai lớp | spec `ui-redesign` (UI-1…UI-16) |
| Ôn tập lặp lại ngắt quãng | spec `review-srs` (đã xong) |
| Đăng nhập bằng số điện thoại (Zalo ZNS) | "sau MVP, khi có doanh thu" (Q-3), không gắn với giai đoạn 2 trong kịch bản |
| Tầng sau của mỗi đảo (A2, N4, IT phổ thông…) | spec `content-sources`; P2-C chỉ lo vùng của tầng đầu |

## Hiện trạng đã rà trong code (cây làm việc 2026-12-10, nhánh `feat/alphabet-corner` chưa merge)

### Trò

- 12 trò trong `games` (`apps/game/src/games/registry.ts:22-114`): match, rain, star, listen, memory, sentence, write, kana,
  maze và ba trò chữ cái trace, find, picture (spec `alphabet`, đang thêm). Kiểu `GameKind`
  (`packages/content/src/types.ts:103-104`), tên đọc `gameNamesVi` (`packages/content/src/speech.ts:102`), trò theo đảo
  `gameAllowed` (`packages/content/src/regions.ts:177-183`), Chơi tự do `gamesFor` (`registry.ts:118`).
- Chưa có: G6–G8, E1–E3, J2, J3, I2–I9, màn trùm (`docs/feature-checklist.md:16-28`).
- Màn trùm đã có chỗ trong kiểu: `kind?: 'boss'` (`types.ts:127`), chỉ được là màn cuối vùng (`validate.ts:225-226`). Nhưng
  khuôn vùng đòi **đúng 6 màn** (`REGION_SHAPE`, `validate.ts:253, 278`), nên chưa thêm được màn thứ 7. CS-Q7: màn trùm
  "không tính vào quy tắc khác trò" (`.kiro/specs/content-sources/requirements.md:199-200`).
- `LearnItem` không có trường nhóm chủ đề (động vật, đồ ăn…) (`types.ts:52-79`). E1 Thư Viện Bay và I5 Dọn Kho cần chia
  nhóm.

### Gõ phím

- Mưa Chữ và Viết Lại Từ: trẻ nhỏ (`isLittle`, gồm Hạt và Mầm) dùng `VirtualKeyboard.vue`
  (`RainView.vue:52`, `ageConfig.ts:122-123`). Bàn phím này **chỉ có các chữ khác nhau của đáp án, xáo thứ tự**
  (`VirtualKeyboard.vue:7-12`), không phải QWERTY. Nghĩa là Mầm đang **chọn chữ**, chưa thật sự gõ. Kịch bản ghi đúng như
  vậy (`game-design.md:64`).
- Chồi / Cây gõ vào ô `<input>` thật (`RainView.vue:395-409`), nên bộ gõ tiếng Việt (Telex) và tiếng Nhật của máy vẫn chạy.
- Chưa có trò nào dạy vị trí phím.

### Vùng và nội dung

- Tầng hiện có: `TIERS` = en `A1`, ja `N5`, it `kids` (`regions.ts:30-34`).
- Số vùng (đếm trong file dữ liệu): `data/regions/en/A1.json` 52 vùng (2 đã duyệt), `ja/N5.json` 34 vùng (2 đã duyệt),
  `it/kids.json` 6 vùng (2 đã duyệt). Vùng draft kế tiếp: `en-r3` "Ngôi Nhà Của Bé", `en-r4` "Phố Hàng Xóm", `en-r5`
  "Quảng Trường Làm Quen"; `ja-r3` "Ngôi Nhà Ấm Áp", `ja-r4` "Căn Bếp Nhỏ", `ja-r5` "Cầu Vồng Sắc Màu"; `it-r3` "Bàn Máy
  Tính", `it-r4` "Thư Viện Mạng", `it-r5` "Phòng Trình Chiếu".
- Quy trình duyệt hiện tại: chủ sản phẩm **duyệt cả tầng một lần** (D-3, `docs/content-authoring.md:316`), bảng duyệt
  `pnpm content-sources review-sheet`. `build-tiers` chỉ xoay 5 trò từ vựng cho màn dạy (`content-authoring.md:301-304`).

### Phần thưởng và Nhà của Tomo

- Chưa có đồ trang trí. Quảng cáo có thưởng đã có loại `doubleDecor` gắn chỗ `region-reward` (`ads/rules.ts:28`) nhưng
  "chưa có nơi cộng" (`ads/rewards.ts:19`).
- Gói tiến độ `schema` 2 (3 với hồ sơ Hạt, `packages/content/src/progress/types.ts:122-125`). Thêm trường mới vào gói thì
  phải tăng `schema` và thêm bước `migrateProgress` (alphabet, ràng buộc 8).

### Phụ huynh

- Chưa có màn Góc phụ huynh (`docs/feature-checklist.md:71`). Số liệu ôn đã có sẵn dạng hàm `srsSummary`
  (`packages/content/src/progress/summary.ts:21-25`, SR-Q11) nhưng chưa màn nào dùng.
- Phút chơi theo ngày được giữ 30 ngày (`MINUTES_KEEP_DAYS`, `progress/record.ts:22`).
- Giới hạn giờ là **hằng số**: `PLAY_LIMIT_MINUTES` Hạt 15 / Mầm 20 / Chồi 30 / Cây không (`apps/game/src/progress/playTime.ts:11`),
  `EXTRA_MINUTES` (`playTime.ts:14`). `Settings` không có trường giới hạn (`apps/game/src/settings.ts:5-17`). Kịch bản ghi
  Mầm "Phụ huynh đặt (mặc định 20 phút/ngày)" (`game-design.md:67`).
- Cổng phụ huynh là phép cộng / nhân (`components/ParentGate.vue:8-10`); dùng khi xoá hồ sơ, đổi nhóm tuổi
  (`SettingsView.vue:159-160`). Màn chọn hồ sơ **không có cổng** (`views/ProfilePickerView.vue`), tối đa 4 hồ sơ
  (`progress/repo.ts:53`).

### iOS và mua hàng

- Chưa có thư mục `apps/game/ios/`, chưa có gói `@capacitor/ios`. `capacitor.config.ts:6` mã app `com.trungthong.tomo`
  (CC-1 của `mvp-android`).
- Mua trong app chỉ đăng ký Google Play (`billing/playStore.ts:104, 114`). Plugin `capacitor-plugin-cdv-purchase` (đã có,
  `apps/game/package.json:29`) hỗ trợ StoreKit 2 (mvp-purchases CC-12).
- Máy chủ: `store_purchases.store` mặc định `google_play` (`apps/server/src/db/schema.ts:226`); nguồn quyền chỉ nhận
  `web_transfer`, `google_play`, `admin` (`schema.ts:266`). Cần migration để thêm App Store.
- Đăng nhập Google trên app dùng `@capgo/capacitor-social-login` (`account/googleNative.ts:1`).
- Quảng cáo trên app chưa có nhà cung cấp AdMob: app dùng `noop` (`ads/providers/index.ts:5-7`). Điều này đúng cho cả
  Android lẫn iOS.

## Quyết định đã thống nhất (áp dụng cho spec này)

### Yêu cầu của chủ sản phẩm (2026-12-10)

| Mã | Chủ đề | Nội dung |
|---|---|---|
| P2-1 | Phạm vi giai đoạn 2 | Viết kịch bản giai đoạn 2 "Mở rộng" theo `game-design.md` mục 11 trong một spec, gồm sáu nhóm P2-A…P2-F |
| P2-2 | Luyện gõ bàn phím | Trò mới dạy vị trí phím / gõ mười ngón: Tomo đọc một chữ, người chơi tìm phím trên bàn phím thật hoặc bàn phím QWERTY trên màn; đi từ chữ cái lên từ. Cho nhóm **Mầm trở lên**. Hạt không gõ (AB-2) |
| P2-3 | Đề xuất kỹ thuật ở design §12 (2026-12-11) | Chốt cả 15 điểm theo cột "Đề xuất": X-1 (coi như đồng ý thư viện iOS, vẫn hỏi lại trước khi `pnpm add`), X-2 (nâng `schema: 4` một lần), A-1…A-5, B-1…B-4, C-1, D-1 (Mầm nhận đồ thưởng luôn khi xong vùng; 45 đồ, tạm Twemoji), E-1, F-1 |
| P2-4 | Gói 4: điểm mở sau review việc 1 (2026-12-11) | (1) Gói app trước gói 4 (`schema` < 4) gửi lên thì máy chủ giữ `playLimit`, `playExtra`, `littleQwerty` theo dòng đang lưu (`keepNewSettings`), để app cũ sửa cài đặt không xoá giới hạn giờ phụ huynh. (2) `typingBest.accuracy` là phân số 0…1; `wpm` tối đa 200; ngoài khoảng thì bỏ khi đọc và khi gộp. (3) Cây chọn giới hạn giờ 45 / 60 / 90 phút; Chồi giữ 30 / 45 / 60 |

### Ràng buộc từ quyết định trước (không hỏi lại)

1. **Nguyên tắc sản phẩm** (`AGENTS.md` mục 2): chơi được khi mất mạng; nghe thay vì đọc; song ngữ (`viSegment`,
   `translationSegment`); không phạt nặng; không gửi dữ liệu trẻ em ra ngoài.
2. **Mỗi màn một trò khác** trong vùng, màn đầu vùng sau khác trò màn cuối vùng trước (12.1, CS-Q5); màn trùm không tính
   (CS-Q7). Vùng ≈ 20 từ, 6 màn (CS-Q10, CS-12).
3. **Nội dung**: AI soạn nháp, chủ sản phẩm duyệt (Q-4); vùng `draft` không hiện cho người chơi; mã màn đã phát hành không
   đổi, mã mới nối cuối `released-level-ids.json`. Câu luyện thi chứng chỉ tự soạn (`AGENTS.md` mục 3).
4. **Đèn Pin** là gợi ý dùng ở mọi màn, kho chung; màn trùm dùng chung kho này (mvp-games, mục "Chốt thêm 2026-11-18").
   Dùng gợi ý thì tối đa 2 sao.
5. **Nhóm tuổi** bốn nhóm Hạt / Mầm / Chồi / Cây (AB-2 sửa UI-11). Hạt chỉ có góc chữ cái, không bản đồ (AB-2, AB-Q1).
   Không hỏi năm sinh (CK-2); đổi nhóm tuổi qua cổng (CC-27).
6. **Giao diện**: UI-1…UI-16 áp cho mọi màn mới: hướng A, ✓ / ✗ (UI-1), hình hoạ sĩ (UI-2), Twemoji (UI-4, UI-15),
   phông (UI-5), vùng chạm Mầm 80 px / Chồi 64 px / Cây 48 px (UI-7), Cài đặt hai lớp và cổng giữ 2 giây (UI-8), chuỗi ngày
   Mầm chỉ ở khu phụ huynh (UI-9).
7. **Quảng cáo**: Hạt / Mầm không có; Chồi chỉ có thưởng; Cây thêm toàn màn hình và banner (Q-12, CC-1…CC-17, CK-1…CK-5,
   UI-12, UI-14). Không bao giờ khi đang chơi. Không cá nhân hoá cho mọi nhóm (CK-5).
8. **Mua bỏ quảng cáo**: một lần, gắn tài khoản, mua một nơi dùng mọi nơi (Q-22); app 79.000đ hoặc mức gần nhất của cửa
   hàng (Q-24); trong app không nhắc chuyển khoản (10.5, mvp-purchases CC-17); App Store làm cùng bản iOS ở giai đoạn 2
   (`game-design.md:462`, mvp-purchases dòng 22). Cổng phụ huynh trước khi mua cho Hạt / Mầm / Chồi (mvp-purchases CC-16).
9. **Giọng đọc** tạo sẵn (10.3); tiếng Anh UK `bf_emma`, đổi sang US được (Q-17, `english-accent`).
10. **Ôn tập**: đơn vị là từ (SR-Q6); số liệu cho phụ huynh là hàm `srsSummary` (SR-Q11).
11. **Không thêm thư viện khi chưa hỏi** (`AGENTS.md` mục 6). Mọi thư viện mới nêu dưới là câu hỏi.

## Đã chốt — tóm tắt (2026-12-10, theo đề xuất)

| Mã | Câu hỏi | Chốt |
|---|---|---|
| P2-Q1 | Luyện gõ đặt ở đâu | (a) góc "Luyện Gõ" riêng mở từ trang chủ |
| P2-Q2 | Nhận phím thế nào | (a) QWERTY trên màn luôn hiện + nhận phím thật theo vị trí phím |
| P2-Q3 | Bàn phím trên điện thoại dọc | (a) QWERTY cỡ bàn phím máy, ngoại lệ vùng chạm UI-7 |
| P2-Q4 | Thứ tự dạy phím | (a) hàng phím cơ sở trước, mỗi bài 2 phím mới |
| P2-Q5 | Có dạy ngón tay không | (a) có hình tay và màu ngón, không chấm ngón |
| P2-Q6 | Tomo đọc chữ bằng tiếng gì | (a) tên chữ tiếng Anh (âm thanh của spec `alphabet`) + lời Việt |
| P2-Q7 | Bài "từ" lấy từ đâu | (a) từ tiếng Anh trong `en.json` chỉ gồm phím đã học |
| P2-Q8 | Tốc độ, sao, gõ sai | (a) Mầm không đồng hồ; Cây có đo từ/phút; sai không trừ |
| P2-Q9 | Mưa Chữ của Hạt / Mầm "chọn chữ, không phải gõ" | (b) xong chặng QWERTY thì Mầm dùng QWERTY đầy đủ trong Mưa Chữ |
| P2-Q10 | Viết Lại Từ của Mầm có đổi theo không | (a) đổi cùng lúc với P2-Q9 |
| P2-Q11 | Trò nào vào giai đoạn 2 | (a) trò chủ sản phẩm nêu + G6–G8; E2, I7, I8, I9 chờ câu kịch bản |
| P2-Q12 | Thứ tự làm trò | (a) trò không cần loại nội dung mới trước |
| P2-Q13 | Nhóm chủ đề cho E1, I5 | (a) thêm trường `topic` cho từ, AI gắn, chủ sản phẩm duyệt |
| P2-Q14 | E3 Truyện Nghe Chọn Nhánh | (a) AI soạn truyện ngắn bằng từ đã học, nhánh sai quay lại |
| P2-Q15 | J2 Tiệm Bánh Ông Haru | (a) số đếm ひとつ…とお + món có emoji, mẫu "〜を 〜つ ください" |
| P2-Q16 | J3 Ghép Bộ Kanji: nguồn phân tách | (a) tự soạn bảng ghép cho kanji N5 ghép rõ |
| P2-Q17 | Trò IT theo tầng, ngôn ngữ code của Săn Bọ | (a) I2, I4, I5 ở tầng kids; I3, I6 chờ tầng IT sau; Săn Bọ dùng Python |
| P2-Q18 | Màn trùm đặt ở đâu, có bắt buộc | (a) màn thứ 7 cuối vùng, không bắt buộc |
| P2-Q19 | Màn trùm theo nhóm tuổi | (a) Mầm có bản ngắn, Hạt không có |
| P2-Q20 | Cảnh "Bóng Quên làm bạn" | (a) sau màn trùm của vùng cuối phạm vi giai đoạn 2 mỗi đảo |
| P2-Q21 | Vùng nào thêm | (a) 3 vùng draft kế tiếp mỗi đảo → 5 vùng |
| P2-Q22 | Duyệt theo lô thay vì cả tầng | (a) duyệt lô 3 vùng / đảo (sửa D-3) |
| P2-Q23 | Trò mới vào vùng thế nào | (a) chỉ vào vùng chưa duyệt; vùng đã duyệt giữ nguyên |
| P2-Q24 | Phạm vi Nhà của Tomo | (a) Nhà + đồ trang trí; huy hiệu, album để sau |
| P2-Q25 | Nhận đồ khi nào | (a) xong vùng 1 đồ, thắng màn trùm 1 đồ |
| P2-Q26 | Bày đồ thế nào | (a) phòng một màn, các ô cố định |
| P2-Q27 | Hình đồ trang trí | (a) hoạ sĩ vẽ thêm, tạm dùng Twemoji |
| P2-Q28 | Máy cũ khi gói có đồ trang trí | (a) mọi gói lên `schema` mới, máy cũ chỉ đọc |
| P2-Q29 | Lối vào Góc phụ huynh | (a) trong lớp sau cổng của Cài đặt hai lớp (UI-8) |
| P2-Q30 | Báo cáo gồm gì | (a) số liệu có sẵn trong gói, chỉ trên máy |
| P2-Q31 | Giới hạn giờ | (a) phụ huynh chọn phút mỗi hồ sơ |
| P2-Q32 | Khung giờ không cho chơi | (a) không làm ở giai đoạn 2 |
| P2-Q33 | Đổi hồ sơ có cần cổng | (a) rời hồ sơ trẻ nhỏ sang hồ sơ khác nhóm thì qua cổng |
| P2-Q34 | iOS: danh mục và quảng cáo | (a) không vào Kids Category, luật quảng cáo như Android |
| P2-Q35 | iOS: đăng nhập (guideline 4.8) | (a) thêm "Đăng nhập với Apple" |
| P2-Q36 | iOS: xác minh, hoàn tiền | (a) thư viện chính thức của Apple + thông báo máy chủ V2 |
| P2-Q37 | iOS: build và ký | (a) CI macOS xuất file ký sẵn, tải lên tay |
| P2-Q38 | iOS: âm thanh | (a) đóng gói giọng mặc định trong app |
| P2-Q39 | iOS: tài khoản nhà phát triển, mã app | (a) cùng loại tài khoản với Google Play, cùng mã `com.trungthong.tomo` |
| P2-Q40 | Thứ tự các nhóm | (a) A → C (song song) → B → E → D; F song song khi có tài khoản Apple |

## Câu còn chờ ở kịch bản §12.2 chặn giai đoạn 2

Không hỏi lại ở đây; chỉ ghi nhóm nào bị chặn.

| Câu | Nội dung (`game-design.md:610-616`) | Chặn |
|---|---|---|
| Q-5 | Dữ liệu trẻ em: phụ huynh đồng ý khi tạo tài khoản | **P2-E** (báo cáo, tài khoản trong Góc phụ huynh) và **P2-F** (khai báo quyền riêng tư của App Store). Kịch bản đã ghi "hỏi người có chuyên môn pháp lý trước khi phát hành" (`game-design.md:569`), mà giai đoạn 2 là "Phát hành chính thức" |
| Q-7 | Chấm phát âm E2 | **P2-B**: chỉ trò E2. Các trò khác không bị chặn |
| Q-13 | Nhánh IT cho kỹ sư cầu nối / dev làm với Nhật | **P2-B**: I7 Từ Điển IT Ba Thứ Tiếng. Không chặn vùng tầng kids của P2-C |
| Q-14 | Chơi cùng nhau | Không chặn nhóm nào nếu giữ ở giai đoạn 3 như mục 11. Chặn phần "thi gõ với bạn" nếu muốn đưa vào P2-A |
| Q-30 | Chứng chỉ đám mây | **P2-B**: I8 Xây Thành Phố Mây, I9 Phòng Thi Thử (và vùng 9, 10 IT, không thuộc tầng kids) |

Q-31 (duyệt báo cáo đối chiếu nội dung MVP) không chặn trực tiếp, nhưng nên xong trước khi duyệt lô vùng của P2-C.

## Nhóm việc và thứ tự làm (P2-Q40 (a))

| Nhóm | Phụ thuộc | Song song với spec `alphabet`? |
|---|---|---|
| P2-A Luyện gõ | P2-Q1…P2-Q10. Dùng âm thanh tên chữ của `alphabet` nếu P2-Q6 (a) | Làm song song được phần luật thuần (bài, chấm phím). Phần thêm trò / màn đụng cùng file với `alphabet` (`GameKind`, `registry.ts`, `gameNamesVi`, `ageConfig.ts`, `AppScreen`): nên rẽ nhánh sau khi `feat/alphabet-corner` merge |
| P2-C Vùng | P2-Q21…P2-Q23; nên xong Q-31 | **Song song hoàn toàn**: chỉ dữ liệu và duyệt, không đụng `en-r1` |
| P2-B Trò | P2-Q11…P2-Q20; Q-7, Q-13, Q-30 cho trò bị chặn | Sau `alphabet` (cùng các file danh sách trò). Màn trùm cần sửa `REGION_SHAPE`, nên làm sau P2-C để không đổi vùng đang duyệt |
| P2-E Phụ huynh | P2-Q29…P2-Q33; `ui-redesign` bước Cài đặt hai lớp (UI-8); Q-5 | Sau `alphabet` (gợi ý chuyển Hạt sang Mầm AB-Q6 hiện ở đây) |
| P2-D Nhà của Tomo | P2-Q24…P2-Q28; hình hoạ sĩ (UI-2); màn trùm (P2-Q25) | Sau `alphabet`: cùng tăng `schema` của gói, phải nối tiếp `schema: 3` của Hạt |
| P2-F iOS | P2-Q34…P2-Q39; tài khoản Apple; Q-5 | **Song song** (nền tảng). Nên sau khi bản Android lên Google Play để không chia sức thử máy thật |

## Các phương án (đã chốt theo đề xuất 2026-12-10)

### P2-A — Luyện gõ bàn phím

**P2-Q1. Luyện gõ đặt ở đâu.**

- (a) Một **góc "Luyện Gõ" riêng**, mở bằng nút trên trang chủ (ngoài ba đảo). Có chuỗi bài riêng theo thứ tự, mỗi bài là
  một màn có sao, bài sau mở khi bài trước xong.
- (b) Một trò mới (`type`) trong vùng của đảo, ví dụ đảo IT vùng "Xưởng Lắp Ráp" (chủ đề "chuột, bàn phím",
  `game-design.md:240`).
- (c) Một chế độ trong Chơi tự do của mọi đảo.
- Lý do đề xuất (a): gõ phím là kỹ năng chung, không thuộc một môn; một vùng chỉ có 6 màn, mỗi màn một trò khác (CS-Q5),
  nên không chứa được một chuỗi 15–20 bài; Chơi tự do không ghi sao màn (12.1) nên không có lộ trình.
- Code: trò theo đảo `gameAllowed` (`regions.ts:177-183`), Chơi tự do `gamesFor` (`registry.ts:118`), khuôn vùng 6 màn
  (`validate.ts:253`). Màn của `App.vue` là `AppScreen` (`native/backButton.ts:2`): (a) thêm một màn mới như góc chữ cái
  `'abc'`.

**P2-Q2. Nhận phím thế nào.**

- (a) **Bàn phím QWERTY trên màn luôn hiện**, phím cần gõ sáng lên. Máy có bàn phím thật thì nhận phím thật theo **vị trí
  phím** (`KeyboardEvent.code`, ví dụ `KeyF`), không qua ô nhập; chạm phím trên màn cũng được tính.
- (b) Chỉ bàn phím thật; máy không có bàn phím (điện thoại) không có trò này.
- (c) Chỉ bàn phím trên màn, bỏ qua bàn phím thật.
- Lý do đề xuất (a): đúng yêu cầu P2-2 ("bàn phím thật hoặc bàn phím QWERTY trên màn"); đọc vị trí phím thì bộ gõ tiếng
  Việt (Telex: gõ `aa` ra `â`) và bộ gõ tiếng Nhật không làm sai bài; bàn phím trên màn cũng là hình để trẻ nhìn và nhớ.
- Code: `VirtualKeyboard.vue:7-12` chỉ hiện chữ của đáp án, xáo thứ tự, nên cần một thành phần QWERTY mới. Mưa Chữ của
  Chồi / Cây đọc ô `<input>` (`RainView.vue:395-409`), không đọc vị trí phím.

**P2-Q3. Bàn phím trên điện thoại dọc.** Điện thoại 390 px chia 10 phím một hàng thì mỗi phím khoảng 36 px, nhỏ hơn vùng
chạm Mầm 80 px của UI-7.

- (a) QWERTY đủ 3 hàng, cỡ như bàn phím của máy (phím ≈ 36 × 48 px), ghi rõ là **ngoại lệ của UI-7** cho riêng trò này; trên
  điện thoại mục tiêu là nhớ vị trí phím, không dạy ngón.
- (b) Cho xoay ngang riêng màn Luyện gõ (app đang khoá dọc trên điện thoại, mvp-android; cần plugin xoay màn hình, thư viện
  mới).
- (c) Chỉ chơi trên máy có màn rộng ≥ 768 px (máy tính, máy tính bảng); điện thoại báo "dùng máy tính để luyện gõ".
- Lý do đề xuất (a): không thêm thư viện; trẻ đã quen bàn phím điện thoại cỡ này; (c) bỏ phần lớn người chơi trên điện
  thoại.

**P2-Q4. Thứ tự dạy phím.**

- (a) **Hàng phím cơ sở trước**: F và J (có gờ) → A S D F / J K L → G H → hàng trên → hàng dưới. Mỗi bài 2 phím mới, ôn
  phím cũ. Sau mỗi hàng có bài từ ngắn chỉ gồm phím đã học.
- (b) A → Z theo bảng chữ cái (khớp AB-Q3).
- (c) Theo tần suất chữ tiếng Anh (E, T, A, O…).
- Lý do đề xuất (a): gõ mười ngón dạy từ chỗ đặt tay cố định; có từ ngắn sớm (`sad`, `dad`, `fall`) nên trẻ gõ "ra chữ"
  ngay; (b) bắt tay nhảy khắp bàn phím.

**P2-Q5. Có dạy ngón tay không.** App không biết trẻ dùng ngón nào.

- (a) Có: hình hai bàn tay, mỗi ngón một màu, phím tô màu ngón phụ trách; lần đầu gặp phím Tomo nói "ngón trỏ trái".
  Không chấm đúng ngón.
- (b) Không: chỉ tìm phím.
- (c) Chỉ Chồi / Cây thấy tay và màu ngón; Mầm chỉ tìm phím.
- Lý do đề xuất (a): đúng ý "gõ mười ngón" của P2-2; màu ngón không thêm thao tác, không phạt; không chấm được ngón nên
  không có gì sai để trừ.

**P2-Q6. Tomo đọc chữ bằng tiếng gì.**

- (a) **Tên chữ tiếng Anh** ("F") theo giọng UK / US đang chọn, dùng lại âm thanh tên chữ của spec `alphabet` (AB-4,
  AB-Q15); lời hướng dẫn tiếng Việt (`viSegment`): "Tìm phím… F".
- (b) Tên chữ tiếng Việt ("ép", "giê").
- (c) Theo đảo người chơi chọn trước khi vào.
- Lý do đề xuất (a): chữ trên phím là chữ Latin; âm thanh đã có sẵn và đã duyệt; (b) cần tạo và duyệt bộ âm mới, và giọng
  máy dễ đọc sai một chữ đứng riêng (alphabet "Giọng đọc").

**P2-Q7. Bài "từ" lấy từ đâu.**

- (a) Từ tiếng Anh trong `data/en.json` mà **mọi chữ đều là phím đã học**, ưu tiên từ người chơi đã gặp ở đảo; không gõ tiếng
  Việt có dấu, không gõ romaji ở giai đoạn 2.
- (b) Như (a) và thêm bài cuối gõ tiếng Việt bằng Telex.
- (c) Từ cả ba đảo (romaji tiếng Nhật, từ khoá IT).
- Lý do đề xuất (a): dùng nội dung đã duyệt, có hình và âm; Telex / romaji là kiểu gõ khác (một phím không ra một chữ), nên
  để spec sau.

**P2-Q8. Tốc độ, sao, gõ sai.**

- (a) Mầm không đồng hồ; Chồi đếm giờ tuỳ chọn (lấy thêm sao); Cây thêm "Thử thách tốc độ" đo **từ / phút** và độ chính
  xác, có kỷ lục (như "Kỷ lục Mưa Chữ" §9). Sao theo số phím sai lần đầu (`starsByMistakes`, `games/result.ts:22`). Gõ sai:
  phím đúng nhấp nháy, Tomo đọc lại chữ, không trừ gì. Đèn Pin: tô sáng phím và ngón.
- (b) Mọi nhóm đo tốc độ.
- (c) Không sao, chỉ luyện.
- Lý do đề xuất (a): khớp cột "Thời gian" của bốn nhóm (`game-design.md:65`) và "không phạt nặng".

**P2-Q9. Mưa Chữ của Hạt / Mầm đang "chọn chữ, không phải gõ".** Hiện trẻ nhỏ (`isLittle`) trong Mưa Chữ chỉ thấy các chữ
khác nhau của từ đang rơi, xáo thứ tự (`VirtualKeyboard.vue:7-12`, `RainView.vue:52`), như kịch bản ghi
(`game-design.md:64`). Chồi / Cây gõ thật.

- (a) Giữ như hiện nay.
- (b) Khi trẻ **xong chặng QWERTY** của Luyện gõ (ví dụ đã học đủ ba hàng chữ, P2-Q4), Mưa Chữ của Mầm đổi sang **QWERTY đầy
  đủ trên màn**, dùng lại thành phần bàn phím của Luyện gõ (phím cần gõ không sáng, đó là phần phải nhớ). Chưa xong thì giữ
  bàn phím chữ của từ. Phụ huynh đổi lại được.
- (c) Mầm dùng QWERTY đầy đủ ngay từ đầu.
- Hạt: theo AB-2 Hạt không gõ; khi góc chữ cái xong, Hạt không vào Mưa Chữ nên câu này không áp cho Hạt.
- Lý do đề xuất (b): đúng điều chủ sản phẩm thấy (Mầm cần gõ thật), nhưng chỉ khi trẻ đã biết vị trí phím; (c) làm Mầm 5 tuổi
  chưa biết bàn phím bị kẹt trong trò có hạt mưa rơi. Bàn phím QWERTY trên điện thoại cỡ theo P2-Q3.
- Code: `RAIN_CONFIG` Mầm 1 hạt, rơi chậm (`ageConfig.ts:23-28`) giữ nguyên; chỉ đổi bàn phím.

**P2-Q10. Viết Lại Từ (W1) của Mầm có đổi theo P2-Q9 không.** W1 của Hạt / Mầm cũng dùng bàn phím chữ của từ
(`ageConfig.ts:122-123`).

- (a) Đổi cùng lúc và cùng điều kiện với Mưa Chữ (P2-Q9).
- (b) Giữ bàn phím chữ của từ cho W1 (W1 là bước bắt buộc của mỗi bài, nên giữ dễ).
- (c) Đổi chỉ khi phụ huynh bật.
- Lý do đề xuất (a): một luật cho cả hai trò gõ, trẻ không phải nhớ hai kiểu bàn phím.

### P2-B — Các khuôn trò còn lại

**P2-Q11. Trò nào vào giai đoạn 2.**

- (a) Các trò chủ sản phẩm nêu: E1, E3, J2, J3, I2–I6, màn trùm, **và G6–G8** (mục 11 ghi "Đủ khuôn game"). E2 chờ Q-7, I7
  chờ Q-13, I8 / I9 chờ Q-30.
- (b) Chỉ các trò chủ sản phẩm nêu, G6–G8 để sau.
- (c) Chỉ trò không cần loại nội dung mới (I2, G7, G8, E1) và màn trùm.
- Lý do đề xuất (a): G6 Ai Nói Gì, G7 Đúng / Sai, G8 Điền Chỗ Trống dùng cho cả ba đảo nên giúp mỗi vùng có nhiều trò để xoay
  (CS-Q5); G8 dùng được câu Xếp Câu đã có.
- Code: `docs/feature-checklist.md:16-28`.

**P2-Q12. Thứ tự làm trò.**

- (a) Trò dùng nội dung có sẵn trước: I2 Đèn Nhị Phân (sinh số, không cần nội dung), G7, G8 (câu có sẵn), E1 (sau P2-Q13),
  I5, J2, I4, G6, I6, I3, E3, J3, cuối cùng màn trùm (cần đủ trò để trộn).
- (b) Xoay vòng mỗi đảo một trò cho cân.
- (c) Màn trùm trước, dùng các trò đang có.
- Lý do đề xuất (a): ra trò sớm mà không chờ soạn và duyệt nội dung; trò cần loại nội dung mới (truyện, đơn bánh, bộ thủ,
  đoạn code) để sau khi có mẫu dữ liệu.

**P2-Q13. Nhóm chủ đề cho E1 Thư Viện Bay và I5 Dọn Kho.** `LearnItem` không có trường nhóm (`types.ts:52-79`).

- (a) Thêm trường `topic` (mã nhóm cố định: `animal`, `food`, `hardware`, `software`…) cho từ; AI gắn, chủ sản phẩm duyệt
  qua bảng `review-sheet`; `content-check` kiểm mã hợp lệ.
- (b) Suy ra từ vùng (mỗi vùng là một chủ đề).
- (c) Suy từ nhóm emoji của Unicode.
- Lý do đề xuất (a): một vùng có nhiều nhóm từ (vùng ≈ 20 từ), nên (b) sai; (c) không có nhóm cho từ IT. CS đã cho AI gắn nhóm
  chủ đề CEFR-J (12.1, `content-sources` đợt 2), nên có sẵn đầu vào.

**P2-Q14. E3 Truyện Nghe Chọn Nhánh.**

- (a) AI soạn truyện 4–6 đoạn, mỗi chỗ rẽ 2 lựa chọn, **chỉ dùng từ đã học của tầng**, câu đơn, có dòng dịch; chọn sai thì
  nhân vật hỏi lại và quay về chỗ rẽ (không thua). Một truyện mỗi vùng từ vùng 3. Mầm: lựa chọn bằng hình; Chồi / Cây:
  bằng câu.
- (b) Truyện một mạch, hỏi câu hiểu ở cuối.
- (c) Lấy truyện nguồn mở cho trẻ em (ví dụ thư viện truyện CC BY); phải kiểm giấy phép và độ khó từng truyện.
- Lý do đề xuất (a): khớp "muốn chọn đúng phải hiểu câu" (`game-design.md:140`); kiểm được từ theo cấp như vùng; không phạt
  nặng.

**P2-Q15. J2 Tiệm Bánh Ông Haru.**

- (a) Số đếm ひとつ…とお và 5–8 món có emoji (🍡 🍙 🍘 🍰 🍩…); khách nói mẫu "〜を 〜つ ください"; Mầm 1 món, số 1–3; Chồi 1 món, số
  1–5; Cây 2 món, số 1–10. Phụ đề tiếng Việt ở 2 khách đầu, sau đó ẩn (chạm giữ để xem) như §8. Chỉ đặt ở vùng có số đếm.
- (b) Số đếm いち…じゅう (không dùng số đếm đồ vật).
- (c) Chỉ chọn món, không có số lượng.
- Lý do đề xuất (a): đúng màn mẫu §8; "〜つ" là cách đếm đồ vật hằng ngày ở N5.

**P2-Q16. J3 Ghép Bộ Kanji: lấy phân tách bộ thủ từ đâu.**

- (a) **Tự soạn** bảng ghép cho các kanji N5 ghép rõ (木 + 木 = 林, 日 + 月 = 明, 人 + 木 = 休…), kèm âm Hán Việt; chữ không ghép
  rõ (一, 二) thì không đưa vào trò.
- (b) Lấy phân tách từ KanjiVG (CC BY-SA 3.0, đã dùng cho nét kana, ghi công như CC-8).
- (c) Lấy từ KRADFILE / RADKFILE của EDRDG (giấy phép CC BY-SA, phải kiểm lại bản hiện hành).
- Lý do đề xuất (a): số chữ nhỏ (kanji chỉ khi thuộc 79 kanji N5, 12.1); trò cần cách ghép dễ nhớ, không cần phân tách đầy đủ;
  đợt 2 của `content-sources` đã chọn không thêm file BY-SA mới.

**P2-Q17. Trò IT theo tầng, và ngôn ngữ code của I3 Săn Bọ.** Hiện IT chỉ có tầng `kids` (`regions.ts:30-34`), theo GDPT lớp
3–5 (12.1).

- (a) I2 Đèn Nhị Phân, I4 Phòng Lắp Máy, I5 Dọn Kho có nội dung ở tầng `kids`; I3 Săn Bọ, I6 Gửi Thư Qua Mạng làm khuôn trò
  nhưng nội dung chờ tầng IT sau (`content-sources` CS-12). Săn Bọ dùng **Python** cho Cây.
- (b) Như (a) nhưng Săn Bọ dùng JavaScript (khớp vùng "Phố Web" §7.3).
- (c) Làm cả năm trò với nội dung đơn giản ở tầng `kids` (Săn Bọ bằng khối lệnh như I1).
- Lý do đề xuất (a): không ép nội dung khó vào tầng trẻ em; Python thường dùng trong chương trình Tin học phổ thông (cần kiểm
  lại sách giáo khoa khi soạn).

**P2-Q18. Màn trùm đặt ở đâu, có bắt buộc không.**

- (a) **Màn thứ 7** `kind: 'boss'` cuối mỗi vùng đã duyệt; **không bắt buộc** để mở vùng sau (mã mới nối cuối nên không thành
  màn cổng, như phân tích của `alphabet` về `gatePassed`); vùng vẫn "xong" khi xong 6 màn thường. Một trận 3–5 phút: 3 đợt
  trò của vùng + 1 đợt Mưa Chữ với từ của vùng; Bóng Quên che bớt gợi ý; Đèn Pin tối đa 3 lần từ kho chung (§5.6, ràng buộc 4).
- (b) Như (a) nhưng bắt buộc với vùng mới phát hành.
- (c) Một màn trùm cuối tầng thay vì cuối vùng.
- Lý do đề xuất (a): không khoá lại màn đã mở, không làm vùng đã "xong" thành "mở"; đúng §5.6 "cuối mỗi vùng".
- Code: `validate.ts:253, 278` đòi đúng 6 màn, phải cho phép 7 khi màn cuối là trùm; `validate.ts:225-226` đã kiểm trùm là màn
  cuối.

**P2-Q19. Màn trùm theo nhóm tuổi.**

- (a) Mầm có bản ngắn (khoảng 3 phút, 2 đợt trò + Mưa Chữ 1 hạt); Chồi / Cây như §5.6; Hạt không có (không có bản đồ, AB-2).
- (b) Mầm không có màn trùm.
- (c) Mọi nhóm như nhau.
- Lý do đề xuất (a): Mầm có giới hạn 20 phút / ngày (`playTime.ts:11`), trận 5 phút là một phần tư thời gian.

**P2-Q20. Cảnh kết đảo "Bóng Quên làm bạn" (§3).** Tầng đầu có 52 / 34 / 6 vùng, nên "cuối đảo" còn rất xa.

- (a) Phát sau màn trùm của vùng cuối trong phạm vi giai đoạn 2 của mỗi đảo (theo P2-Q21); từ đó Bóng Quên là "người nhắc ôn
  bài" ở lượt ôn.
- (b) Phát ở cuối tầng đầu.
- (c) Không làm ở giai đoạn 2.
- Lý do đề xuất (a): bản phát hành chính thức có một kết thúc nhỏ cho mỗi đảo; cảnh ngắn, có nút Bỏ qua như cảnh mở đầu.

### P2-C — Mỗi đảo 4–5 vùng

**P2-Q21. Vùng nào thêm.**

- (a) Duyệt **3 vùng draft kế tiếp** mỗi đảo (`en-r3…r5`, `ja-r3…r5`, `it-r3…r5`) → 5 vùng mỗi đảo.
- (b) 2 vùng (→ 4 vùng mỗi đảo).
- (c) Chọn vùng theo chủ đề bảng §7 (Phố Chào Hỏi, Chợ Phiên…), sắp lại thứ tự vùng draft.
- Lý do đề xuất (a): mức trên của "4–5 vùng"; giữ thứ tự `build-tiers` đã chia theo cấp; (c) phải chạy lại phần chia vùng.

**P2-Q22. Duyệt theo lô thay vì cả tầng.** D-3: "Chủ sản phẩm duyệt cả tầng một lần" (`docs/content-authoring.md:316`).

- (a) **Sửa D-3**: duyệt theo lô (lô này 3 vùng mỗi đảo); bảng `review-sheet` lọc theo vùng; các vùng sau vẫn `draft`. IT
  `kids` chỉ có 6 vùng thì có thể duyệt cả tầng.
- (b) Giữ D-3: duyệt hết 52 / 34 / 6 vùng trước khi phát hành.
- (c) Duyệt cả tầng nhưng chỉ bật 5 vùng đầu cho người chơi.
- Lý do đề xuất (a): khối lượng duyệt vừa sức; phát hành sớm; mã màn chỉ nối khi vùng được duyệt nên không vỡ
  `released.test.ts`.

**P2-Q23. Trò mới (P2-B) vào vùng thế nào.**

- (a) Vùng đã duyệt giữ nguyên trò và mã màn. `build-tiers` được dạy xoay thêm trò mới cho **vùng chưa duyệt**; mỗi vùng tối đa
  1 trò mới.
- (b) Trò mới chỉ có ở Chơi tự do và màn trùm.
- (c) Đổi trò ở cả vùng đã duyệt, giữ mã màn và sao (như CS-Q8).
- Lý do đề xuất (a): không đổi bài người chơi đã quen; trò mới gặp tự nhiên ở vùng mới.
- Code: `build-tiers` chỉ xoay 5 trò từ vựng (`content-authoring.md:301-304`).

### P2-D — Nhà của Tomo

**P2-Q24. Phạm vi.** §9 có Nhà của Tomo, Bộ sưu tập (album sticker, sổ tay), Huy hiệu.

- (a) Nhà + đồ trang trí ở giai đoạn 2; huy hiệu và album sticker để spec sau. Hạt không có Nhà (theo AB-2: chỉ góc chữ cái).
- (b) Nhà + huy hiệu.
- (c) Cả ba.
- Lý do đề xuất (a): mục 11 chỉ nêu Nhà của Tomo; huy hiệu cần bộ luật và hình riêng.

**P2-Q25. Nhận đồ khi nào.**

- (a) Xong một vùng: 1 đồ (§3 "Hết vùng… nhận vật trang trí"); thắng màn trùm lần đầu: thêm 1 đồ. Quảng cáo có thưởng "nhân
  đôi" ở màn nhận đồ cuối vùng (chỗ `region-reward`, `ads/rules.ts:28`), người đã mua nhận ngay (CC-15).
- (b) Mỗi màn 1 đồ (màn mẫu §8 tặng "Đèn lồng đỏ").
- (c) Đổi đồ bằng sao.
- Lý do đề xuất (a): chỗ quảng cáo đã có sẵn và chờ đúng mốc này (`ads/rewards.ts:19`); mỗi màn một đồ thì cần rất nhiều hình.

**P2-Q26. Bày đồ thế nào.**

- (a) Phòng là một màn, có các ô cố định (tường, sàn, bàn, cửa sổ… khoảng 6–9 ô); chạm ô để chọn đồ cho ô đó.
- (b) Kéo thả tự do.
- (c) Chỉ xem bộ sưu tập, không bày.
- Lý do đề xuất (a): dễ cho Mầm (chạm, vùng chạm 80 px), không lo đồ chồng nhau, dễ đồng bộ giữa máy.

**P2-Q27. Hình đồ trang trí.**

- (a) Thuê hoạ sĩ vẽ thêm theo phong cách UI-1 / UI-2 (khoảng 15 đồ: 5 mỗi đảo cho 5 vùng); trong lúc chờ dùng Twemoji.
- (b) Chỉ Twemoji.
- (c) Chờ có hình rồi mới làm.
- Lý do đề xuất (a): không chặn code; phòng đẹp mới tạo động lực; Twemoji đã đóng gói (UI-15).

**P2-Q28. Máy cũ khi gói có đồ trang trí.** Đồ trang trí cần trường mới trong gói tiến độ.

- (a) Mọi gói lên `schema` mới (sau `schema: 3` của Hạt); máy cũ thấy hồ sơ chỉ đọc và báo "Cập nhật game để đồng bộ" (như
  `review-srs`).
- (b) Chỉ gói đã có đồ mới lên `schema` mới.
- (c) Đồ trang trí lưu ngoài gói, không đồng bộ.
- Lý do đề xuất (a): một luật đơn giản; giai đoạn 2 là bản phát hành chính thức nên người dùng sẽ cập nhật; (c) mất đồ khi đổi
  máy.

### P2-E — Góc phụ huynh

**P2-Q29. Lối vào và bố cục.**

- (a) Nút "Góc phụ huynh" trong **lớp sau cổng** của Cài đặt hai lớp (UI-8). Một màn có 4 thẻ: Báo cáo, Thời gian chơi, Hồ
  sơ, Bỏ quảng cáo (nút mua đã ở sau cổng theo mvp-purchases CC-16). Không quảng cáo (10.5).
- (b) Nút riêng trên trang chủ, qua cổng.
- (c) Các mục rải trong Cài đặt hiện có.
- Lý do đề xuất (a): UI-8 đã chốt lớp người lớn sau cổng; một chỗ cho mọi việc của phụ huynh.
- Code: `SettingsView.vue:159-160` đang gọi `ParentGate` riêng cho từng việc.

**P2-Q30. Báo cáo gồm gì.**

- (a) Theo từng hồ sơ, chỉ dùng số liệu có trong gói: phút chơi 7 / 30 ngày (`record.ts:22`), ngày học và chuỗi ngày (UI-9),
  số từ đang học / đã thuộc / đến hạn và 10 từ hay sai (`srsSummary`, `summary.ts:21-25`), sao mỗi đảo, bài Luyện gõ đã xong;
  Hạt: chữ đã học và gợi ý chuyển sang Mầm (AB-Q6). Chỉ hiện trên máy, không gửi đi.
- (b) Như (a) và thêm báo cáo tuần qua email (cần tài khoản, dính Q-5).
- (c) Chỉ phút chơi.
- Lý do đề xuất (a): khớp §9 "thời gian học, từ đã thuộc, chỗ con hay sai"; không gửi dữ liệu trẻ em ra ngoài.

**P2-Q31. Giới hạn giờ.**

- (a) Phụ huynh chọn cho từng hồ sơ: Hạt / Mầm 10, 15, 20, 30, 45, 60 phút hoặc không giới hạn (mặc định như hiện nay); Chồi
  nhắc nghỉ 30, 45, 60 phút hoặc tắt; Cây mặc định không, bật được. Số phút mở thêm qua cổng chọn 10 / 15 / 20. Lưu trong cài
  đặt của gói (đồng bộ giữa máy).
- (b) Chỉ chọn phút mỗi ngày; phút mở thêm giữ cố định.
- (c) Giữ cố định như hiện nay.
- Lý do đề xuất (a): kịch bản ghi "Phụ huynh đặt" (`game-design.md:67`); mặc định không đổi nên không ai bị ảnh hưởng.
- Code: hằng `PLAY_LIMIT_MINUTES`, `EXTRA_MINUTES` (`playTime.ts:11, 14`), `Settings` chưa có trường (`settings.ts:5-17`).

**P2-Q32. Khung giờ không cho chơi (ví dụ sau 21 giờ).**

- (a) Không làm ở giai đoạn 2.
- (b) Có: một khung giờ mỗi hồ sơ, ngoài khung thì cổng phụ huynh.
- Lý do đề xuất (a): kịch bản không nêu; giờ trên máy trẻ đổi được nên dễ vượt; giới hạn phút mỗi ngày (P2-Q31) đã đủ cho giai
  đoạn này.

**P2-Q33. Đổi hồ sơ có cần cổng không.** Màn chọn hồ sơ không có cổng (`ProfilePickerView.vue`), nên bé Mầm hết giờ có thể
chuyển sang hồ sơ Cây để chơi tiếp.

- (a) Rời hồ sơ trẻ nhỏ (Hạt / Mầm) sang hồ sơ **nhóm khác** thì qua cổng; giữa các hồ sơ trẻ nhỏ thì không. Tạo / xoá / đổi
  nhóm tuổi qua cổng như nay (CC-27).
- (b) Như hiện nay, không cổng.
- (c) Mọi lần đổi hồ sơ đều qua cổng.
- Lý do đề xuất (a): chặn đúng lỗ hổng giới hạn giờ mà anh chị em nhỏ vẫn đổi qua lại được.

### P2-F — Bản iOS

**P2-Q34. Danh mục App Store và quảng cáo trên iOS.** Apple có luật riêng cho app trẻ em (guideline 1.3 Kids Category và
5.1.4): hạn chế quảng cáo và phân tích của bên thứ ba. Phải đọc lại bản hiện hành trước khi nộp.

- (a) **Không vào Kids Category**; khai báo tuổi theo bảng câu hỏi của Apple; quảng cáo theo luật đã chốt (Hạt / Mầm không,
  Chồi có thưởng cờ trẻ em, Cây đầy đủ); không cá nhân hoá cho mọi nhóm (CK-5) nên không cần hỏi quyền theo dõi (ATT). Nếu
  Apple từ chối thì build iOS với `ADS_ENABLED=false` (không sửa code).
- (b) Vào Kids Category, bản iOS không quảng cáo; mua "bỏ quảng cáo" trên iOS chỉ còn ý nghĩa cho tài khoản dùng ở máy khác.
- (c) Vào Kids Category, dùng mạng quảng cáo Apple cho phép trong Kids Category.
- Lý do đề xuất (a): cùng luật với Google Play (12.1 "khai báo mọi nhóm"); công tắc tầng 1 cho đường lùi rẻ. Lưu ý: AdMob chưa
  có trên app nào (`ads/providers/index.ts:5-7`).

**P2-Q35. Đăng nhập trên iOS.** Guideline 4.8: app có đăng nhập bằng dịch vụ bên ngoài (Google) phải có thêm một cách đăng
nhập bảo vệ quyền riêng tư tương đương.

- (a) Thêm **"Đăng nhập với Apple"** trên iOS; plugin `@capgo/capacitor-social-login` đang dùng cho Google có hỗ trợ Apple
  (kiểm lại README); máy chủ kiểm mã của Apple bằng khoá công khai của Apple (`node:crypto`, không thêm thư viện nếu được).
- (b) Trên iOS ẩn Google, chỉ email + mã.
- (c) Giữ Google + email, nộp thử.
- Lý do đề xuất (a): ít rủi ro bị từ chối; người dùng iPhone quen một chạm; (b) bất tiện cho người đã đăng nhập Google ở máy
  khác.
- Code: `account/googleNative.ts:1`.

**P2-Q36. Xác minh giao dịch App Store và biết hoàn tiền.**

- (a) `capacitor-plugin-cdv-purchase` (StoreKit 2) → `POST /billing/apple/verify`; máy chủ kiểm giao dịch ký bằng
  `@apple/app-store-server-library` (thư viện chính thức của Apple, **thư viện mới, cần đồng ý**) rồi mới `finish`; nhận App
  Store Server Notifications V2 để thu hồi khi hoàn tiền.
- (b) Tự kiểm chữ ký bằng `node:crypto`, hỏi lịch sử hoàn tiền mỗi ngày (như Voided Purchases của Google, mvp-purchases
  CC-14).
- (c) Không xác minh ở máy chủ.
- Lý do đề xuất (a): đúng luồng "máy chủ xác minh rồi mới xác nhận" đã chọn cho Google (CC-12); mvp-purchases CC-14 đã hẹn làm
  thông báo thời gian thực khi có iOS.
- Code: thêm `app_store` vào `store_purchases.store` và `entitlement_grants.source` (`schema.ts:226, 266`); thêm nền tảng
  App Store ở `playStore.ts:104, 114`.

**P2-Q37. Build và ký bản iOS.** Build iOS cần macOS + Xcode. Thêm `@capacitor/ios` là **thư viện mới, cần đồng ý**.

- (a) CI GitHub Actions trên máy macOS build và ký, xuất file `.ipa`; người tải lên TestFlight / App Store bằng tay (như
  Android: CI build AAB, tải lên tay, mvp-android).
- (b) Build trên máy Mac của chủ sản phẩm.
- (c) Dịch vụ build đám mây trả phí.
- Lý do đề xuất (a): giống quy trình Android; không phụ thuộc một máy. Lưu ý: phút chạy macOS trên GitHub tính đắt hơn Linux
  với repo riêng tư, kiểm giá lúc làm.

**P2-Q38. Âm thanh trên iOS.** Android dùng asset pack `install-time` (PAD-Q1).

- (a) Đóng gói toàn bộ âm thanh giọng mặc định trong app iOS; đo dung lượng như Android.
- (b) Tải âm thanh ở lần mở đầu.
- Lý do đề xuất (a): chơi được ngay khi không có mạng (nguyên tắc 1); iOS không có asset pack như Google Play.

**P2-Q39. Tài khoản nhà phát triển Apple và mã app.**

- (a) Cùng loại tài khoản với Google Play (cá nhân hay tổ chức; tổ chức cần số D-U-N-S); mã app `com.trungthong.tomo` như
  Android (CC-1). Đăng ký chương trình phí 15% (Small Business Program) như Q-24 đã tính.
- (b) Tài khoản tổ chức mới, mã app khác.
- Lý do đề xuất (a): tên người bán giống nhau trên hai cửa hàng; một mã app dễ quản lý. Chủ sản phẩm cho biết loại tài khoản
  Google Play đang dùng.

### Chung

**P2-Q40. Thứ tự các nhóm.**

- (a) P2-A trước; P2-C chạy song song ngay (chỉ nội dung); rồi P2-B → P2-E → P2-D; P2-F song song khi có tài khoản Apple và
  bản Android đã lên Google Play (bảng "Nhóm việc" ở trên).
- (b) P2-C và P2-B trước (nội dung, trò), P2-A sau.
- (c) P2-F trước để kịp phát hành cùng lúc hai cửa hàng.
- Lý do đề xuất (a): chủ sản phẩm yêu cầu Luyện gõ; vùng mới không đụng code; Nhà của Tomo chờ hình và màn trùm.

## Thuật ngữ

- **Luyện gõ**: trò dạy vị trí phím (P2-2). **Bài**: một màn của Luyện gõ.
- **Hàng phím cơ sở**: hàng A S D F G H J K L, chỗ đặt tay khi gõ mười ngón.
- **Vị trí phím**: phím vật lý (`KeyboardEvent.code`), không phụ thuộc bộ gõ.
- **Chặng QWERTY**: phần bài của Luyện gõ dạy đủ ba hàng chữ (P2-Q9).
- **Màn trùm**: màn `kind: 'boss'` cuối vùng (§5.6).
- **Lô duyệt**: nhóm vùng draft chủ sản phẩm duyệt cùng lúc (P2-Q22).
- **Đồ trang trí**: vật nhận được để bày ở Nhà của Tomo.
- **Góc phụ huynh**: màn của người lớn sau cổng (P2-Q29).

## Yêu cầu

### Yêu cầu 1 — Luyện gõ: lộ trình bài

**User story:** Là trẻ Mầm trở lên, tôi muốn học từng phím một, để gõ được từ mà không phải nhìn tìm lâu.

1. Có trò Luyện gõ ở chỗ theo P2-Q1, cho Mầm, Chồi, Cây. Hồ sơ Hạt không thấy (AB-2).
2. Bài theo thứ tự P2-Q4; bài đầu mở sẵn, bài sau mở khi bài trước xong; xong bài thì có sao như mọi màn.
3. Mỗi bài 1–3 phút (nguyên tắc "một màn không quá 3 phút").
4. Bài từ dùng nội dung theo P2-Q7; mọi từ có âm thanh tạo sẵn.
5. Kết quả bài ghi vào gói tiến độ như một màn (sao, ngày học, phút chơi); không tạo thẻ ôn (SR-Q6 đơn vị là từ của đảo).

### Yêu cầu 2 — Luyện gõ: nhận phím và phản hồi

**User story:** Là trẻ, tôi muốn nghe Tomo đọc chữ rồi bấm đúng phím, trên máy tính hay trên điện thoại đều được.

1. Tomo đọc chữ theo P2-Q6, phím cần gõ sáng trên bàn phím QWERTY trên màn; nhận phím theo P2-Q2; cỡ bàn phím trên điện
   thoại theo P2-Q3.
2. Tay và màu ngón theo P2-Q5.
3. Đúng: ✓, phím nảy, sang chữ tiếp. Sai: theo P2-Q8, không trừ gì, không khoá bài.
4. Bộ gõ tiếng Việt hoặc tiếng Nhật đang bật không làm bài chấm sai.
5. Nút "Nghe lại" luôn có; mọi lời hướng dẫn được đọc.

### Yêu cầu 3 — Luyện gõ: tốc độ và kỷ lục

1. Đồng hồ, đo từ / phút, kỷ lục theo P2-Q8 và cột "Thời gian" của bốn nhóm.
2. Đèn Pin dùng kho chung (ràng buộc 4); dùng thì tối đa 2 sao.

### Yêu cầu 4 — Bàn phím của Mầm trong Mưa Chữ và Viết Lại Từ

1. Bàn phím Mầm trong Mưa Chữ theo P2-Q9; trong Viết Lại Từ theo P2-Q10.
2. Nếu đổi sang QWERTY: dùng chung thành phần bàn phím của Luyện gõ; khu vực chơi không bị bàn phím che (10.6); chữ của từ
   tiếng Nhật vẫn theo luật hiện có (romaji tự đổi sang かな).
3. Chồi / Cây không đổi.

### Yêu cầu 5 — Khuôn trò mới

**User story:** Là người chơi, tôi muốn mỗi vùng có trò khác nhau, để không chán.

1. Các trò theo P2-Q11, thứ tự P2-Q12. Mỗi trò: luật ở class TS thuần có unit test, phần vẽ tách riêng (`AGENTS.md` mục 6);
   có cấu hình theo bốn nhóm tuổi (hoặc ghi rõ nhóm không có trò); có gợi ý Đèn Pin riêng của trò.
2. Mỗi trò mới có tên đọc trong `gameNamesVi`, có trong `registry.ts`, có luật đảo trong `gameAllowed`.
3. Nội dung mới (nhóm chủ đề, truyện, đơn bánh, bảng ghép kanji, đoạn code) theo P2-Q13…P2-Q17, có kiểm tự động trong
   `validate.ts` và có cột trong bảng duyệt.
4. Mọi đề bài và giải thích được đọc; song ngữ theo `viSegment` / `translationSegment`.
5. Trò bị chặn bởi Q-7, Q-13, Q-30 không làm cho tới khi câu đó chốt.

### Yêu cầu 6 — Màn trùm

**User story:** Là người chơi, tôi muốn một trận cuối vùng ôn lại mọi thứ, thua thì chơi lại ngay.

1. Chỗ đặt và luật mở theo P2-Q18; theo nhóm tuổi theo P2-Q19.
2. Thêm màn trùm **không** đổi sao, trạng thái mở / xong của màn và vùng đã có, không đổi cổng mở vùng sau.
3. Trận gồm các đợt trò của vùng và một đợt Mưa Chữ với từ của vùng; thua thì chơi lại ngay, không mất gì (§5.6).
4. Cảnh kết đảo theo P2-Q20.

### Yêu cầu 7 — Vùng mới

**User story:** Là người chơi, tôi muốn mỗi đảo có thêm vùng để học tiếp.

1. Vùng thêm theo P2-Q21, duyệt theo P2-Q22, trò theo P2-Q23.
2. Vùng được duyệt đổi `status: 'reviewed'`; mã màn nối cuối `released-level-ids.json`; `pnpm content-check` sạch.
3. Âm thanh của vùng mới được tạo và nghe duyệt; đo lại dung lượng app Android (base ≤ 150 MB, PAD) và iOS.
4. Vùng đã duyệt trước đó không đổi mã màn, sao, trạng thái.

### Yêu cầu 8 — Nhà của Tomo

**User story:** Là trẻ, tôi muốn trang trí phòng của Tomo bằng đồ mình nhận được, để thấy mình tiến bộ.

1. Phạm vi theo P2-Q24; nhận đồ theo P2-Q25; bày đồ theo P2-Q26; hình theo P2-Q27.
2. Quảng cáo "nhân đôi đồ" chỉ ở mốc nhận đồ, theo luật quảng cáo của nhóm tuổi; người đã mua nhận ngay.
3. Đồ đã nhận và cách bày đồng bộ giữa máy; máy cũ theo P2-Q28; không mất đồ khi gộp gói.
4. Chơi được khi mất mạng; hình nằm trong precache.

### Yêu cầu 9 — Góc phụ huynh

**User story:** Là phụ huynh, tôi muốn xem con học gì và đặt giờ chơi, mà con không tự vào được.

1. Lối vào theo P2-Q29, sau cổng theo UI-8. Không quảng cáo.
2. Báo cáo theo P2-Q30, từng hồ sơ, chỉ trên máy.
3. Giới hạn giờ theo P2-Q31; khung giờ theo P2-Q32; mặc định giữ như hiện nay.
4. Đổi hồ sơ theo P2-Q33.
5. Chuỗi ngày của Mầm hiện ở đây (UI-9); gợi ý chuyển Hạt sang Mầm (AB-Q6).
6. Không gửi số liệu ra ngoài; phần liên quan tài khoản chờ Q-5.

### Yêu cầu 10 — Bản iOS

**User story:** Là phụ huynh dùng iPhone / iPad, tôi muốn tải app từ App Store và mua bỏ quảng cáo một lần.

1. App iOS chơi được hoàn toàn khi mất mạng, có âm thanh giọng mặc định ngay (P2-Q38).
2. Danh mục và quảng cáo theo P2-Q34; đăng nhập theo P2-Q35.
3. Mua bỏ quảng cáo qua App Store, có "Khôi phục giao dịch", máy chủ xác minh theo P2-Q36; quyền gắn tài khoản (Q-22); cổng
   phụ huynh trước khi mua (CC-16); trong app không nhắc chuyển khoản (`pnpm store:check` chạy cả bản iOS).
4. Bàn phím, vùng an toàn, nút quay lại, khoá dọc trên điện thoại hoạt động như Android.
5. Build và ký theo P2-Q37; tài khoản và mã app theo P2-Q39; bước làm ghi vào `docs/mobile-app.md`.

### Yêu cầu phi chức năng

1. Luật mới (bài Luyện gõ, chấm phím, luật các trò, màn trùm, đồ trang trí, giới hạn giờ, cổng đổi hồ sơ) là hàm / class TS
   thuần có unit test; file code bị đổi đạt 100% dòng (`pnpm coverage:changed`).
2. E2E Playwright khổ điện thoại và máy tính cho mỗi nhóm; mất mạng vẫn chơi; hồ sơ có sẵn tiến độ không mất sao, không bị
   khoá.
3. Test API máy chủ cho đồng bộ gói mới và xác minh App Store.
4. Không thêm thư viện khi chưa được đồng ý (các thư viện nêu ở P2-Q3, P2-Q36, P2-Q37).
5. Mỗi nhóm có báo cáo DoD (`docs/dod/`) và cập nhật `docs/feature-checklist.md`, kịch bản mục 12.
