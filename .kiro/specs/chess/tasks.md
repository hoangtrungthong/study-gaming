# Kế hoạch triển khai — Đảo Cờ Vua và Đảo Cờ Tướng (chess)

Mỗi phần một nhánh riêng từ `main` mới nhất (AGENTS mục 8), mỗi việc một PR nhỏ, để nhiều người / agent làm song song. Theo
CH-Q28 (b): **cờ vua và cờ tướng làm song song**, mọi PR merge dần vào `main` với nội dung `draft` (ẩn với người chơi); hai đảo
**phát hành cùng một bản** khi cả hai đủ vùng đã duyệt (việc 14).

Mỗi việc kèm test; file code bị đổi đạt 100% dòng (`pnpm -r test:coverage` rồi `pnpm coverage:changed`). E2E chạy khổ điện thoại
(390 × 844) và máy tính (1280 × 800). Lint, format, typecheck, build, test sạch, không cảnh báo. Thư viện chỉ thêm những thứ đã
duyệt: chess.js (CH-Q12), xiangqi.js chép vào repo ở một commit cố định (CH-Q33), `@fontsource/noto-sans-symbols-2`
(CH-Q34), phần cắt Noto Sans TC (OFL, CH-Q32).

Ký hiệu: **[dev]** làm được trên máy dev (Docker); **[CI]** kiểm trên workflow; **[máy thật]** cần điện thoại thật;
**chờ chủ sản phẩm** khi cần duyệt nội dung / âm thanh / tên. "Sau x" = cần PR của việc x đã merge
(hoặc rebase lên nhánh đó).

**Bắt đầu ngay, song song được:** 1, 2.1, 3.1, 3.4 (chép ca test AXF), 4.1–4.3, 5.1, 6.4 (phông), 10.1. Việc đụng `App.vue`, `HomeView.vue`,
`registry.ts` (6.x, 7, 8) rẽ nhánh sau việc 1.

- [x] 0. Hỏi chủ sản phẩm CH-Q5…CH-Q30. **Xong 2026-12-18:** chốt hết, ghi ở `requirements.md` "Điểm chốt 2026-12-18" và
      `docs/game-design.md` mục 12.1 (dòng "Cờ vua và cờ tướng")
- [x] 0.1 Hỏi chủ sản phẩm CH-Q31…CH-Q42 (phát sinh khi viết design). **Xong 2026-12-18:** chốt hết, ghi ở `requirements.md`
      "Điểm chốt 2026-12-18 (CH-Q31…CH-Q42)", design sửa theo (§17), `docs/game-design.md` mục 12.1
- [x] 0.2 Hỏi chủ sản phẩm CH-Q43, CH-Q44. **Xong 2026-12-18:** CH-Q43 (b) chịu thua trong Ván tự do chỉ ghi lượt khi đủ
      `FREE_GAME_RESIGN_MIN_MOVES` (10, lấy từ ví dụ trong câu hỏi) nước; CH-Q44 (a) không đi lại sau khi ván kết thúc

## Phần A — Khung đảo (nhánh `feat/board-islands-types`)

- [x] 1. Kiểu đảo (design §2) — **[dev]**, không phụ thuộc. **Xong 2026-12-18** (nhánh `feat/board-islands-types`, DoD
      `docs/dod/board-islands-types_2026-12-18.md`)
  - [x] 1.1 `types.ts`: `BoardIsland`, `IslandId`, `BoardGame` (vào `GameKind`), trường `lesson` / `drills` / `puzzles` / `duel` của
        `Level`, `BoardRegion`, `AnyRegion`; kiểu dữ liệu cờ §3.3 ở `packages/content/src/board/types.ts`. **Xong 2026-12-18:**
        thêm `BOARD_GAMES`, tên đọc 5 trò cờ trong `gameNamesVi`; `BoardSize`, `PieceCode`, `AiLevel` tự đặt ở `board/types.ts`
  - [x] 1.2 `islands.ts`: `ISLANDS`, `BOARD_ISLANDS`, `isBoardIsland`, `islandOfLevel`, `regionsOfIsland`, `islandOf`; thay các
        chỗ tách tiền tố viết tay (`report.ts:55`, `ParentCornerView.vue:56`, `review.ts:59`, `install.ts:115`). Test. **Xong
        2026-12-18:** thêm `SUBJECTS`, `isSubject`, `isIslandId`, `isBoardRegion`, `islandTiers`; `review.ts:59` không phải chỗ
        tách tiền tố (tra thẻ trong bộ từ) nên giữ nguyên; `islands.test.ts`
  - [x] 1.3 `unlock.ts`, `regions.ts` (`findLevel`, `findPlayableLevel`), `islandEnd.ts`, `report.ts` (`starsByIsland`) nhận
        `AnyRegion` / `IslandId`; dữ liệu cờ rỗng (`regions: []`) để app chạy như cũ. Test `unlock`, `report`, `islandEnd`
        với vùng cờ mẫu trong test. **Xong 2026-12-18:** vùng cờ rỗng ở `boardRegions` (`regions.ts`, việc 5.1 nạp thật),
        `allIslandRegions`, `BOARD_TIER = 'base'`, `visibleRegions`, `gameAllowed` chặn trò cờ ở đảo bộ từ; App chưa mở màn cờ
        và chưa phát cảnh kết đảo cờ (việc 7, 8.2)
  - [x] 1.4 `apps/game/src/progress/repo.ts`: `lastIsland` trên máy (cạnh `lastSubject`). Test `repo.test.ts`. **Xong
        2026-12-18:** chỉ đọc / ghi trường; hàm ghi trong `store.ts` và giữ / chuyển theo hồ sơ (`keep`, `move`) làm ở việc 8.1

## Phần B — Luật (nhánh `feat/board-rules`)

- [x] 2. Luật cờ vua — **[dev]**, không phụ thuộc. **Xong 2026-12-18**
  - [x] 2.1 Thêm `chess.js` 1.4.0 vào `packages/content`; `board/rules/types.ts` (`BoardRules`, `GameEnd`), `rules/chess.ts`. Test
        perft, nhập thành, qua đường, phong cấp, 4 kiểu hoà, chiếu hết. **Xong 2026-12-18:** thêm `rules/uci.ts` (đổi UCI ↔
        `BoardMove`); `Side`, `PieceCode`, `BoardSize`, `Piece`, `MoveInfo` tạm khai báo ở `rules/types.ts`, chuyển sang
        `board/types.ts` khi việc 1.1 merge; `createRules` chưa có (chỉ `createChessRules`), gộp ở việc 3.2
  - [x] 2.2 `rules/small.ts` (bàn nhỏ, quân cờ vua). Test từng quân trên 4 × 4…6 × 6. **Xong 2026-12-18:** `parseSmallFen` /
        `smallFen` / `smallMoves` / `playSmall`; Tốt chỉ đi một ô, quân khác bên trên bàn là quân để ăn
- [ ] 3. Luật cờ tướng — **[dev]**
  - [x] 3.1 Chép xiangqi.js (lengyanyu258, BSD-2) ở một commit cố định vào `packages/content/vendor/xiangqi/` (CH-Q33): giữ
        `LICENSE`, `VENDOR.md` ghi URL + commit + ngày; lint / coverage bỏ qua `vendor/`; test perft + luật đi chạy trên mã chép
        về — **[dev]**, song song ngay. **Xong 2026-12-18:** commit `f9019ac`, sửa một chỗ (`export` ES
        module) ghi ở `VENDOR.md`; `perft()` của thư viện đếm sai nên test đếm bằng `moves()` (11 thế mẫu, độ sâu 1–3, khớp số
        công bố); test `src/board/rules/xiangqiVendor.test.ts`
  - [x] 3.2 `rules/xiangqi.ts` bọc thư viện, tắt lặp thế / số nước của thư viện. Test perft, cản mã, ngòi pháo, sông, cung, lộ mặt
        tướng, hết nước = thua — sau 2.1 (giao diện), 3.1. **Xong 2026-12-19:** `createXiangqiRules`; FEN ra ghi Đỏ là `w`;
        hết nước (bị chiếu → `mate`, không → `no-moves`) là thua; chỗ nối `axf.ts` là `repetitionEnd()` + comment ở `moves()`
        (việc 3.5); `createRules(variant, fen?)` ở `rules/index.ts`; `build` của gói chép `vendor/xiangqi/` vào `dist/`
        (`scripts/copy-vendor.mjs`, VENDOR.md); test `xiangqi.test.ts` (perft qua `moves()` 5 thế, UCI hàng 0)
  - [ ] 3.3 `rules/small.ts` thêm quân cờ tướng và bàn mảnh (sông, cung) — sau 2.2
  - [x] 3.4 Lấy bản luật AXF chính thức, chép **mọi ví dụ** (chiếu dai, đuổi dai, lặp thế, ngoại lệ "bắt") thành ca test
        `axf.cases.ts` (FEN + chuỗi nước + kết luận); ví dụ nào không rõ thì ghi câu hỏi mới vào `requirements.md` — **[dev]**,
        song song ngay. **Xong 2026-12-18:** sách AXF tiếng Anh 1996, 104 hình + 3 hình
        bổ sung = 107 ca ở `src/board/rules/axf.cases.ts` (test `axf.cases.test.ts`: thế hợp lệ, nước đi được); câu mới
        CH-Q45…CH-Q48 (chờ chốt, chặn 3.5)
  - [ ] 3.5 `rules/axf.ts` (design §4.4, cần chốt CH-Q45…CH-Q48 trước): gắn nhãn nước, xét chu kỳ, bảng xử; nối vào `xiangqi.ts` (`moves()` bỏ nước phạm luật cho
        máy). Nước phạm luật của người chơi **không chặn**, `end()` trả `axf-loss` (CH-Q40) — sau 3.2, 3.4

## Phần C — Máy đối thủ (nhánh `feat/board-ai`)

- [ ] 4. AI (design §5) — **[dev]**
  - [x] 4.1 `ai/search.ts` (negamax alpha-beta, đào sâu dần, tìm yên tĩnh, sắp nước, đồng hồ truyền vào), `ai/levels.ts` (bảng mức,
        PRNG có hạt giống). Test với `BoardRules` giả lập (thế nhỏ) — song song ngay (chỉ cần giao diện của 2.1). **Xong
        2026-12-18:** `search()` (tìm thuần, không ngẫu nhiên) và `think()` (áp mức: sơ ý, nhiễu ở gốc); `Evaluate` trả điểm
        theo bên tới lượt (quy ước cho 4.2); hạt giống của ván trộn với FEN để mỗi nước rút số khác nhau mà vẫn tất định; sắp
        nước "chiếu" chỉ khi nước mang gợi ý `check` (`MoveHint`, lớp bọc hiện chưa gắn — đề xuất ở
        `docs/dod/board-ai-search_2026-12-18.md`)
  - [ ] 4.2 `ai/evalChess.ts`, `ai/evalXiangqi.ts` (giá quân + PST tự soạn). Test thấy chiếu hết 1 / 2 nước, ăn quân treo — sau 2.1,
        3.2. **Xong nửa cờ vua 2026-12-18** (nhánh `feat/board-ai-eval`, DoD `docs/dod/board-eval-chess_2026-12-18.md`):
        `evalChess(rules: BoardRules): number`, centipawn theo phía bên tới lượt, chỉ chấm quân + PST (chiếu hết / hoà do
        `search.ts` xử), khớp kiểu `Evaluate` của 4.1; giá quân + 7 bảng PST tự soạn (Vua trộn trung / tàn cuộc theo lượng
        quân lớn). Test dùng negamax 1–3 nửa nước viết riêng trong file test (chiếu hết 1 và 2 nước, ăn quân treo, không ăn
        Tốt có bảo vệ). **Còn:** `evalXiangqi.ts` — sau 3.2
  - [ ] 4.3 `ai/solve.ts` (giải câu đố, kiểm lời giải duy nhất). Test — sau 2.1
  - [ ] 4.4 `apps/game/src/board/ai.worker.ts`, `aiClient.ts` (huỷ, bỏ kết quả cũ, dự phòng cùng luồng). Test `aiClient.test.ts`;
        đo ms / nước theo mức với CPU chậm 4× (Playwright CDP), nếu mức 5–6 > 2 s thì làm bộ sinh nước 0x88 riêng (design §5.1)
        — sau 4.1, 4.2
  - [ ] 4.5 Chơi thử mỗi mức, chỉnh bảng §5.3 (ghi số đã chỉnh vào design) — **chờ chủ sản phẩm** chơi thử cảm nhận độ khó

## Phần D — Dữ liệu và kiểm nội dung (nhánh `feat/board-content-format`)

- [ ] 5. Định dạng dữ liệu (design §3) — **[dev]**
  - [x] 5.1 `board/data.ts` (nạp 5 file mỗi đảo + `hat.json`, tra id), file mẫu rỗng `status: 'draft'`; `board/pieces.ts`, tên quân
        §3.5 (tên cờ tướng en / ja là **nháp**), `BOARD_ISLAND_META` nháp — sau 1.1. **Xong 2026-12-18** (DoD
        `docs/dod/board-data_2026-12-18.md`): file gốc `{ status, lessons | drills | puzzles | duels }`, `hat.json`
        `{ status, chess, xiangqi }` (kiểu `Board*File`, `BoardHatLevel` ở `board/types.ts`); `regions.ts` tự đọc
        `regions.json` (`boardIslandFiles`) vì máy chủ không nhập `board/`, test chặn; `PieceLang` ở `types.ts`,
        `BOARD_ISLAND_META` ở `islands.ts` (`status: 'draft'`); `hatLevels`, `findHatLevel`, `boardLevelContent`; emoji đảo cờ
        chưa vào `EmojiSources` (thêm khi đảo hiện)
  - [ ] 5.2 `board/validate.ts` (8 luật §3.6), chạy trong `content.test.ts`; `released.test.ts` gồm đảo cờ — sau 5.1, 2.1, 3.2, 4.3
  - [ ] 5.3 Duyệt tên quân cờ tướng tiếng Anh / tiếng Nhật, tên đảo, tên + lời nhân vật — **chờ chủ sản phẩm** (cần người biết
        tiếng Nhật kiểm tên cờ tướng)

## Phần E — Bàn cờ (nhánh `feat/board-view`)

- [ ] 6. `BoardView` (design §6) — **[dev]**
  - [x] 6.1 `geometry.ts`, `BoardView.vue` vẽ cờ vua / cờ tướng / bàn nhỏ, lật bàn, cỡ theo khổ màn (ngoại lệ UI-7). Phông tạm:
        phông hệ thống trong test; phông thật ở 6.4 — sau 1.1. **Xong 2026-12-18:** `geometry.ts` (đọc phần xếp quân của FEN,
        ô ↔ vị trí, lật bàn, `cellSize`, `puzzleSide`), `glyphs.ts`; `font-family` đứng đầu là "Noto Sans Symbols 2" / "Tomo
        Xiangqi" (tên của 6.4) rồi phông máy. Kiểu `Side`, `BoardMove`… đặt tạm ở `geometry.ts` tới khi 2.1 merge; bàn mảnh cờ
        tướng chờ định dạng của 3.3
  - [x] 6.2 Thao tác chạm / kéo thả, ô sáng có hình, nước vừa đi, bị chiếu; bảng phong cấp 4 quân lớn cho mọi nhóm, Tomo đọc tên
        (CH-Q38); xoay bàn theo bên của bé (CH-Q36).
        Test `BoardView.test.ts`. **Xong 2026-12-18:** nước hợp lệ truyền qua prop `moves`, bàn phát `move` / `tap`;
        `PromotionPicker.vue`; câu nháp `boardPromote` trong `phrases.ts`; tên quân đọc qua prop `pieceSpeech` (mặc định tên Việt)
  - [x] 6.3 Trợ năng: `boardA11y.ts`, `boardKeys.ts`, `aria-live` (design §6.3). Test nhãn, phím. **Xong 2026-12-18:** câu
        `aria-live` tự suy từ thế cũ / mới + `lastMove`; màu bàn chọn từ token (`BOARD_TOKENS`), test tương phản ≥ 3:1
  - [x] 6.4 Phông (design §12): thêm `@fontsource/noto-sans-symbols-2`, nhập phần `symbols` (382 KB, CH-Q34); cắt Noto Sans TC
        thành `public/fonts/tomo-xiangqi.woff2` (18 chữ: bộ truyền thống + 楚 河 漢 界) + `OFL-NotoSansTC.txt` (CH-Q32), ghi lệnh
        cắt + bản phông gốc; `theme/fonts.ts`, `fonts.test.ts` (đủ 18 chữ trong `cmap`); `check-app-size.mjs` ngưỡng mới — **[dev]**. **Xong 2026-12-18:** file cắt 4.300 byte (Noto Sans TC Bold 2.004,
        `pyftsubset`), cách cắt + nguồn ở `docs/ui-ux/board-fonts.md`; test đọc `cmap` WOFF2 bằng `zlib` Brotli của Node (không thêm
        thư viện); dòng "phần cờ (trong base)" ≤ 2 MB (đề xuất, chờ chốt)

## Phần F — Trò (mỗi trò một nhánh `feat/board-game-<kind>`)

- [ ] 7. Bốn trò + màn trùm (design §7) — **[dev]**, mỗi trò sau 1, 5.1, 6.1–6.2; đăng ký `registry.ts` + `ageConfig.ts` (bảng §7.6)
      ở PR của trò đầu tiên merge, trò sau rebase
  - [ ] 7.1 `pieces` Nhận Mặt Quân (bài học + đợt `find`). Test luật + màn — sau 2.2 (bàn nhỏ)
  - [ ] 7.2 `moves` Tập Đi Quân (bàn nhỏ + bàn đầy đủ, `par`, Đèn Pin đường ngắn nhất). Test — sau 2.2, 3.3
  - [ ] 7.3 `puzzle` Câu Đố Cờ (nước đối phương tự đi, sai → về chỗ, Đèn Năng Lượng, Đèn Pin, đọc `explainVi`). Test — sau 2.1, 3.2
  - [ ] 7.4 `duel` Ván Với Máy (Worker, đi lại theo tuổi, `duelStars`, mời hạ mức sau 2 thua, Đèn Năng Lượng khi thua). Đi lại của
        Chồi / Cây chỉ hạ trần 2 sao, không trừ kho (CH-Q39); nút "Chịu thua" tính như thua (CH-Q37); thua vì luật cấm AXF;
        không đi lại sau khi ván kết thúc, chỉ "Chơi lại" (CH-Q44) — sau 4.4
  - [ ] 7.5 `boardboss` Trùm Cờ (3 câu đố + thế cờ với Bóng Quên, 3 Đèn Pin). Sao theo tổng nước sai 3 câu đố; thế cờ phải thắng, hoà / thua chơi lại riêng
        thế cờ (CH-Q41) — sau 7.3, 7.4
  - [ ] 7.6 Tiếng động `move`, `capture`, `check` (Kenney CC0) vào `SFX` — **[dev]** chọn file, **chờ chủ sản phẩm** nghe duyệt

## Phần G — Đảo trong app (nhánh `feat/board-islands-ui`)

- [ ] 8. Trang chủ, bản đồ, Ván tự do, cài đặt (design §9) — **[dev]**, sau 1, 5.1
  - [ ] 8.1 `HomeView.vue` lưới 5 đảo (3 + 2 trên điện thoại), đảo cờ ẩn khi chưa có vùng duyệt; nút "Chơi" / "Tiếp tục" mở
        đảo gần nhất kể cả đảo cờ (`lastIsland`, CH-Q42 câu 2). Test `HomeView.test.ts`
  - [ ] 8.2 `IslandView.vue` / `IslandEndView.vue` nhận `IslandId`; đảo cờ: nhân vật, ẩn Ôn / Thử vượt / Chơi tự do / Thử thách
        tuần, nút "Ván tự do". Test
  - [ ] 8.3 `settings.ts` `pieceLang`, `board/pieceLang.ts`, hàng "Tên quân cờ" ở Cài đặt + nút ở bản đồ đảo cờ. App cũ sửa cài đặt
        thì về mặc định — chấp nhận (CH-Q31), ghi vào `docs/deploy.md`. Test `settings.test.ts`, `pieceLang.test.ts`
  - [ ] 8.4 `FreeGameView.vue` + `savedGame.ts` (chọn mức, ván dở, "Chơi tiếp?"). Cờ vua chọn Trắng / Đen (CH-Q36); ghi
        lượt `*-duel-free` tính chuỗi ngày / Hạt Sáng (CH-Q42 câu 1); có đi lại, không Đèn Pin (CH-Q42 câu 3); "Chịu thua".
        Chịu thua chỉ ghi lượt khi đủ `FREE_GAME_RESIGN_MIN_MOVES` nước (hằng ở `packages/content/src/board/constants.ts`,
        CH-Q43); test 9 / 10 nước — sau 7.4
  - [ ] 8.5 `mission.ts` (màn cờ khi đã chơi đảo, `lastIsland`), `ParentCornerView.vue` (5 đảo). Test `mission.test.ts`,
        `ParentCornerView.test.ts`
  - [ ] 8.6 Máy chủ: không đổi code; `sync.e2e.test.ts` thêm ca mã màn cờ + `pieceLang` (**[CI]**)

## Phần H — Hạt (nhánh `feat/board-little-corner`)

- [ ] 9. Góc cờ của Hạt (design §8) — sau 7.1, 7.2
  - [ ] 9.1 `LittleHomeView.vue` (3 nút hình lớn Chữ cái / Cờ vua / Cờ tướng, ẩn nút chưa duyệt, CH-Q35), `App.vue` (`hatCorner`, chặn / mở đường của Hạt), `backButton.ts`
        (`'little'`). Test `App.test.ts`, `LittleHomeView.test.ts`
  - [ ] 9.2 `BoardCornerView.vue`, dữ liệu `hat.json` (mẫu draft), mở màn `*-hat-*`. Test
  - [ ] 9.3 Đồ trang trí đảo cờ (3 × 10 × 2, emoji, `decor.json`), danh sách nháp — **[dev]**, **chờ chủ sản phẩm** duyệt tên / emoji

## Phần I — Công cụ nội dung (nhánh `feat/board-content-tools`)

- [ ] 10. `tools/content-sources/src/board/` (design §10) — **[dev]**
  - [x] 10.1 `lichess.ts` (luồng `.zst` bằng `zlib`, lọc, `REGION_THEMES`), lệnh `lichess-puzzles`, nguồn `lichess-puzzles` trong
        `credits.json`. Lấy cả câu Trắng và Đen giải (app xoay bàn, CH-Q36). Test với file `.zst` nhỏ — song song ngay
        (dùng kiểu của 1.1). **Xong 2026-12-18:** `tools/content-sources/src/board/lichess.ts` (kiểu `BoardPuzzle` chép tạm
        trong file, `TODO` đổi sang kiểu của `@study/content` khi việc 1.1 merge), file mẫu
        `tools/content-sources/fixtures/lichess-puzzles.csv(.zst)`; khoảng `Rating`, chủ đề vùng 4 / 8 và cách suy `goal` là
        đề xuất (DoD `docs/dod/board-lichess_2026-12-18.md`)
  - [ ] 10.2 `explain.ts` (AI viết `explainVi` từ nước + chủ đề, luồng như soạn ví dụ hiện có). Test phần dựng lời nhắc / đọc kết
        quả — sau 10.1
  - [ ] 10.3 `xiangqiVerify.ts`, lệnh `board-verify` — sau 3.5, 4.3
  - [ ] 10.4 `diagram.ts` (SVG từ FEN), `review-sheet chess|xiangqi`, `release chess|xiangqi|board-hat`. Test — sau 5.1

## Phần J — Nội dung (nhánh `content/board-chess-*`, `content/board-xiangqi-*`, song song hai đảo)

- [ ] 11. Soạn nội dung `draft` — sau 5.2, 10.x
  - [ ] 11.1 Cờ vua vùng 1–10: bài học, tập đi, câu đố (Lichess qua 10.1–10.2), ván nhỏ, trùm — **[dev]**
  - [ ] 11.2 Cờ tướng vùng 1–10: bài học, tập đi, câu đố tự soạn qua `board-verify`, ván nhỏ, trùm — **[dev]**
  - [ ] 11.3 Góc cờ Hạt: dải cờ vua + dải cờ tướng (`hat.json`) — **[dev]**
  - [ ] 11.4 Bảng duyệt theo lô (`review-sheet`) → chủ sản phẩm duyệt → `release` — **chờ chủ sản phẩm**

## Phần K — Giọng đọc (nhánh `feat/board-speech`)

- [ ] 12. Câu đọc (design §11) — sau 5.1
  - [ ] 12.1 `phrases.ts` câu mới, `board/speech.ts`, `export-speech-list.ts` nối lời dữ liệu + tên quân en / ja / vi. Test
        `speech-*.test.ts` — **[dev]**
  - [ ] 12.2 Duyệt lời câu mới, tạo âm thanh (`docs/audio.md`), nghe duyệt — **chờ chủ sản phẩm**

## Phần L — Hoàn thiện (nhánh `test/board-e2e`, `docs/board`)

- [ ] 13. Kiểm chung — sau 7, 8, 9
  - [ ] 13.1 E2E `board.spec.ts`, `little-board.spec.ts`; thêm ca vào `offline.spec.ts`, `ads.spec.ts`, `ads-off.spec.ts`,
        `layout.spec.ts`; đo AI với CPU chậm 4× (design §15) — **[dev]**
  - [ ] 13.2 Màn Nguồn dữ liệu: chess.js, thư viện cờ tướng, phông, Lichess. Test `CreditsView.test.ts`, `offline.spec.ts`
  - [ ] 13.3 Tài liệu: `docs/game-design.md` mục 1, 3, 4, 5, 7 (thêm đảo cờ, Hạt có góc cờ); `AGENTS.md` mục 1 + 2.4 (Hạt có góc
        chữ cái và góc cờ); `docs/feature-checklist.md`, `docs/content-authoring.md` (soạn / duyệt nội dung cờ); `docs/ai/00-overview.md`
        (thư mục `board/`); README nếu có lệnh mới
  - [ ] 13.4 Trợ năng thật: đi một câu đố bằng bàn phím + NVDA (web) và TalkBack (Android) — **[máy thật]**
- [ ] 14. Phát hành cùng lúc (CH-Q28 (b)) — khi 11.4 đủ vùng của **cả hai** đảo và 12.2 xong: DoD (`dod-report`) cho cả phần cờ,
      ghi vào `docs/dod/`; một bản cửa hàng — **chờ chủ sản phẩm**

## Phụ thuộc (tóm tắt)

| Việc | Cần |
|---|---|
| 1 | — |
| 2.x, 3.4, 4.1, 10.1 | — (song song ngay) |
| 3.1 | — |
| 3.2 → 3.5 | 2.1, 3.1, 3.4 |
| 4.2–4.4 | 2.1, 3.2, 4.1 |
| 5.1 → 5.2 | 1.1 → 2.1, 3.2, 4.3 |
| 6.x | 1.1 |
| 7.1–7.3 | 1, 5.1, 6.1–6.2, luật tương ứng |
| 7.4 | 4.4 |
| 7.5 | 7.3, 7.4 |
| 8.x | 1, 5.1; 8.4: 7.4 |
| 9.x | 7.1, 7.2 |
| 10.3 / 10.4 | 3.5, 4.3 / 5.1 |
| 11.x | 5.2, 10.x |
| 12.x | 5.1 |
| 13 | 7, 8, 9 |
| 14 | 11.4 (cả hai đảo), 12.2 |
