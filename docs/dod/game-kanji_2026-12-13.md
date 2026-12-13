# J3 Ghép Bộ Kanji `kanji` (phase-2 việc 14.7)

- **Ngày:** 2026-12-13.
- **Loại:** feature (trò mới + loại nội dung mới).
- **Nguồn:** spec `phase-2`, việc 14.7 (P2-B, design §4.2 dòng J3, §4.3 `KanjiPart` / `Level.kanjiSet`; P2-Q16 (a) tự soạn bảng
  ghép); kịch bản `docs/game-design.md` mục 5, J3.
- **Nhánh:** `feat/game-kanji`, cắt từ `origin/main` 372e57a. Chưa commit.

## Đã làm

- Dữ liệu `packages/content/data/kanji-parts/ja.json` (`status: 'draft'`, AI soạn): 21 kanji N5 ghép rõ (休 本 東 校 男 時 間 聞
  話 語 読 何 食 国 外 名 書 見 大 天 百), mỗi chữ có bộ phận (2–3), âm Hán Việt, nghĩa, emoji, âm On (カタカナ), âm Kun (ひらがな,
  bỏ khi chữ ít dùng một mình), câu dễ nhớ, `itemId` khi bộ từ có thẻ viết đúng chữ đó; 26 tên bộ phận (Hán Việt + nghĩa).
- `packages/content/src/kanjiParts.ts`: `N5_KANJI` (79 kanji Waller), `levelKanji` (file `draft` thì rỗng, trừ xem trước),
  lời đọc (`kanjiPromptSegments`, `kanjiSolvedSegments`, `kanjiPartSegment`, `kanjiSpeech`), `validateKanjiParts` (chữ thuộc N5,
  2–3 bộ phận có tên, Hán Việt in hoa, On / Kun đúng bảng chữ, `itemId` cùng Hán Việt với thẻ), `validateKanjiLevels` (chữ có
  trong bảng; vùng đã duyệt không có màn `kanji` khi bảng còn `draft`).
- Đăng ký: `GameKind` `'kanji'`, `Level.kanjiSet`, `gameNamesVi.kanji`, `gameAllowed` (chỉ ja), dòng `kanji` ở `LEVEL_CONTENT`,
  `mergeLevels` gộp `kanjiSet` (Chơi tự do), `phrases.kanjiIntro`, `ExtraSpeech.kanji` + `export-speech-list.ts`, `playerEmoji`
  lấy emoji của bảng khi đã duyệt, `registry.ts` (icon 🈴), `release` chặn lô có màn `kanji` khi bảng còn `draft`, bảng duyệt có
  bảng "ghép kanji" (phép ghép, On / Kun, Hán Việt, câu dễ nhớ).
- Luật `apps/game/src/games/kanji/KanjiGame.ts`: mỗi lượt một chữ; ô = bộ phận của chữ + ô nhiễu (bộ phận của chữ khác trong màn
  trước, rồi bộ phận khác của bảng ghép; không trùng bộ phận của chữ). Chạm theo thứ tự nào cũng được; chạm ô nhiễu là sai (ô bị
  loại, một lỗi). Đèn Pin loại một ô nhiễu. `firstTry` / `wrong` là chữ kanji.
- Màn `KanjiView.vue`: emoji, âm Hán Việt, nghĩa (ẩn khi tắt tiếng Việt), phép ghép "[ ] + [ ] = 休", ô bộ phận (`AnswerTile`, có
  tên Hán Việt nhỏ). Đề: "Ghép chữ Hưu." + nghĩa. Đúng một bộ phận: Tomo đọc "Mộc, cây.". Ghép xong: "Nhân với Mộc thành Hưu.",
  On, Kun, câu dễ nhớ, rồi sang chữ sau. Bảng ghép `draft` hoặc màn không có chữ thì về lại, không ghi sao.
- `KANJI_CONFIG` (đề xuất): Mầm 3 chữ, 1 ô nhiễu, thấy chữ mờ; Chồi 4 chữ, 2 ô nhiễu, thấy chữ; Cây 5 chữ, 3 ô nhiễu, không thấy
  chữ (dấu ?) tới khi ghép xong. Hạt chỉ để đủ kiểu. Không đếm giờ ở nhóm nào.
- Tài liệu: `docs/content-authoring.md` mục 9b, `docs/feature-checklist.md` J3, `docs/ai/00-overview.md` (16 trò, dòng J3), tasks
  14.7 `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §4.2 J3, §4.3 (kanji thuộc 79 N5, `parts` không rỗng, có `hanViet`): `kanjiParts.test.ts`, `KanjiGame.test.ts` (seededRng: ô đủ bộ phận, nhiễu không trùng, ưu tiên bộ phận của màn, 木 + 木, Đèn Pin, firstTry / wrong) |
| 2 | Test xanh | Đạt | `packages/content`: 748 passed. `tools/content-sources`: 157 / 158 (đỏ `decompress.test.ts` bzip2, lỗi môi trường đã biết). `apps/game`: 1256 passed (119 file). Không thêm skip / todo |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: `KanjiGame.ts` 44/44, `KanjiView.vue` 57/57, `kanjiParts.ts` 41/41, `ageConfig.ts` 16/16, `registry.ts` 21/21, `emoji.ts` 24/24, `regions.ts` 48/48, `speech.ts` 47/47, `validate.ts` 124/124, `types.ts` 6/6, `phrases.ts` 2/2, `release.ts` 28/28, `reviewSheet.ts` 57/57 |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` Done 5 gói; `pnpm format:check` sạch (sau `pnpm format`) |
| 3 | Chơi không cần mạng | Đạt một phần | Bảng ghép đóng gói trong `@study/content`. Emoji của bảng chưa có SVG đóng gói: chỉ cần khi bảng được duyệt (`playerEmoji` thêm vào lúc đó, test báo thiếu file → `pnpm twemoji`). Bộ phận hiếm (囗 儿 卜 聿) hiển thị bằng phông M PLUS Rounded 1c; chưa xem ảnh chụp |
| 4 | Song ngữ, giọng đọc | Chưa đạt | Mọi lời mới vào `collectSpeech` qua `kanjiSpeech()` (test `kanjiParts.test.ts`); chưa chạy `pnpm speech-list` + `tools/tts`, nên đang dùng giọng của máy |
| 5 | Nhóm tuổi | Đạt | `KANJI_CONFIG` bốn nhóm; test Mầm / Chồi / Cây trong `KanjiView.test.ts`, bảng thật đủ chữ và bộ phận cho mọi nhóm (`KanjiGame.test.ts`) |
| 6 | Nội dung bài học | Chưa đạt | 21 chữ `draft`, chờ chủ sản phẩm duyệt; người chơi không thấy, `release` chặn |
| 7 | Quảng cáo, mua bán | Không đổi | Trò không có quảng cáo; chưa chạy `pnpm build` + `pnpm ads:check` |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Không gửi gì ra ngoài; kết quả chỉ có chữ kanji |
| 9 | Cấu hình, build | Chưa chạy | Không biến mới; chưa chạy `pnpm build` (RAM máy hạn chế, để CI) |
| 10 | Chạy thật, E2E | Chưa đạt | Chưa có màn `kanji` trong dữ liệu vùng, bảng còn `draft`: chưa có lối vào ở bản thường để viết E2E / chụp ảnh (làm ở 14.8 / P2-Q23) |
| 11 | Tài liệu | Đạt | `docs/content-authoring.md` 9b, `docs/feature-checklist.md` J3, `docs/ai/00-overview.md`, tasks 14.7 |
| 12 | Self review | Đạt | Sửa 2 test đỏ lần đầu (thứ tự lỗi kiểm, tên bộ phận thừa ở mẫu nhỏ) |
| 13 | Review + phản biện | Chưa đạt | Chờ review của người tạo PR |
| 14 | Bảo mật | Không đổi | Không đầu vào mới từ người dùng |
| 15 | CI xanh | Chưa đạt | Chưa push |

## Còn lại

- Chủ sản phẩm duyệt `data/kanji-parts/ja.json` (đổi `status` sang `reviewed`), rồi `pnpm twemoji`, `pnpm speech-list` + `tools/tts`.
- Đưa màn `kanji` vào vùng draft (việc 14.8), E2E + ảnh chụp khi có lối vào.

## Cần chủ sản phẩm quyết

1. Ví dụ của P2-Q16 (木 + 木 = 林, 日 + 月 = 明) không thuộc 79 kanji N5, trong khi design §4.3 yêu cầu "kanji thuộc 79 kanji N5".
   Bản này theo design (21 chữ N5). Có cho thêm chữ ngoài N5 ghép rất rõ (林, 森, 明, 好…) không?
2. Bảng 21 chữ (AI soạn): duyệt phép ghép, Hán Việt, câu dễ nhớ. Một số phép ghép là cách nhớ, không phải phân tách chuẩn (食 =
   人 + 良, 大 = 一 + 人, 語 = 言 + 五 + 口); 人 viết 人 thay cho 亻.
3. Luật theo tuổi (đề xuất): số chữ, số ô nhiễu, Cây không thấy chữ trước. Mầm có nên chơi trò này không (kanji cho 5–8 tuổi)?
4. Đọc âm On / Kun bằng giọng Nhật sau khi ghép xong: giữ cả hai hay chỉ một?
5. Chưa vùng nào có màn `kanji` nên trò chưa hiện ở Chơi tự do (như `blank`). Đặt vào vùng nào (ý: vùng có các chữ đó ở việc
   14.8)?
