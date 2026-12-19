# Tài liệu yêu cầu — Đảo Cờ Vua và Đảo Cờ Tướng (chess)

> Viết ngày 2026-12-18. Chưa code. Chủ sản phẩm chốt CH-1…CH-4 và **mọi câu CH-Q5…CH-Q30** cùng ngày 2026-12-18 (mục
> "Quyết định đã thống nhất"). Các câu phát sinh khi viết `design.md` (CH-Q31…CH-Q42) chốt cùng ngày. Hai câu phát sinh khi
> cập nhật design (CH-Q43, CH-Q44) cũng chốt cùng ngày. Bốn câu phát sinh khi chép ví dụ luật AXF (việc 3.4, CH-Q45…CH-Q48)
> đang **chờ chốt** (mục "Chờ chốt").

## Giới thiệu

Chủ sản phẩm muốn thêm **cờ vua** và **cờ tướng** (xiangqi) vào "Tomo và Quần đảo Tri Thức". Hai môn là hai **đảo mới**
cạnh ba đảo hiện có (tiếng Anh `en`, tiếng Nhật `ja`, IT `it`), có bài học từng quân, câu đố ngắn và ván đấu với máy, chơi
không cần mạng, cho mọi nhóm tuổi kể cả Hạt (Hạt có góc cờ riêng, không bản đồ).

Hai đảo này khác ba đảo đang có ở một điểm gốc: nội dung không phải **bộ từ** (`Deck` / `LearnItem`) mà là **thế cờ và nước
đi**. Gần như mọi hệ thống của app (thẻ ôn, nhiệm vụ, Thử thách tuần, Từ của ngày, kiểm tra vượt vùng, màn trùm, bảng duyệt
nội dung, danh sách đọc) đang dựa vào bộ từ. Vì vậy đảo cờ là một **loại đảo riêng** (CH-Q7 (b)), không phải `Subject` mới.

**Ngoài phạm vi:**

| Phần | Lý do |
|---|---|
| Đấu mạng, đấu với bạn ở máy khác, bảng xếp hạng | giai đoạn 3 (`docs/game-design.md` mục 11, Q-14) |
| Hai người chơi trên cùng một máy | không có ở bản đầu (CH-Q16 (a)) |
| Đồng hồ, ván nhanh | không có (CH-Q19 (a)) |
| Ôn lại câu đố đã sai theo lịch ôn | để sau (CH-Q8: thêm sau, chưa làm ở spec này) |
| Cờ úp, cờ thế cổ, biến thể khác (Chess960, shogi) | chưa có trong yêu cầu |
| Phân tích ván bằng engine mạnh, chấm Elo | engine mạnh đều GPL (CH-Q12) |
| Bán đảo cờ, tải đảo cờ bằng gói nội dung | miễn phí, đóng gói sẵn (CH-Q22 (a)) |
| Số liệu dùng (analytics) | không thu (CH-Q26 (a)) |
| Hình hoạ sĩ cho nhân vật đảo cờ | chờ hoạ sĩ (UI-2); trong lúc chờ dùng emoji (CH-Q29) |

## Hiện trạng đã rà trong code (main `c24924d`)

### Môn học là một kiểu đóng

- `Subject = 'en' | 'ja' | 'it'` (`packages/content/src/types.ts:2`). `it` là **IT / Tin học** (Đảo Mạch Điện), không phải
  tiếng Ý: `packages/content/data/it.json` có `titleVi: "Đảo Mạch Điện"`, `termLang: "en"`. Ngôn ngữ đọc chỉ có
  `SpeechLang = 'vi' | 'en' | 'ja'` (`types.ts:5`).
- Danh sách môn viết tay ở nhiều nơi: `subjects` (`packages/content/src/decks.ts:13`), `SUBJECTS` ở
  `apps/game/src/progress/repo.ts:95`, `apps/game/src/packs/state.ts:75`, `packages/content/src/packs/parse.ts:45`,
  `packages/content/src/progress/report.ts:15`, `tools/content-sources/src/check.ts:73`.
- Bảng bắt buộc đủ mọi môn (`Record<Subject, …>`): `decks` (`decks.ts:7`), `regions` (`regions.ts:129`), `TIERS`
  (`regions.ts:32`), `ISLAND_END_REGION` (`progress/islandEnd.ts:9`), `islandIcon` (`apps/game/src/views/HomeView.vue:47`),
  `starsBySubject` (`report.ts:30`), `NEW_GAMES` / `LEVEL_FIELD` (`tools/content-sources/src/buildTiers.ts:45`, `:473`),
  `LANG` (`tools/content-sources/src/examples.ts:226`), `ContentOverlay` (`contentOverlay.ts:9-11`).
- Mỗi môn **phải có** một bộ từ `Deck` (`types.ts:112-120`); tên đảo đọc từ bộ từ (`HomeView.vue:107`, `:235-236`).
- Môn của một màn suy từ tiền tố mã màn `<môn>-…` (`report.ts:55`, `ParentCornerView.vue:56`, `progress/review.ts:59`,
  `packs/install.ts:115`).

### Vùng, màn, mở khoá

- `Region { id, subject, order, titleVi, titleTarget, tier?, status?, levels }`, `Level { id, game, kind?, items?, … }`
  (`types.ts:175-230`). Trường `Level.board` **đã dùng** cho Phòng Lắp Máy (id `AssemblyBoard`), nên dữ liệu cờ không được
  dùng tên `board`.
- Luật mở khoá đọc `doc.levels` theo mã màn và thứ tự phát hành `released-level-ids.json` (chỉ nối thêm vào cuối,
  `progress/unlock.ts:89-140`); không phụ thuộc bộ từ, dùng lại được cho đảo cờ.
- Khuôn vùng bắt buộc 6 màn khác trò + màn trùm 7 (`validateRegionShape`, `gameOrderErrors`,
  `packages/content/src/validate.ts:408-470`). Đảo cờ bỏ luật "mỗi màn một trò khác" (CH-Q9).
- Vùng `draft` không hiện cho người chơi, trừ bản xem trước `VITE_SHOW_DRAFTS=1` (`regions.ts:152`, `unlock.ts:66`).

### Trò chơi

- `GameKind` là danh sách đóng (`types.ts:148-172`). Trò đăng ký ở `apps/game/src/games/registry.ts:22`, màn nhận `deck` +
  `level` (`registry.ts:9`). Chơi tự do chỉ dựng màn cho trò bộ từ (`ITEM_GAMES`, `regions.ts:264`, `:388`).
- Cấu hình theo tuổi ở `apps/game/src/games/ageConfig.ts` (vd. `BOSS_CONFIG` `:292`).
- Sao chung `starsByMistakes`, dùng Đèn Pin tối đa 2 sao (`apps/game/src/games/result.ts:22-29`).
- Màn trùm hiện có (`apps/game/src/games/boss/BossGame.ts`) trộn trò từ + Mưa Chữ, 3 Đèn Pin; không dùng lại được cho cờ.

### Nhóm Hạt

- AB-2 (`.kiro/specs/alphabet/requirements.md:143`): Hạt không chơi bản đồ, chỉ góc chữ cái
  (`apps/game/src/views/AlphabetHomeView.vue`). `App.vue:175` `hatCorner`, `App.vue:185-201` ép mọi đường của Hạt vào góc
  chữ cái, `:538` Hạt chỉ mở trò chữ cái, `:577` chặn Chơi tự do. CH-Q10 sửa AB-2 (mục "Quyết định").
- Hạt không nhiệm vụ, không rương (LL-Q15), không màn trùm, không quảng cáo, không đếm giờ (AGENTS.md mục 2.4).

### Tiến độ, nhiệm vụ, đồng bộ

- `PROGRESS_SCHEMA = 6` (`packages/content/src/progress/types.ts:18`). `readLevel` không kiểm mã màn có tồn tại
  (`progress/migrate.ts:138-143`); máy chủ chỉ chạy `migrateProgress` + `mergeProgress` (`apps/server/src/sync/sync.service.ts`)
  ⇒ sao màn cờ đồng bộ được **không cần tăng schema** (CH-Q23 (a)).
- Cài đặt: `parseSettings` **bỏ trường lạ** (`apps/game/src/settings.ts:76-109`); trường mới được giữ khi app cũ gửi lên chỉ
  nhờ `unknownSettingKeys(schema)` (`packages/content/src/progress/merge.ts:186-212`), tức là **phải tăng schema** mới giữ
  được. Không tăng schema thì app cũ sửa cài đặt sẽ xoá cài đặt "Tên quân" (CH-Q31: chấp nhận).
- "Đảo chơi gần nhất" `lastSubject` chỉ lưu trên máy, lọc theo `SUBJECTS` (`repo.ts:95`, `:149-151`).
- Thẻ ôn chỉ cho `LearnItem` (`progress/srs.ts:65-70`); nhiệm vụ: `makeMission` (`progress/mission.ts:162`) lấy 2 màn theo
  `lastSubject` rồi các đảo theo `subjects`.
- Chuỗi ngày, Hạt Sáng tính mọi lượt có mã màn (`progress/record.ts:201`, `progress/xp.ts:38`). Đèn Năng Lượng chỉ tính màn
  của vùng (`energyLevel`, `progress/energy.ts:22`, dùng `findLevel`).
- Từ của ngày, Thử thách tuần, kiểm tra vượt vùng chạy trên bộ từ (`wordOfDay.ts:36`, `themeWeek.ts:34`, `skipTest.ts:28`).

### Giọng đọc, nội dung, phát hành

- Danh sách đọc sinh từ bộ từ + vùng + chữ cái + phrases (`packages/content/scripts/export-speech-list.ts:29-43`); tạo âm
  thanh theo `lang` của giọng (`tools/tts/generate.py:104-107`).
- Bảng duyệt, phát hành, gói nội dung theo môn: `review-sheet [en|ja|it]` (`tools/content-sources/src/cli.ts:68`),
  `release`, `pack` (`release.ts:37`, `pack.ts:98`). Bảng duyệt xuất Markdown + CSV (`reviewSheet.ts:1-7`).
- Precache PWA: `**/*.{js,css,html,svg,png,woff2,json,wasm}` (`apps/game/vite.config.ts:119`) — phông `woff2`, dữ liệu JSON,
  code Worker đều vào precache.
- Emoji đóng gói là Twemoji 17.0.3 vào `apps/game/public/emoji` (`packages/content/src/emoji.ts:11-15`); emoji mới phải nằm
  trong nguồn liệt kê (`EmojiSources`) để được tải.

### Phông (kiểm 2026-12-18)

- Phông đóng gói: Andika, Baloo 2, Nunito, M PLUS Rounded 1c 500 / 800 (`apps/game/src/theme/fonts.ts:16-17`).
- **M PLUS Rounded 1c** (bản `@fontsource` 5.3.1) có 帥 將 将 仕 士 相 象 俥 車 馬 炮 砲 兵 卒, **thiếu 傌** (Mã Đỏ): không phần
  `unicode-range` nào chứa U+508C (CH-Q32: đóng gói phần cắt phông CJK OFL).
- **Noto Sans Symbols 2** (`@fontsource/noto-sans-symbols-2` 5.3.1, **OFL-1.1**): đọc bảng `cmap` của file phần `symbols`
  thấy đủ 12 ký hiệu U+2654…U+265F (♔♕♖♗♘♙♚♛♜♝♞♟); file phần đó 382 KB (woff2), nạp cả phần này (CH-Q34).

### Giao diện, quảng cáo

- UI-7 (`.kiro/specs/ui-redesign/requirements.md:29`): vùng chạm Hạt / Mầm 80 px, Chồi 64 px, Cây 48 px. Bàn 8 ô × 80 px
  = 640 px, rộng hơn điện thoại dọc. Tiền lệ ngoại lệ: QWERTY (P2-Q3).
- Lưới đảo trang chủ 3 cột (`HomeView.vue:361`, `:438`, `:521`).
- Quảng cáo theo vị trí và tuổi (`apps/game/src/ads/rules.ts:38-41`): có thưởng Chồi / Cây ở màn kết quả, toàn màn hình chỉ
  Cây ở màn kết quả, banner chỉ Cây ở bản đồ đảo; không bao giờ khi đang chơi.

### Tra cứu bên ngoài (2026-12-18)

| Thứ | Giấy phép / ghi chú | Nguồn |
|---|---|---|
| chess.js 1.4.0 (luật cờ vua, có kiểu TypeScript) | BSD-2-Clause; không có AI | https://github.com/jhlywa/chess.js |
| xiangqi.js (lengyanyu258, dựa trên chess.js) | BSD-2-Clause; không có AI; có lặp thế, thiếu quân; **không có chiếu dai / đuổi dai**; **không có trên npm** (CH-Q33: chép mã vào repo) | https://github.com/lengyanyu258/xiangqi.js |
| `@weshell/xiangqi.js` 1.0.6 | BSD-2-Clause, TypeScript, người khác giữ (sửa 2026-11-13) | npm |
| elephantops, xiangqiground, XQWLight, Stockfish, Fairy-Stockfish, Pikafish, chessground | GPL / AGPL → **không dùng** | — |
| Kho câu đố Lichess (`lichess_db_puzzle.csv.zst`) | **CC0**; ≈ 6,2 triệu câu, có `FEN`, `Moves`, `Rating`, `Themes`, `Popularity`, `NbPlays`; giải nén `.zst` bằng `zlib` của Node 22 (có `createZstdDecompress` ở v22.22.2) | https://database.lichess.org/ |
| Kho câu đố cờ tướng | chưa tìm thấy kho mở → tự soạn (CH-Q25) | tìm kiếm 2026-12-18 |
| Luật châu Á (AXF) cho chiếu dai / đuổi dai | Bản chính thức tiếng Anh "Rules of Xiangqi" của Liên đoàn Cờ tướng châu Á (5/12/1996), PDF ảnh quét 21 tờ; chương 4 có mục 1–40, **104 hình + 3 hình bổ sung**; đã chép thành 107 ca ở `packages/content/src/board/rules/axf.cases.ts` (việc 3.4, 2026-12-18) | https://asianxiangqi.org/English/AXF_rules_Eng.pdf |

## Quyết định đã thống nhất (ràng buộc đầu vào)

### Điểm chốt 2026-12-18 (CH-1…CH-4)

| Mã | Câu hỏi | Chốt |
|---|---|---|
| CH-1 | Cờ đặt ở đâu | **Hai đảo mới**: Đảo Cờ Vua, Đảo Cờ Tướng, có vùng, màn, sao, màn trùm như đảo môn học |
| CH-2 | Phạm vi | **Học + câu đố + đánh với máy**, nhiều mức, chơi không cần mạng |
| CH-3 | Nhóm tuổi | **Mọi nhóm, kể cả Hạt** |
| CH-4 | Ngôn ngữ | **Giải thích bằng tiếng Việt** (đọc thành tiếng), **tên quân bằng ngoại ngữ** |

### Điểm chốt 2026-12-18 (CH-Q5…CH-Q30)

| Mã | Câu hỏi (bối cảnh ngắn) | Chốt |
|---|---|---|
| CH-Q5 | Tên quân bằng ngoại ngữ nào (hồ sơ không có "ngôn ngữ đang học"; app chỉ đọc được Anh / Nhật) | (a) Cài đặt **"Tên quân: English / 日本語"**. Chưa chọn thì theo đảo ngôn ngữ chơi gần nhất: `ja` → tiếng Nhật; `en`, `it` (đảo IT), chưa chơi → tiếng Anh. **Hạt luôn tiếng Anh.** Tên tiếng Nhật của cờ vua là katakana キング / クイーン / ルーク / ビショップ / ナイト / ポーン |
| CH-Q6 | Tên và mặt quân cờ tướng | Tên đọc **tiếng Việt + ngoại ngữ** ("Tướng – General", "Xe – Chariot"…). Mặt quân: **chữ Hán cho mọi nhóm** (chủ sản phẩm chọn sau, thay ý mặt quân là hình theo tuổi). Đỏ đi trước, người chơi cầm Đỏ |
| CH-Q7 | Đảo cờ là `Subject` mới hay loại đảo riêng | (b) Loại đảo riêng: `BoardIsland = 'chess' \| 'xiangqi'`, `IslandId = Subject \| BoardIsland` cho chỗ chung (bản đồ, mở khoá, sao, trang chủ, báo cáo, đảo chơi gần nhất). Mã màn `chess-r1-l1`, `xiangqi-r1-l1` |
| CH-Q8 | Đảo cờ có vào nhiệm vụ, ôn, chuỗi ngày, rương, Hạt Sáng | (a) Màn cờ tính **chuỗi ngày, Hạt Sáng**; việc "màn" của nhiệm vụ được chọn màn cờ khi bé đã chơi đảo cờ; **không thẻ ôn** ở bản đầu (sau sẽ thêm ôn câu đố đã sai). Từ của ngày, Thử thách tuần, kiểm tra vượt vùng không áp dụng |
| CH-Q9 | Bố cục vùng | (a) 6 màn + màn trùm, bỏ luật "mỗi màn một trò khác": **học → tập đi ×2 → câu đố ×2 → ván nhỏ → trùm**. 10 vùng mỗi đảo, một tầng. Cờ vua: Xe · Tượng · Hậu · Vua & chiếu · Mã · Tốt · Chiếu hết · Nhập thành & hoà · Chiến thuật · Tàn cuộc. Cờ tướng: Xe & bàn cờ · Mã · Pháo · Tốt · Tượng · Sĩ & Tướng · Chiếu bí · Luật cấm · Chiến thuật · Tàn cuộc |
| CH-Q10 | Hạt chơi cờ thế nào | (a) **Góc cờ riêng cho Hạt** như góc chữ cái: nghe tên → chạm quân; đi một quân hái sao trên bàn nhỏ; không ván đầy đủ, không câu đố. **Sửa AB-2**: "Hạt có góc chữ cái và góc cờ, vẫn không bản đồ". Câu phụ: **Hạt có cả cờ vua và cờ tướng** (cờ tướng mặt chữ Hán, Tomo đọc tên) |
| CH-Q11 | Trò và màn trùm | (a) **4 trò chung**: Nhận mặt quân, Tập đi quân, Câu đố, Ván với máy. Màn trùm: **3 câu đố + một thế cờ với Bóng Quên**, 3 Đèn Pin. Hạt không có màn trùm |
| CH-Q12 | Máy đối thủ | (a) Luật bằng **chess.js / xiangqi.js** (BSD-2, chủ sản phẩm đồng ý thêm); **AI tự viết** (alpha-beta độ sâu nhỏ, cố ý sơ ý ở mức thấp) chạy **Web Worker**. Mức: Mầm 1–2, Chồi 1–4, Cây 1–6. Mỗi nước ≤ khoảng 1–2 giây trên máy yếu. xiangqi.js thiếu chiếu dai / đuổi dai → ta tự làm |
| CH-Q13 | Luật hoà và luật cấm | **Đủ luật châu Á (AXF)** cho cờ tướng, gồm chiếu dai và đuổi dai; cờ vua đủ luật hoà (hết nước, lặp thế 3 lần, 50 nước, thiếu quân); cờ tướng hết nước đi = thua; **không** trần số nước cho Mầm |
| CH-Q14 | Hình quân | **Ký hiệu Unicode** ♔♕♖♗♘♙ vẽ bằng phông đóng gói (phông có các ký hiệu đó, kiểm giấy phép, vd. Noto Sans Symbols 2 OFL); không bộ hình hoạ sĩ. Cờ tướng: chữ Hán bằng phông đóng gói (M PLUS Rounded 1c nếu đủ chữ, thiếu thì đóng gói phần cắt của một phông CJK OFL) |
| CH-Q15 | Bàn cờ trên điện thoại | (b) **Ngoại lệ UI-7**: bàn rộng hết chiều ngang (ô ≈ 44–50 px), chạm quân thì ô đi được sáng lên, kéo thả cũng được; bài đầu của Hạt / Mầm dùng **bàn nhỏ 4 × 4…6 × 6, ô ≥ 80 px** |
| CH-Q16 | Hai người một máy | (a) Không có ở bản đầu |
| CH-Q17 | Đi lại, Đèn Pin | (a) **Đèn Pin = gợi ý nước**, dùng thì tối đa 2 sao. Đi lại: Hạt / Mầm miễn phí; Chồi / Cây đi lại tính như dùng gợi ý. Câu đố đi sai: quân về chỗ cũ, thử lại |
| CH-Q18 | Sao, Đèn Năng Lượng | (a) Ván: **thắng 3 sao** (dùng gợi ý / đi lại 2 sao), **hoà 1 sao**, thua = chơi lại. Thua 2 lần liên tiếp thì Tomo mời hạ một mức máy (thắng ở mức hạ tối đa 1 sao, vẫn mở màn sau). Câu đố: `starsByMistakes`. Đèn Năng Lượng (Cây): mất 1 đèn mỗi nước sai ở câu đố, thua ván mất 1 đèn |
| CH-Q19 | Đồng hồ | (a) Không đồng hồ |
| CH-Q20 | Độ dài ván, ván dở | (a) Màn trên bản đồ là **thế rút gọn ≤ 5 phút**; ván đầy đủ ở **"Ván tự do"** (chọn mức, không sao); ván dở **chỉ lưu trên máy** |
| CH-Q21 | Quảng cáo | (a) Như đảo khác: không bao giờ giữa ván / khi đang chơi; không có cho Hạt / Mầm |
| CH-Q22 | Miễn phí hay bán | (a) Miễn phí, đóng gói trong app |
| CH-Q23 | Đồng bộ | (a) Không tăng schema; sao qua `levels`; cài đặt "Tên quân" đồng bộ như cài đặt khác; ván dở và mức máy đã chọn chỉ trên máy |
| CH-Q24 | Giọng đọc | (a) Tomo / nhân vật đọc bài, đề, gợi ý, chiếu, kết quả bằng tiếng Việt; tên quân bằng ngoại ngữ; nước của máy chỉ có tiếng động, Hạt / Mầm nghe thêm câu ngắn ("Máy đi Mã") |
| CH-Q25 | Nguồn câu đố | (a) Cờ vua: lọc kho **Lichess (CC0)**, AI viết lời giải thích tiếng Việt, ghi công Lichess ở màn Nguồn dữ liệu; cờ tướng: **tự soạn**, kiểm lời giải bằng engine của ta. Bảng duyệt có **sơ đồ bàn cờ**. Mọi nội dung bắt đầu `draft` |
| CH-Q26 | Số liệu dùng | (a) Không thu gì thêm; báo cáo phụ huynh tính trên máy (thêm sao đảo cờ) |
| CH-Q27 | Trợ năng | (a) Đầy đủ: nhãn đọc màn hình từng ô, đi bằng bàn phím, ô sáng có hình chứ không chỉ màu, Đỏ / Đen khác cả viền |
| CH-Q28 | Thứ tự làm | (b) **Cả hai đảo làm song song**, phát hành cùng lúc |
| CH-Q29 | Nhân vật, đồ trang trí, cảnh kết | **Mỗi đảo một nhân vật mới**. Chưa có hoạ sĩ: emoji đóng gói làm hình tạm (vd. 🦉 cú cho cờ vua, 🐲 rồng nhỏ cho cờ tướng), tên / lời nháp chờ chủ sản phẩm duyệt; đồ trang trí theo vùng bằng emoji; cảnh kết dùng khuôn `IslandEndView`; thay hình hoạ sĩ sau |
| CH-Q30 | Trang chủ có 5 đảo | **Một lưới 5 đảo** |

**AB-2 sửa (CH-Q10, 2026-12-18):** Hạt có **góc chữ cái và góc cờ** (cờ vua + cờ tướng), vẫn không bản đồ, không quảng cáo,
không đếm giờ trong trò.

### Điểm chốt 2026-12-18 (CH-Q31…CH-Q44, phát sinh khi viết và cập nhật design)

| Mã | Câu hỏi (bối cảnh ngắn) | Chốt |
|---|---|---|
| CH-Q31 | App cũ bỏ trường cài đặt lạ, không tăng schema nên máy chủ không giữ được "Tên quân" khi app cũ sửa cài đặt | (a) **Chấp nhận**: app cũ sửa cài đặt thì "Tên quân" về mặc định (theo đảo gần nhất), bé chọn lại được |
| CH-Q32 | M PLUS Rounded 1c thiếu 傌 | (b) **Đủ bộ truyền thống**: Đỏ 帥 仕 相 俥 傌 炮 兵 / Đen 將 士 象 車 馬 砲 卒; đóng gói **phần cắt (khoảng 15–20 chữ) của một phông CJK OFL** (vd. Noto Sans TC) kèm giấy phép |
| CH-Q33 | xiangqi.js không có trên npm | (a) **Chép mã nguồn một commit cố định vào repo** (giữ LICENSE, ghi commit), có test riêng |
| CH-Q34 | Phần `symbols` của Noto Sans Symbols 2 nặng 382 KB | **Nạp cả phần `symbols` của `@fontsource/noto-sans-symbols-2` (382 KB) vào precache** (không cắt) |
| CH-Q35 | Trang Hạt khi có góc chữ cái + góc cờ | (a) **3 nút hình lớn** "Chữ cái", "Cờ vua", "Cờ tướng"; nút nào chưa có nội dung đã duyệt thì ẩn; không còn nút nào thì Hạt vào trang chủ thường như hiện nay |
| CH-Q36 | Bên của bé ở cờ vua (nửa câu đố Lichess Đen giải) | **Xoay bàn cho mọi nhóm**: câu đố hiện bên giải ở dưới; Ván tự do cho bé chọn Trắng / Đen (cờ tướng vẫn luôn Đỏ) |
| CH-Q37 | Chịu thua, xin hoà | **Có nút "Chịu thua"**: tính như thua (Cây mất 1 đèn ở màn của vùng, tính vào "2 lần thua liên tiếp"); máy không bao giờ đề nghị hoà; không có xin hoà |
| CH-Q38 | Phong cấp Tốt | **Mọi nhóm chọn quân** bằng 4 hình lớn (Hậu, Xe, Tượng, Mã), Tomo đọc tên |
| CH-Q39 | Chồi / Cây đi lại có trừ kho Đèn Pin | (a) **Chỉ hạ trần sao** (tối đa 2 sao), không trừ kho |
| CH-Q40 | Người chơi phạm luật chiếu dai / đuổi dai | **Mọi nhóm xử thua đúng luật AXF**: app không chặn nước; ván kết thúc thua, Tomo giải thích sau ván. Máy không bao giờ phạm |
| CH-Q41 | Chấm màn trùm cờ | (a) Sao theo **tổng nước sai ở 3 câu đố**; **thế cờ phải thắng** mới xong màn (hoà / thua thì chơi lại thế cờ, không làm lại 3 câu đố) |
| CH-Q42 | Ván tự do và nút "Chơi" | Câu 1 (a): Ván tự do xong **tính chuỗi ngày và Hạt Sáng** (mã `chess-duel-free`, `xiangqi-duel-free`). Câu 2 (a): "Chơi" / "Tiếp tục" mở **đảo chơi gần nhất kể cả đảo cờ** (`lastIsland`); Từ của ngày, Thử thách tuần vẫn theo đảo ngôn ngữ gần nhất. Câu 3 (b): Ván tự do **có đi lại, không Đèn Pin** |
| CH-Q43 | Ván tự do kết thúc bằng "Chịu thua" có tính chuỗi ngày / Hạt Sáng (chịu thua ngay vẫn giữ chuỗi) | (b) **Chỉ tính khi bé đã đi đủ số nước tối thiểu**: hằng `FREE_GAME_RESIGN_MIN_MOVES = 10` (nước của bé). Số 10 lấy từ ví dụ "vd. 10" trong câu hỏi, chỉnh được; chịu thua sớm hơn thì không ghi lượt. Thắng / hoà / thua do luật vẫn ghi lượt như CH-Q42 |
| CH-Q44 | Đi lại sau khi ván đã kết thúc | (a) **Không**: ván kết thúc (chiếu hết, thua vì luật cấm AXF, chịu thua, hoà) là hết, không đi lại được; chỉ có "Chơi lại" từ đầu (và lời mời hạ mức sau 2 lần thua) |

## Ảnh hưởng (tóm tắt những chỗ phải đổi)

| # | Chỗ | Phải đổi gì | Câu |
|---|---|---|---|
| 1 | Mọi danh sách / bảng theo môn | Thêm `BoardIsland`, `IslandId`; chỗ chung (bản đồ, mở khoá, sao, trang chủ, báo cáo, đảo gần nhất) nhận `IslandId`; chỗ bộ từ giữ `Subject` | CH-Q7 |
| 2 | `GameKind`, `registry.ts`, `ageConfig.ts` | 4 trò cờ + màn trùm cờ; màn nhận dữ liệu thế cờ thay `deck` | CH-Q11 |
| 3 | `Level`, kiểm nội dung | Trường mới (bài, tập đi, câu đố, ván), `validateBoardIsland` mới | CH-Q9, CH-Q25 |
| 4 | Khuôn vùng | Luật khuôn riêng: học → tập đi ×2 → câu đố ×2 → ván → trùm | CH-Q9 |
| 5 | Hạt (`App.vue`, AB-2) | Góc cờ cạnh góc chữ cái | CH-Q10 |
| 6 | Thư viện mới | chess.js, thư viện luật cờ tướng, phông ký hiệu (+ phông chữ Hán nếu cần) | CH-Q12, CH-Q14, CH-Q32…CH-Q34 |
| 7 | Nhiệm vụ, chuỗi ngày, Đèn Năng Lượng | Màn cờ vào việc "màn"; đèn theo nước sai / thua ván | CH-Q8, CH-Q18 |
| 8 | Cài đặt, đồng bộ | Khoá `pieceLang` trong `settings` | CH-Q5, CH-Q23, CH-Q31 |
| 9 | Giọng đọc | Câu dạy cờ, tên quân en / ja, kết quả ván | CH-Q24 |
| 10 | Trang chủ, bản đồ đảo, báo cáo phụ huynh | 5 đảo một lưới; tên / biểu tượng đảo cờ không lấy từ `decks` | CH-Q26, CH-Q30 |
| 11 | Đồ trang trí, cảnh kết | Đồ vùng cờ (emoji), nhân vật mới, `IslandEndView` | CH-Q29 |
| 12 | `tools/content-sources` | Lọc Lichess, kiểm câu đố cờ tướng, bảng duyệt có sơ đồ, `release` đảo cờ | CH-Q25 |
| 13 | Vùng chạm | Ngoại lệ UI-7 cho bàn cờ | CH-Q15 |
| 14 | Quảng cáo | Màn cờ là màn "đang chơi"; Ván tự do không có màn kết quả mời quảng cáo | CH-Q21 |
| 15 | Precache | Phông mới (`woff2`), code Worker | — |
| 16 | Tài liệu | `docs/game-design.md` (mục 1, 3, 4, 5, 7, 12), `AGENTS.md` mục 1 + 2.4 (Hạt), `docs/feature-checklist.md`, `docs/content-authoring.md`, spec `alphabet` (AB-2) | — |

## Chờ chốt

CH-Q5…CH-Q44 đã chốt hết ngày 2026-12-18. Câu mới phát sinh khi chép ví dụ luật AXF (việc 3.4, 2026-12-18), cần chốt
trước việc 3.5 (`rules/axf.ts`). Ca nào ở đâu: trường `unclear` / `corrections` trong
`packages/content/src/board/rules/axf.cases.ts` (mã ca `D<số hình>`, `A1`…`A3`).

| Mã | Câu hỏi | Hiện trạng đã tra | Lựa chọn (đề xuất đứng đầu) |
|---|---|---|---|
| CH-Q45 | Lấy bản luật AXF nào làm chuẩn | Trang AXF (https://asianxiangqi.org/English/AXFrulesEng.htm) ghi luật soạn 1982, sửa 6/1989 và 3/2003; bản tiếng Anh duy nhất tải được là sách 5/12/1996 (chương 4 có hình). Không tìm thấy bản 2003 trên mạng. Bản dịch nháp của hội Hồng Kông (https://www.clubxiangqi.com/rules/asiarule.htm) có 104 hình, nhưng số hình lệch từ hình 41 và vài thế khác sách AXF | **Đề xuất (a)** dùng sách AXF 1996 (đã chép 107 ca); (b) tìm bản 2003 (tiếng Trung) rồi đối chiếu lại trước 3.5 |
| CH-Q46 | 10 ca có chuỗi nước in ra dừng trước khi thế cờ lặp lại (D13, D24, D25, D27, D61, D65, D78, D81, D100, D101); D65 có 5 nước sau không đọc được (không có quân khớp) | Sách chỉ in vài nước rồi "....". `axf.ts` xét chu kỳ khi thế lặp lại (design §4.4), nên với chuỗi in ra thì 10 ca này chưa đủ để kiểm kết luận | **Đề xuất (a)** test 3.5 kiểm nhãn từng nước (chiếu / đuổi / không) trên chuỗi in ra, còn kết luận thì nối thêm chu kỳ khi mẫu lặp rõ (ghi ca nối là "suy ra"), ca không rõ mẫu (D65, D61, D100, D101) chỉ kiểm nhãn; (b) chỉ kiểm nhãn cho cả 10 ca; (c) bỏ 10 ca khỏi test kết luận |
| CH-Q47 | Kết luận không có trong lời bình, hoặc lời bình nói ngược | D22, D39, D40 không có lời bình (kết luận lấy từ chữ của mục 15 / 19: "Red must change"); D46 / D47 dùng chung một lời bình "bên có Mã phải đổi" (D46 Mã của Đen → Đen thua, D47 Mã của Đỏ → Đỏ thua); D48 lời bình nói "perpetual check" nhưng chuỗi không có nước chiếu (xử hoà theo mục 22); D80 lời bình viết "This is illegal" nhưng xử hoà (mục 32 cho phép); D12 lời bình gọi C4=5 là chiếu nhưng trên thế đã chép C5=4 mới là chiếu; D51 / D52 "black chariot" rõ là "red chariot" | **Đề xuất (a)** giữ các kết luận đã ghi (theo chữ của mục luật khi lời bình thiếu hoặc mâu thuẫn); (b) bỏ các ca này khỏi test kết luận cho tới khi có bản 2003 |
| CH-Q48 | Thế cờ / nước đi đọc từ ảnh quét chưa chắc, và các chỗ sửa lỗi in | Đã sửa lỗi in khi chỉ có một cách hợp lệ (ghi ở `corrections`, vd. D4, D11, D13, D17, D24, D28, D87, D95, D99). Chỗ còn nghi: D8 chữ 车 ở góc a0 không có viền quân (đọc là Xe Đỏ); D40 chữ 卒 trên quân trắng (đọc là Tốt Đỏ); D71 chữ 兵 trên quân đen ở i7 (đọc là Tốt Đỏ); D76 Pháo ở h0 viền trắng nhưng chữ đi là nước của Đen (đọc là Pháo Đen); D78 chữ 象 trên quân trắng ở e2 (đọc là Tượng Đỏ); D93 Pháo trắng trong cung Đen; D99 Tướng Đen trên nền trắng; D52, D79, D85 dấu nước in mờ; D61 Mã Đen ăn Sĩ ở e1 rồi lui (hợp lệ nhưng lạ); D77 có hai cách sửa nước 9 đều hợp lệ; D95, D97, D98 chuỗi in lạ nhưng hợp lệ | **Đề xuất (a)** chấp nhận cách đọc đã ghi (mọi nước đều hợp lệ và thế lặp đúng như sách); (b) nhờ người đọc được bản tiếng Trung / bản 2003 rà lại các ca trong danh sách trước 3.5 |

Phát sinh khi làm việc 6.4 (chưa đánh số, chờ hỏi chủ sản phẩm):

- **Ngưỡng dung lượng phần cờ trong base** (`apps/game/scripts/check-app-size.mjs`, `BOARD_LIMIT_MB`). Design §12 chỉ ghi
  "thêm ngưỡng", không ghi số. Hiện tại: hai phông cờ chừng 0,65 MB (woff2 382 KB + woff dự phòng 291 KB + file cắt 4 KB).
  **Đề xuất** 2 MB (còn chỗ cho code luật + AI + dữ liệu cờ); đang đặt tạm 2 MB, vượt thì `app:size` báo lỗi.

## Thuật ngữ

- **Đảo cờ**: Đảo Cờ Vua (`chess`) hoặc Đảo Cờ Tướng (`xiangqi`), kiểu `BoardIsland` (CH-Q7).
- **FEN**: chuỗi mô tả một thế cờ (vị trí quân, lượt đi); cờ tướng dùng dạng FEN riêng (bàn 9 × 10).
- **Câu đố**: thế cờ có một lời giải ngắn (vd. chiếu hết 1 nước); đi sai thì quân về chỗ cũ.
- **Tập đi quân**: một / vài quân trên bàn (có thể là bàn nhỏ), đi để hái sao đặt sẵn.
- **Ván nhỏ**: màn 6 của vùng, một thế rút gọn đánh với máy (≤ 5 phút).
- **Ván tự do**: ván đầy đủ với máy ngoài bản đồ, chọn mức, không sao (CH-Q20).
- **Góc cờ**: trang cờ của Hạt, không bản đồ (CH-Q10).
- **Chiếu dai / đuổi dai**: chiếu / đuổi bắt liên tục làm lặp thế, bị cấm theo luật châu Á (CH-Q13).
- **Tên quân**: tên đọc của quân. Cờ vua: ngoại ngữ (English / 日本語). Cờ tướng: tên Việt + ngoại ngữ.

## Yêu cầu

### Yêu cầu 1 — Hai đảo cờ

**User story:** Là trẻ, tôi muốn có Đảo Cờ Vua và Đảo Cờ Tướng cạnh các đảo học khác, để học chơi cờ như học một môn.

1. Trang chủ hiện **một lưới 5 đảo** (3 đảo môn học + 2 đảo cờ) ở mọi nhóm có trang chủ (Mầm, Chồi, Cây) (CH-Q30).
2. Đảo cờ có bản đồ, 10 vùng một tầng, mỗi vùng 6 màn + màn trùm 7, mở khoá theo `released-level-ids.json` như đảo khác
   (CH-1, CH-Q9).
3. Mã vùng `chess-r<n>` / `xiangqi-r<n>`, mã màn `<vùng>-l<m>`; mã đã phát hành không đổi, không xoá.
4. Đảo cờ chỉ hiện khi có ít nhất một vùng `reviewed`; vùng `draft` chỉ hiện ở bản xem trước. Hai đảo phát hành cùng lúc
   (CH-Q28 (b)).
5. Đảo cờ miễn phí, đóng gói trong app, không vào gói nội dung tải về (CH-Q22).

### Yêu cầu 2 — Bài trong vùng

1. Thứ tự màn của mỗi vùng: 1 học (nhân vật dạy + Nhận mặt quân / đi thử) → 2–3 Tập đi quân → 4–5 Câu đố → 6 Ván nhỏ với máy
   → 7 màn trùm (CH-Q9 (a)). Kiểm nội dung báo lỗi nếu vùng sai khuôn này.
2. Chủ đề vùng theo thứ tự CH-Q9; mọi màn trên bản đồ là thế rút gọn chơi xong ≤ 5 phút (CH-Q20).
3. Bài đầu cho Hạt / Mầm dùng bàn nhỏ 4 × 4…6 × 6 với ô ≥ 80 px (CH-Q15).

### Yêu cầu 3 — Bốn trò và màn trùm

1. **Nhận mặt quân**: nghe tên quân → chạm đúng quân trong 2–4 quân.
2. **Tập đi quân**: chạm quân → ô đi được sáng lên (có hình chấm / vòng, không chỉ màu); đi để hái hết sao; chạm ô không đi
   được thì không tính sai.
3. **Câu đố**: tìm nước đúng; đi sai thì quân về chỗ cũ, nhân vật nhắc, thử lại; nước trả lời của đối phương do dữ liệu câu
   đố đi tự động. Cờ vua: bàn xoay để bên giải ở dưới, mọi nhóm (CH-Q36).
4. **Ván với máy**: thế đặt sẵn, máy theo mức của màn và nhóm tuổi; kết quả thắng / hoà / thua theo luật đầy đủ. Có nút
   **"Chịu thua"**, tính như thua; máy không bao giờ đề nghị hoà, không có xin hoà (CH-Q37).
5. **Màn trùm**: 3 câu đố của vùng + một thế cờ với Bóng Quên, 3 Đèn Pin; Hạt không có màn trùm (CH-Q11). Sao theo tổng nước
   sai ở 3 câu đố; thế cờ phải **thắng** mới xong màn, hoà / thua thì chơi lại riêng thế cờ (CH-Q41).

### Yêu cầu 4 — Luật cờ

1. Cờ vua theo luật FIDE: nhập thành, bắt tốt qua đường, phong cấp (mọi nhóm chọn quân bằng 4 hình lớn Hậu / Xe / Tượng / Mã, Tomo đọc tên, CH-Q38); hoà khi hết nước, lặp thế 3 lần,
   50 nước, thiếu quân (CH-Q13).
2. Cờ tướng: luật đi đầy đủ (cản mã, ngòi pháo, sông, cung, lộ mặt tướng); hết nước đi là thua; **luật châu Á (AXF) đầy đủ**
   cho lặp thế, chiếu dai, đuổi dai (CH-Q13). Người chơi phạm luật chiếu dai / đuổi dai thì **thua đúng luật AXF**
   ở mọi nhóm: app không chặn nước, Tomo giải thích sau ván (CH-Q40); máy không bao giờ đi nước phạm luật.
3. Không trần số nước ở mọi nhóm (CH-Q13).
4. Luật nằm ở module thuần, tách khỏi phần vẽ, có unit test (AGENTS.md mục 6); thư viện luật chỉ là chess.js và thư viện cờ
   tướng chép vào repo ở một commit cố định (giữ LICENSE, ghi commit, CH-Q33), không dùng mã GPL.

### Yêu cầu 5 — Máy đối thủ

1. AI tự viết (alpha-beta độ sâu nhỏ + bảng điểm vị trí), mức thấp cố ý sơ ý; chạy trong Web Worker, giao diện không đứng
   khi máy nghĩ (CH-Q12).
2. Mức theo nhóm: Mầm 1–2, Chồi 1–4, Cây 1–6; màn trên bản đồ đặt mức trong khoảng của nhóm.
3. Mỗi nước của máy ≤ 2 giây trên máy yếu; hết giờ thì đi nước tốt nhất đã tìm.
4. Cùng thế, cùng mức, cùng hạt giống ngẫu nhiên → cùng nước (để test).

### Yêu cầu 6 — Sao, gợi ý, đi lại, Đèn Năng Lượng

1. Ván: thắng 3 sao (đã dùng gợi ý / đi lại tính phí: 2 sao), hoà 1 sao, thua = chưa xong, chơi lại ngay (CH-Q18).
2. Thua 2 lần liên tiếp cùng màn: nhân vật mời hạ một mức máy; thắng ở mức hạ tối đa 1 sao và vẫn mở màn sau.
3. Câu đố, Tập đi quân, Nhận mặt quân: sao theo `starsByMistakes`.
4. Đèn Pin = gợi ý nước (tô quân nên đi, rồi ô nên tới), dùng thì tối đa 2 sao (CH-Q17).
5. Đi lại: Hạt / Mầm miễn phí, không ảnh hưởng sao; Chồi / Cây đi lại chỉ hạ trần 2 sao, **không trừ kho Đèn Pin** (CH-Q39).
6. Đèn Năng Lượng (Cây, khi bật): mỗi nước sai ở câu đố mất 1 đèn; thua ván (kể cả "Chịu thua", thua vì luật cấm) mất 1 đèn;
   chỉ ở màn của vùng. "Chịu thua" cũng tính vào "2 lần thua liên tiếp" (CH-Q37).
7. Không đồng hồ ở mọi nhóm (CH-Q19).
8. Đi lại chỉ có khi ván đang diễn ra; ván đã kết thúc (chiếu hết, thua vì luật cấm, chịu thua, hoà) thì không đi lại được,
   chỉ chơi lại từ đầu (CH-Q44).

### Yêu cầu 7 — Ván tự do

1. Mỗi đảo cờ (Mầm, Chồi, Cây) có "Ván tự do": ván đầy đủ, chọn mức trong khoảng của nhóm, không sao (CH-Q20). Cờ vua bé
   chọn Trắng / Đen (CH-Q36); cờ tướng luôn Đỏ. Có đi lại (miễn phí), không Đèn Pin (CH-Q42 câu 3).
2. Ván dở lưu trên máy (không đồng bộ); mở lại hỏi "Chơi tiếp?". Mức máy đã chọn lưu trên máy (CH-Q23).
3. Giới hạn giờ chơi của phụ huynh chặn giữa ván thì ván được lưu, mở lại chơi tiếp.
4. Ván tự do xong tính chuỗi ngày và Hạt Sáng (mã `chess-duel-free`, `xiangqi-duel-free`, CH-Q42 câu 1); ván kết thúc bằng
   "Chịu thua" chỉ ghi lượt khi bé đã đi ít nhất `FREE_GAME_RESIGN_MIN_MOVES` (10, lấy từ ví dụ trong câu hỏi, chỉnh được)
   nước (CH-Q43).

### Yêu cầu 8 — Hạt: góc cờ

1. Hạt có góc cờ riêng, không bản đồ, cạnh góc chữ cái; có cả cờ vua và cờ tướng (CH-Q10). Trang Hạt có **3 nút hình lớn** "Chữ cái", "Cờ vua", "Cờ tướng"; nút
   chưa có nội dung đã duyệt thì ẩn; không còn nút nào thì Hạt vào trang chủ thường (CH-Q35).
2. Nội dung góc cờ: Nhận mặt quân (nghe tên → chạm quân) và Tập đi quân trên bàn nhỏ; không câu đố, không ván, không màn
   trùm, không Đèn Pin, không quảng cáo, không đồng hồ.
3. Tên quân của Hạt luôn tiếng Anh (cờ vua) / tiếng Việt + tiếng Anh (cờ tướng) (CH-Q5).
4. Sao của góc cờ ghi vào `levels` như màn chữ cái.

### Yêu cầu 9 — Ngôn ngữ và giọng đọc

1. Mọi lời dạy, đề bài, gợi ý, "chiếu", kết quả bằng tiếng Việt, đọc thành tiếng (CH-4, CH-Q24).
2. Tên quân cờ vua đọc bằng ngoại ngữ theo cài đặt "Tên quân" (English / 日本語), mặc định theo CH-Q5; tên cờ tướng đọc
   tiếng Việt rồi ngoại ngữ ("Xe – Chariot").
3. Nước của máy: tiếng động (đi, ăn, chiếu); Hạt / Mầm nghe thêm câu ngắn "Máy đi <quân>".
4. Câu mới vào danh sách đọc; chủ sản phẩm duyệt lời trước khi tạo âm thanh.

### Yêu cầu 10 — Hệ thống chung

1. Màn cờ tính chuỗi ngày và Hạt Sáng (CH-Q8).
2. Việc "màn" của nhiệm vụ hôm nay được chọn màn cờ khi hồ sơ đã chơi ít nhất một màn của đảo cờ đó; không thẻ ôn cờ; không
   Từ của ngày, Thử thách tuần, kiểm tra vượt vùng cho đảo cờ.
3. Báo cáo phụ huynh có sao của hai đảo cờ (tính trên máy) (CH-Q26).
4. Nút "Chơi" / "Tiếp tục" của trang chủ mở đảo chơi gần nhất, kể cả đảo cờ; Từ của ngày, Thử thách tuần vẫn theo đảo ngôn ngữ
   gần nhất (CH-Q42 câu 2).
5. Mỗi đảo cờ có nhân vật mới (emoji tạm), đồ trang trí theo vùng (emoji), cảnh kết đảo bằng `IslandEndView` (CH-Q29). Tên,
   lời nhân vật, tên đồ là bản nháp chờ chủ sản phẩm duyệt.

### Yêu cầu 11 — Bàn cờ, hình, trợ năng

1. Bàn rộng hết chiều ngang ở điện thoại dọc (ngoại lệ UI-7); chạm quân rồi chạm ô, hoặc kéo thả (CH-Q15).
2. Quân cờ vua là ký hiệu Unicode vẽ bằng phông đóng gói; quân cờ tướng là chữ Hán bằng phông đóng gói, mọi nhóm (CH-Q14,
   CH-Q6). Ký hiệu cờ vua: phần `symbols` của Noto Sans Symbols 2 (OFL, 382 KB, precache, CH-Q34). Chữ Hán: bộ truyền
   thống Đỏ 帥 仕 相 俥 傌 炮 兵 / Đen 將 士 象 車 馬 砲 卒, phông là phần cắt của một phông CJK OFL kèm giấy phép (CH-Q32).
   Không phụ thuộc phông của máy.
3. Mỗi ô có nhãn đọc màn hình (vd. "Mã trắng ở c3", "Pháo đỏ ở hàng 3 cột 2"); đi được bằng phím mũi tên + Enter; ô sáng,
   nước vừa đi, ô bị chiếu có hình riêng chứ không chỉ màu; Đỏ / Đen (Trắng / Đen) khác cả viền (CH-Q27).
4. Bàn ở máy tính và điện thoại không tràn màn hình; vùng chạm ngoài bàn (nút) giữ UI-7.

### Yêu cầu 12 — Nội dung và nguồn

1. Câu đố cờ vua lọc từ kho Lichess (CC0) theo chủ đề vùng và độ khó; lời giải thích tiếng Việt do AI viết; ghi công Lichess
   ở màn Nguồn dữ liệu (CH-Q25).
2. Câu đố cờ tướng tự soạn; mọi lời giải được engine của ta kiểm (nước đúng duy nhất ở mỗi bước của người chơi).
3. Mọi thế cờ trong dữ liệu hợp lệ theo luật (kiểm khi test nội dung).
4. Bảng duyệt có sơ đồ bàn cờ + lời giải + lời giải thích; mọi nội dung mới `draft`, chủ sản phẩm duyệt theo lô rồi `release`.
5. Màn Nguồn dữ liệu ghi chess.js, thư viện cờ tướng (BSD-2), phông (OFL), Lichess (CC0).

### Yêu cầu 13 — Quảng cáo và dữ liệu trẻ em

1. Quảng cáo như đảo khác: Cây có toàn màn hình ở màn kết quả ("Màn tiếp") và banner ở bản đồ đảo cờ; Chồi / Cây có thưởng ở
   màn kết quả; Hạt / Mầm không có (CH-Q21).
2. Không bao giờ có quảng cáo khi đang chơi, kể cả khi máy đang nghĩ, giữa ván, và trong Ván tự do.
3. Không thu dữ liệu mới, không gửi dữ liệu ra ngoài (CH-Q26).

### Yêu cầu 14 — Không cần mạng, đồng bộ

1. Sau lần mở đầu, mọi phần đảo cờ (code luật, AI, Worker, phông, dữ liệu, âm thanh đã tải) chạy khi mất mạng.
2. Không tăng `PROGRESS_SCHEMA`; sao qua `levels`; khoá cài đặt `pieceLang` trong `settings` (CH-Q23); app cũ sửa cài đặt thì
   "Tên quân" về mặc định — chấp nhận (CH-Q31); máy chủ không đổi code.

### Yêu cầu phi chức năng

1. Thư viện thêm chỉ những thứ đã duyệt (chess.js; mã xiangqi.js chép vào repo, CH-Q33;
   `@fontsource/noto-sans-symbols-2`, CH-Q34; phần cắt phông CJK OFL, CH-Q32), giấy phép dùng
   được trong app đóng; không mã GPL.
2. File code bị đổi đạt 100% dòng (`pnpm coverage:changed`); lint, format, typecheck, build, test sạch, không cảnh báo.
3. E2E khổ điện thoại (390 × 844) và máy tính (1280 × 800), có ca mất mạng và ca quảng cáo.
4. AI đáp ≤ 2 giây mỗi nước ở mức cao nhất của nhóm khi đo trên máy yếu (giả lập CPU chậm 4× trong E2E).
