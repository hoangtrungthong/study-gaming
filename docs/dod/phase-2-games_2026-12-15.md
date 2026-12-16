# Khuôn trò mới và màn trùm (phase-2 nhóm P2-B)

Ngày 2026-12-15. Báo cáo cả nhóm P2-B, việc 11–15 của `.kiro/specs/phase-2/tasks.md` (requirements Yêu cầu 5, 6, P2-Q11…P2-Q20,
P2-Q23; design §4, §5). Đây là việc 17, chỉ sửa tài liệu. Nhánh `docs/phase2-games-dod`, rẽ từ `origin/main` `6bebc7f`.
Mỗi dòng checklist dưới đây lấy bằng chứng từ báo cáo của từng việc, từ CI của PR và từ code trên `main`. Việc 17 không chạy lại
test.

## Đã làm

| Việc | Nội dung | PR | Báo cáo |
|---|---|---|---|
| 11 | Khung: `freePlayHasContent` (B-4), `LEVEL_CONTENT`, bảng duyệt theo loại nội dung | #59 | [game-framework_2026-12-12.md](game-framework_2026-12-12.md) |
| 12.1 | I2 Đèn Nhị Phân `binary`: Chơi tự do đảo IT | #65 | [game-binary_2026-12-12.md](game-binary_2026-12-12.md) |
| 12.2 | G7 Đúng / Sai Siêu Tốc `truefalse`: Chơi tự do cả ba đảo, đợt của màn trùm | #62 | [game-truefalse_2026-12-12.md](game-truefalse_2026-12-12.md) |
| 12.3 | G8 Điền Chỗ Trống `blank`: chưa có lối vào (không có màn), đợt của màn trùm | #63 | [game-blank_2026-12-12.md](game-blank_2026-12-12.md) |
| 13 | Nhóm chủ đề `topic`: 23 mã, 278 từ vùng 1–5 (AI nháp, chờ duyệt) | #70 | [topic-groups_2026-12-13.md](topic-groups_2026-12-13.md) |
| 13.1 | E1 Thư Viện Bay `library`: Chơi tự do đảo tiếng Anh | #88 | [game-library_2026-12-13.md](game-library_2026-12-13.md) |
| 13.2 | I5 Dọn Kho Của Byte `sort`: Chơi tự do đảo IT | #78 | [game-sort_2026-12-13.md](game-sort_2026-12-13.md) |
| 14.1 | J2 Tiệm Bánh `bakery` + thực đơn `draft` | #80 | [game-bakery_2026-12-13.md](game-bakery_2026-12-13.md) |
| 14.2 | I4 Phòng Lắp Máy `assemble` + 4 hình máy `draft` | #73 | [game-assemble_2026-12-13.md](game-assemble_2026-12-13.md) |
| 14.3 | G6 Ai Nói Gì `dialog` + lời thoại `draft` (en 13, ja 9) | #76 | [game-dialog_2026-12-13.md](game-dialog_2026-12-13.md) |
| 14.4 | I6 Gửi Thư Qua Mạng `network` + file mẫu `draft` | #66 | [game-network_2026-12-12.md](game-network_2026-12-12.md) |
| 14.5 | I3 Săn Bọ `bug` + 5 đoạn mẫu Python `draft` | #68 | [game-bug_2026-12-12.md](game-bug_2026-12-12.md) |
| 14.6 | E3 Truyện `story` + 3 truyện `draft` (vùng 3–5) | #79 | [game-story_2026-12-13.md](game-story_2026-12-13.md) |
| 14.7 | J3 Ghép Bộ Kanji `kanji` + bảng 21 chữ `draft` | #72 | [game-kanji_2026-12-13.md](game-kanji_2026-12-13.md) |
| 14.8 | `build-tiers` xoay trò mới vào vùng `draft` (`NEW_GAMES` = `truefalse`); chưa chạy lên dữ liệu thật | #77 | [tiers-new-games_2026-12-13.md](tiers-new-games_2026-12-13.md) |
| 15.1 | Màn trùm trong khuôn vùng (`validate.ts`) | #75 | [boss-validate_2026-12-13.md](boss-validate_2026-12-13.md) |
| 15.2 | Màn trùm trong luật mở khoá (`unlock.ts`, B-3) | #81 | [boss-unlock_2026-12-13.md](boss-unlock_2026-12-13.md) |
| 15.3 | Trận trùm `BossGame.ts` + `BossView.vue`, prop `wave` | #84 | [boss-game_2026-12-13.md](boss-game_2026-12-13.md) |
| 15.4 | Dữ liệu `<vùng>-l7`, nút trùm trên bản đồ | — | Chưa làm: chờ chủ sản phẩm chơi thử |
| 15.5 | Cảnh kết đảo: luật + màn | #82 | [island-end_2026-12-13.md](island-end_2026-12-13.md). Phần nối vào kết quả màn trùm: PR #102 (đang mở) |
| 15.6 | E2E `boss.spec.ts` | — | Chưa làm: chờ 15.4 |
| 17 | Tài liệu nhóm (PR này) | — | Báo cáo này |

**Trò nào người chơi thấy (trên `main` `6bebc7f`).** Chưa vùng nào có màn của trò mới hay màn trùm (`data/regions/*/*.json`).

| Trò | Chơi tự do | Màn vùng | Nội dung | E2E |
|---|---|---|---|---|
| I2 `binary` | đảo IT | không | sinh trong luật | `binary.spec.ts` |
| G7 `truefalse` | cả ba đảo | không (`NEW_GAMES`, chưa chạy) | từ của màn | `truefalse.spec.ts` |
| E1 `library` | đảo tiếng Anh | không | từ + `topic` (chờ duyệt) | `library.spec.ts` |
| I5 `sort` | đảo IT | không | từ + `topic` (chờ duyệt) | `sort.spec.ts` |
| G8 `blank` | không (B-4) | không | câu Xếp Câu | không |
| J2 `bakery` | không (B-4) | không | `bakery/ja.json` `draft` | không |
| I4 `assemble` | không (B-4) | không | `assembly/it.json` `draft` | không |
| G6 `dialog` | không (B-4) | không | `dialogues/{en,ja}.json` `draft` | không |
| I6 `network` | không (B-4) | không | `networks/it.json` mẫu `draft` | không |
| I3 `bug` | không (B-4) | không | `bugs/it.json` mẫu `draft` | không |
| E3 `story` | không (B-4) | không | `stories/en.json` `draft` | không |
| J3 `kanji` | không (B-4) | không | `kanji-parts/ja.json` `draft` | không |
| Màn trùm `boss` | không (chỉ là màn 7) | không có `-l7` | lấy từ vùng lúc chạy | không (15.6) |

"Không (B-4)": trò không có màn nào nên `freePlayHasContent` (`packages/content/src/regions.ts:375`) trả `false`; trò bị ẩn cả ở
bản xem trước. Các trò này hiện chỉ được kiểm bằng unit test (luật, màn Vue trong jsdom).

Tài liệu của việc 17:

- `.kiro/specs/phase-2/design.md`: §4.5 mới ghi phần trò mới đã làm khác hoặc chi tiết hơn §4.1–§4.4; §5.5 mới cho màn trùm;
  §13 ghi phần P2-B.
- `docs/feature-checklist.md`: dòng G6, G7, G8, J2, J3, E1, E3, I2–I6, màn trùm, cảnh kết đảo, nhóm chủ đề. Mọi dòng giữ ⚠️ và
  trỏ tới báo cáo DoD. Sửa hai chỗ lệch với code: J2 không chơi được ở bản xem trước (không vùng nào có màn Tiệm Bánh); màn
  trùm đã có luật mở khoá B-3 (15.2).
- `docs/content-authoring.md`: mục 6 thêm các trò phase-2 vào danh sách `game`, trường `kind`, `kanjiSet`, bảng
  `LEVEL_CONTENT` đủ trò, cách màn trùm chọn đợt; đầu file ghi mọi file nội dung mới đều `draft`; mục 10 ghi `binary` không vào
  được `NEW_GAMES` và `release` chưa kiểm bản đồ mạng, truyện. Các mục 7a, 8a, 8b, 9b–9e và dòng `topic` đã so với code, không lệch.
- `docs/ai/00-overview.md`, `docs/ai/40-conventions.md`: đã so với `registry.ts` (26 trò), không lệch, không sửa.
- `docs/game-design.md`: không sửa (xem "Còn lại").
- `tasks.md`: đánh dấu việc 12 (12.1–12.3 đã xong), thêm ghi chú 12.3 và ghi chú việc 17, chưa đánh dấu việc 17.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Chưa đạt | Yêu cầu 5: 12 trò có luật, màn, cấu hình tuổi, tên, `gameAllowed`, kiểm nội dung, bảng duyệt, có test (báo cáo từng việc). Còn thiếu: chưa trò nào có màn vùng (P2-Q23, 14.8 chưa chạy); Yêu cầu 6: chưa có `-l7` (15.4), cảnh kết đảo chưa nối (PR #102) |
| 2 | Test xanh | Đạt | CI của mọi PR trong bảng trên có job "Lint, kiểu, unit + API test + độ phủ, build" xanh ở lần chạy cuối, trừ #66, #68, #72: các PR này xếp chồng, merge khi lần chạy cuối còn đỏ; code của chúng đã xanh ở CI của #73 và các PR sau. CI của `main` `6bebc7f` (PR #106, nhánh này rẽ từ đây) xanh |
| 2a | Độ phủ 100% file bị đổi | Đạt | Mỗi PR chạy `coverage:changed` trong CI. Việc 17 không đổi code |
| 2b | Lint, typecheck | Đạt | Sạch ở CI từng PR. Việc 17: `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Chưa đạt | Không có loại file mới: JSON nội dung nằm trong chunk JS được precache. Job E2E (có `offline.spec.ts`) xanh ở CI các PR. Chưa có ca mất mạng riêng cho trò mới nào; màn trùm khi mất mạng là việc 15.6 |
| 4 | Song ngữ, giọng đọc | Chưa đạt | Câu mới của mọi trò, tên trò, tên nhóm, câu khách, lời thoại, câu truyện, bảng ghép, 7 câu `boss*`, 7 câu `islandEnd*` đều trong `pnpm speech-list` (test). Chưa chạy `tools/tts`, chưa có người nghe duyệt: đang dùng giọng của máy. Kanji của bảng ghép có `hanViet`, `on` / `kun` |
| 5 | Nhóm tuổi | Đạt | Mỗi trò có `*_CONFIG` đủ 4 nhóm (`apps/game/src/games/ageConfig.ts:205-355`) và test Mầm / Chồi / Cây; không đếm giờ cho Mầm; Hạt không có màn trùm (`BOSS_CONFIG`) |
| 6 | Nội dung bài học | Chưa đạt | Kiểm từng file chạy trong test (`validateBakeryFile`, `validateAssembly`, `validateDialogueFile`, `validateNetworkFile`, `validateBugFile`, `validateStoryFile`, `validateKanjiParts`, mã `topic`). Mọi file nội dung mới còn `draft` (AI soạn), nhóm `topic` chưa duyệt. Truyện, lời thoại, đoạn code tự soạn |
| 7 | Quảng cáo, mua bán | Đạt | Màn trò là `'playing'` như mọi trò (`AD_SCREEN.game`, `apps/game/src/App.vue:787`). Đợt mưa của màn trùm không mời hồi chậu hoa bằng quảng cáo (`boss-game_2026-12-13.md`). Không đụng mua bán |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gọi mạng mới, không log mới. Đoạn code Săn Bọ chỉ hiện chữ, không chạy |
| 9 | Cấu hình, build | Đạt | Không thêm biến môi trường hay thư viện. `pnpm build` xanh ở CI từng PR |
| 10 | Chạy thật, E2E | Chưa đạt | Có E2E: `binary.spec.ts`, `truefalse.spec.ts`, `library.spec.ts`, `sort.spec.ts` (khổ máy tính + điện thoại, xanh ở CI). Chưa có E2E (không có lối vào): `blank`, `bakery`, `assemble`, `dialog`, `network`, `bug`, `story`, `kanji`, màn trùm (15.6), cảnh kết đảo. Chưa thử máy thật |
| 11 | Tài liệu | Đạt | Xem "Đã làm" |
| 12 | Self review | Đạt | Đọc lại tài liệu đã sửa, so `file:dòng` với code. Sửa 2 chỗ trong bản nháp: danh sách bảng duyệt ở design §4.5 (theo `REVIEW_KINDS`), số file `draft` |
| 13 | Review + phản biện | Chưa đạt | Theo báo cáo từng việc: framework, binary, blank, library, bakery, network, bug, story, topic có review; truefalse (phản biện chưa đủ 3), sort, assemble, dialog, kanji, boss-validate, boss-unlock, boss-game, tiers-new-games (không cần phản biện, 0 High), island-end chưa có reviewer riêng hoặc chưa đủ phản biện. Các PR này không có review ghi trên GitHub. Việc 17 chỉ sửa tài liệu |
| 14 | Bảo mật | Chưa đạt | Không có finding Critical / High ở các báo cáo có lượt bảo mật; nhiều việc ghi "Không đổi" (không chạm dữ liệu cá nhân, mạng hay bí mật). Truefalse, dialog ghi "Chưa đạt" vì chưa có lượt bảo mật riêng |
| 15 | CI xanh | Chưa đạt | Chờ CI của PR này. Chưa đạt cho tới khi xong 15.4, 15.6 và các trò có màn vùng |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| — | Việc 17 chỉ sửa tài liệu, không có review riêng. Số liệu review từng PR nằm trong báo cáo của PR đó | — | — | — | — | — |

## Còn lại

**Việc còn lại của nhóm:**

- 15.4: thêm `<vùng>-l7` cho các vùng đã duyệt, nối mã vào `released-level-ids.json`, nút trùm trên bản đồ (chờ chủ sản phẩm
  chơi thử).
- 15.5: phần nối cảnh kết đảo vào kết quả màn trùm đã merge (PR #102, 2026-12-16).
- 15.6: E2E `boss.spec.ts` + ca mất mạng.
- 14.8: chạy `build-tiers` lên dữ liệu thật sau khi lô `r3…r5` duyệt xong (86 màn `draft` sẽ đổi sang `truefalse`).
- Đưa từng trò cần nội dung riêng vào vùng, rồi viết E2E + ảnh chụp cho trò đó.
- Tạo âm thanh cho mọi câu mới (`pnpm speech-list` → `tools/tts`), chủ sản phẩm nghe duyệt.
- Review riêng cho các PR ghi "Chưa đạt" ở mục 13.

**Chờ chủ sản phẩm duyệt nội dung** (đổi `status` sang `reviewed`, rồi `pnpm twemoji`):

- nhóm `topic` của 278 từ (`topic-groups_2026-12-13.md`, phụ lục);
- thực đơn Tiệm Bánh, 4 hình máy, lời thoại en / ja, 3 truyện, bảng ghép 21 kanji;
- bản đồ mạng và đoạn code Săn Bọ: chỉ là mẫu, nội dung thật chờ tầng IT sau (P2-Q17).

**Câu chờ chủ sản phẩm** (chi tiết ở mục "Còn lại" / "Cần chủ sản phẩm quyết" của báo cáo từng trò; chưa chép vào
`docs/game-design.md` mục 12.2):

1. Trò mới vào vùng thế nào: đặt màn vào vùng đã duyệt (đổi vùng đã phát hành) hay chỉ vùng `draft` qua `build-tiers`; mỗi trò
   cần nội dung riêng (`blank`, `bakery`, `assemble`, `dialog`, `story`, `kanji`) đặt ở vùng nào.
2. `binary`: chỉ ở Chơi tự do (đang làm) hay thêm màn vùng (`build-tiers` không xoay được, phải đặt tay).
3. Trò chưa có màn thì có hiện ở Chơi tự do không (hiện ẩn theo B-4: `blank`, `kanji`, `assemble`, `bakery`…).
4. Số lượt, số lựa chọn, số giỏ / sách / linh kiện theo tuổi của mỗi trò, và `BOSS_CONFIG` (số đợt / lượt / giây): đều là đề xuất.
5. G8: chạm hay kéo; Mầm có nghe lựa chọn không.
6. G7: lọc đồng nghĩa theo chữ chưa chắc; "Siêu Tốc" không đếm giờ.
7. J2: thêm thẻ とお để Cây tới 10; thêm món bánh riêng.
8. J3: cho chữ ngoài 79 kanji N5 (林, 明…); phép ghép theo cách nhớ (食 = 人 + 良); Mầm có chơi không; đọc On, Kun hay cả hai.
9. I4: thêm linh kiện chưa có thẻ; hình máy của hoạ sĩ.
10. G6: giọng riêng từng nhân vật; lời thoại IT bằng tiếng gì; số lượt / câu đáp theo tuổi.
11. E3: `STORY_FREE_WORDS`; một truyện mỗi vùng từ vùng 3.
12. I3: nhóm tuổi, số đoạn mỗi lượt, giới hạn 32 ký tự / dòng, cách mở trò khi chưa có tầng IT sau.
13. `topic`: có bắt buộc với mọi từ không; bộ 23 nhóm (thiếu `body`, `clothes`); gộp nhóm ít từ.
14. Màn trùm: thua thì chơi lại đợt mưa hay cả trận; Mầm có bị che hình không; Đèn Pin còn lại của trận thua có giữ không; tên
    "Màn Trùm"; trùm có bắt buộc cho mọi vùng đã duyệt không.
15. Cảnh kết đảo: kịch bản 12.2 số 10 (P2-E1).

**Lệch tài liệu / code chưa sửa (cần sửa code, không thuộc việc 17):**

- `content-sources release` chưa gọi `validateNetworkLevels`, `validateStoryFile`, `validateStoryLevels`
  (`tools/content-sources/src/release.ts:91-105`): lô có màn `network` / `story` dùng file `draft` chỉ bị test chặn.
- `LevelStateInfo.boss` (`packages/content/src/progress/unlock.ts`) chưa được bản đồ dùng; thêm `-l7` lúc này thì màn trùm hiện
  như một nút màn thường (15.4 phải làm nút riêng cùng lúc).
- `network.test.ts:51` và `stories.test.ts:69` khẳng định chưa vùng nào có màn `network` / `story`: đặt màn đầu tiên thì phải sửa
  hai ca này.

Khi xong 15.4, 15.6 và các trò có màn vùng: sửa báo cáo này (mục 1, 3, 4, 6, 10, 13, 15), các dòng P2-B của
`feature-checklist.md`, rồi đánh dấu việc 17.
