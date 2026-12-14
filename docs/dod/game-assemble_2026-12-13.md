# I4 Phòng Lắp Máy `assemble` (phase-2 việc 14.2)

- **Ngày:** 2026-12-13.
- **Loại:** feature (trò mới + loại nội dung mới).
- **Nguồn:** spec `phase-2`, việc 14.2 (P2-B, design §4.2 dòng I4, §4.3 `AssemblyBoard`; P2-Q17 (a): I4 có nội dung ở tầng
  `kids`); kịch bản `docs/game-design.md` mục 5, I4 ("Kéo linh kiện vào đúng chỗ trong máy tính", chủ đề phần cứng).
- **Nhánh:** `feat/game-assemble`, cắt từ `origin/main` 372e57a. Chưa commit.

## Đã làm

- Nội dung: `packages/content/data/assembly/it.json` (`status: 'draft'`, AI soạn, chờ chủ sản phẩm duyệt), 4 hình máy:
  "Máy tính để bàn" (màn hình, thân máy, loa, bàn phím, chuột, máy in), "Bên trong thân máy" (CPU, RAM, ổ đĩa), "Máy tính xách
  tay" (camera, màn hình, bàn phím, loa, pin, bộ sạc), "Góc học trực tuyến" (camera, màn hình, micrô, tai nghe, bàn phím, chuột).
  Mọi ô trỏ tới thẻ IT có sẵn (`it-screen`, `it-cpu`…), không thêm thẻ mới.
- Kiểu + kiểm (`packages/content`): `AssemblySlot`, `AssemblyBoard`, `AssemblyFile`, `Level.board`; `src/assembly.ts`
  (`assemblies`, `ASSEMBLY_SLOT`, `assemblyShown`, `levelBoard`: file `draft` chỉ mở ở bản xem trước). `validateAssembly`: mã
  `it-asm-…` không trùng, có tên / emoji, ≥ 3 ô, thẻ có thật và không lặp trong một máy, ô trong khung và không chồng ô khác.
  `validateRegions` (khi truyền `assembly`): hình máy có thật, vùng đã duyệt không dùng file còn `draft`. `LEVEL_CONTENT.assemble`
  cần `board`; `gameAllowed`: chỉ IT; Chơi tự do / màn gộp lấy hình máy của màn đầu. Lệnh `release` truyền file hình máy vào bước
  kiểm; bảng duyệt có loại "hình máy" (`LEVEL_REVIEW_ROWS`).
- Luật `apps/game/src/games/assemble/AssembleGame.ts`: trống ngẫu nhiên `parts` ô, còn lại lắp sẵn; khay = linh kiện của ô trống +
  nhiễu lấy từ linh kiện của máy khác cùng file (không trùng thẻ / emoji / chữ với linh kiện của máy). Lắp sai tính lỗi, linh kiện
  về khay; Đèn Pin lắp hộ một ô (`hinted`, không lỗi, không vào `firstTry`). `firstTry` / `wrong` là id thẻ.
- Màn `AssembleView.vue`: khung 4 : 3 có ô đặt theo %, khay linh kiện. Kéo bằng `useDrag` (Pointer Events) **hoặc** chạm linh kiện
  rồi chạm ô; bàn phím: Enter / Space trên linh kiện rồi trên ô. Lời đọc: mở màn "Kéo từng linh kiện…" + tên máy; chạm linh kiện
  đọc từ + nghĩa; chạm ô trống chưa chọn chỉ đọc nghĩa (không lộ từ); lắp sai "Linh kiện này không lắp ở chỗ đó…"; lắp đúng đọc từ +
  `explainVi` của thẻ; xong máy "Giỏi quá!…". Màn không có hình máy (file `draft`, mã sai) thì về lại, không ghi sao.
- Đăng ký: `GameKind` `'assemble'`, `gameNamesVi.assemble`, `registry.ts` (🔧), `ASSEMBLE_CONFIG`, `phrases.assembleIntro` /
  `assembleWrong`, `collectSpeech` gom tên máy (`ExtraSpeech.assembly`, `export-speech-list.ts` gom cả file `draft`).
- Luật theo tuổi (`ASSEMBLE_CONFIG`, số là đề xuất): Mầm lắp 3, ô trống có hình mờ của linh kiện, không nhiễu; Chồi lắp 5, ô trống
  ghi nghĩa tiếng Việt, 1 nhiễu; Cây lắp hết (tối đa 6), linh kiện chỉ có chữ, ô ghi nghĩa, 2 nhiễu. Ẩn tiếng Việt thì ô dùng hình
  mờ. Hạt chỉ để đủ kiểu (không vào bản đồ). Không đếm giờ.
- Tài liệu: `docs/feature-checklist.md` dòng I4, `docs/ai/00-overview.md` (16 trò, dòng I4), `docs/content-authoring.md` mục 8b,
  tasks 14.2 `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §4.2 I4 ("ô trên hình máy → id `LearnItem` linh kiện", "Kéo linh kiện vào ô"), §4.3 `AssemblyBoard { id, slots: { itemId, x, y }[] }` (thêm `titleVi`, `emoji`). Việc 14 mỗi trò: kiểu + kiểm `validate.ts` có test lỗi bằng file mẫu nhỏ (`assembly.test.ts`), luật + test `seededRng` (`AssembleGame.test.ts`), màn + test lời đọc / `finish` (`AssembleView.test.ts`), `gameNamesVi`, `gameAllowed`, cấu hình tuổi, âm thanh mới qua `collectSpeech` |
| 2 | Test xanh | Đạt | Xem "Kiểm" bên dưới |
| 2a | Độ phủ 100% file bị đổi | Đạt | Xem "Kiểm" bên dưới |
| 2b | Lint, typecheck | Đạt | Xem "Kiểm" bên dưới |
| 3 | Chơi không cần mạng | Đạt | File hình máy import tĩnh vào `@study/content` (vào bundle); không thêm loại file tải về. Emoji ô dùng `EmojiIcon` (thiếu SVG thì hiện emoji của máy). Chưa chạy E2E offline (trò chưa có lối vào) |
| 4 | Song ngữ, giọng đọc | Chưa đạt | Câu mới (`assembleIntro`, `assembleWrong`), tên trò, tên 4 máy có trong `collectSpeech` (test `speech-mvp.test.ts`); tên / nghĩa / giải thích linh kiện là thẻ có sẵn. Chưa chạy `tools/tts`: câu mới đang dùng giọng của máy. Nghĩa dùng `translationSegment` (ẩn tiếng Việt thì bỏ) |
| 5 | Nhóm tuổi | Đạt | `ASSEMBLE_CONFIG` bốn nhóm; test Mầm / Chồi / Cây ở màn và luật, mọi hình máy thật chơi hết được ở cả ba nhóm |
| 6 | Nội dung bài học | Chưa đạt | File `draft`, AI soạn, chờ chủ sản phẩm duyệt; chưa có màn `assemble` trong dữ liệu vùng (không sửa vùng đã duyệt) |
| 7 | Quảng cáo, mua bán | Không đổi | Trò không có quảng cáo |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Không gửi gì ra ngoài; kết quả chỉ có id thẻ |
| 9 | Cấu hình, build | Đạt | Không biến môi trường mới, không thư viện mới |
| 10 | Chạy thật, E2E | Chưa đạt | Chưa có màn `assemble` trong vùng và Chơi tự do ẩn trò (B-4): chưa có lối vào để viết E2E / chụp ảnh. Làm khi có màn (14.8 / P2-Q23) |
| 11 | Tài liệu | Đạt | `feature-checklist.md`, `docs/ai/00-overview.md`, `content-authoring.md` mục 8b, tasks 14.2 |
| 12 | Self review | Đạt | Sửa: ô trống chưa chọn chỉ đọc nghĩa (lúc đầu đọc cả từ, lộ đáp án); lời khen cuối nối sau lời giải thích (không cắt nhau); tiêu đề máy là `p` (tránh hai `h2`) |
| 13 | Review + phản biện | Chưa làm | Để agent cha review trước khi commit |
| 14 | Bảo mật | Không đổi | Không có đầu vào người dùng mới ngoài chạm / kéo |
| 15 | CI xanh | Chưa đạt | Chờ CI (chưa push) |

## Kiểm

Chạy trong Docker (`verify.sh`, `--maxWorkers=1`):

- `pnpm lint` sạch; `pnpm -r typecheck` Done 5 gói; `pnpm format:check` sạch (sau `prettier --write` hai file test).
- `packages/content`: 746 passed (38 file).
- `tools/content-sources`: 155 passed, 1 failed `decompress.test.ts` (bzip2 không có trong container, lỗi môi trường đã biết,
  không liên quan).
- `apps/game`: 1257 passed (119 file).
- `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%".

## Còn lại

- Chủ sản phẩm duyệt `data/assembly/it.json` (đổi `status` sang `reviewed`), rồi `pnpm speech-list` + `tools/tts` cho câu mới.
- Đưa màn `assemble` vào vùng IT (việc 14.8, P2-Q23), khi đó viết E2E + ảnh chụp điện thoại / máy tính.
- Thẻ `it-computer-case`, `it-drive` hiện chỉ nằm ở vùng `draft` (`it-r3`, `it-r4`): bản phát hành bỏ hai ô này khỏi máy (luật
  `playableDeck`) tới khi vùng đó được duyệt; SVG emoji 🗳️ 💽 chưa đóng gói (`pnpm twemoji` khi duyệt).

## Cần chủ sản phẩm quyết

1. Duyệt 4 hình máy (linh kiện, vị trí ô, tên máy). Có cần thêm linh kiện chưa có thẻ (quạt, bộ nguồn, bo mạch chủ) không? Nếu
   có thì phải thêm thẻ IT mới (emoji + âm thanh + SVG emoji).
2. Màn `assemble` đặt ở vùng nào: đề xuất `it-r1` "Xưởng Lắp Ráp" (đã duyệt, có gần đủ thẻ) nhưng đổi vùng đã duyệt phải theo luật
   "không đổi mã màn đã phát hành"; hay chỉ đưa vào vùng `draft` qua `build-tiers` (14.8)?
3. Trước khi có màn vùng, có cho trò hiện ở Chơi tự do (dùng cả file hình máy) không? Hiện ẩn (B-4).
4. Số linh kiện / nhiễu theo tuổi (Mầm 3, Chồi 5 + 1 nhiễu, Cây 6 + 2 nhiễu, chỉ chữ) và gợi ý ở ô (Mầm hình mờ, Chồi / Cây nghĩa
   tiếng Việt): đề xuất, chỉnh sau khi chơi thử.
5. Hình máy hiện chỉ là khung màu + emoji; có cần hoạ sĩ vẽ hình máy thật (giấy phép thương mại) không?
