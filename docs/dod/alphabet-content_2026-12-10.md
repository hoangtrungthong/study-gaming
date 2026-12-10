# Dữ liệu chữ cái tiếng Anh (alphabet việc 1)

Ngày 2026-12-10, feature. Nguồn: spec `.kiro/specs/alphabet/` (AB-1, AB-Q2, AB-Q8, AB-Q9, AB-Q11; design §4, §5; tasks
việc 1 và 3.4). Nhánh `feat/alphabet-content` từ `feat/alphabet-age-group` (PR #33), một commit.

## Đã làm

- Kiểu dữ liệu (`types.ts`): 3 trò chữ cái `trace` / `find` / `picture` (`ALPHABET_GAMES`), `Level.letters`,
  `Level.letterCase`, `TraceChar` (kana `KanaStrokes` kế thừa), `AlphabetLetter`, `AlphabetFile`.
- File `packages/content/data/alphabet/en.json` (`status: draft`, vùng `en-r1`): 26 chữ theo bảng AB-Q8 (từ ví dụ,
  emoji, nghĩa tiếng Việt; X → fox), 52 màn `en-r1-abc1..52` = 13 nhóm 2 chữ × Tô Chữ / Tìm Chữ / Chữ và Hình, rồi 13
  màn Tìm Chữ chữ thường (`letterCase: lower`).
- `alphabet.ts`: `alphabetLevels`, `letterById`, `letterItemId` (`en-letter-<chữ>`). `regions.ts`: `alphabets`,
  `alphabetShown`, `alphabetHost` (file và vùng chứa đều hiện), `findPlayableLevel` tìm cả màn chữ cái, `gameAllowed`
  cho trò chữ cái chỉ ở đảo `en`.
- `progress/alphabet.ts`: trạng thái màn chữ cái (mở lần lượt, xem trước thì mở hết, tier theo vùng chứa),
  `nextAlphabetLevel`, `islandNext` theo nhóm tuổi (AB-Q9 (a)): Hạt chỉ màn chữ cái (đảo không có file thì không có
  "Chơi tiếp"), Mầm chưa chơi màn từ thì vào chữ cái, Chồi / Cây như cũ. Chưa nối vào giao diện (việc 5).
- `validate.ts`: `validateAlphabet` (đủ A–Z, chữ thường, từ ví dụ, emoji, nghĩa, id màn, trùng màn vùng, trò, letterCase,
  trùng chữ, chữ lạ, Tìm Chữ / Chữ và Hình đủ 2 chữ đã học); `validateRegions` báo lỗi khi màn của vùng dùng trò chữ cái.
- Tên trò tiếng Việt trong `gameNamesVi`: Tô Chữ, Tìm Chữ, Chữ và Hình.
- `App.vue`: màn có trò chưa có trong registry (trò chữ cái trước việc 4) không mở, kể cả bản xem trước.
- Mã màn chữ cái chỉ phát hành khi file được duyệt (`released.test.ts`). File đang `draft` nên người chơi chưa thấy gì.
- Tài liệu: design §4.1 (letterCase), §4.5 (chữ ký `validateAlphabet`); tasks 1, 1.1–1.4, 3.4 `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Tasks 1.1–1.4, 3.4 có code + test: `alphabet.test.ts`, `validate-alphabet.test.ts`, `progress/alphabet.test.ts`, `validate-mvp.test.ts`, `released.test.ts`. Nét chữ, ba trò, góc Hạt, giọng: việc 3, 4–7, PR sau |
| 2 | Test xanh | Đạt | content `32 file, 551 passed`; game `87 file, 869 passed` (loại 2 file chỉ hỏng trên Windows như `main`). Không thêm skip / todo |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs feat/alphabet-age-group`: 8 / 8 file 100% (`App.vue` 181/181, `validate.ts` 106/106…) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm typecheck` sạch; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | JSON chữ cái import tĩnh vào bundle, không tải mạng; E2E `offline.spec.ts` xanh |
| 4 | Song ngữ, giọng đọc | Đạt | Mỗi chữ có từ tiếng Anh + `meaningVi`. 3 tên trò mới nằm trong `gameNamesVi` nên vào `pnpm speech-list`; đang dùng giọng của máy, chạy lại `tools/tts` khi làm việc 6 (giọng chữ cái) |
| 5 | Nhóm tuổi | Đạt | `islandNext` có test cho Hạt / Mầm / Chồi / Cây (`progress/alphabet.test.ts`) |
| 6 | Nội dung bài học | Đạt | `validateAlphabet` sạch trên `en.json` (`alphabet.test.ts`); từ ví dụ tự soạn từ bảng AB-Q8; emoji hệ thống, không ảnh ngoài |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm quảng cáo / mua bán; `pnpm ads:check` "Đạt: 41 file" |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không dữ liệu cá nhân, không gọi dịch vụ ngoài; xem mục 14 |
| 9 | Cấu hình, build | Đạt | Không biến môi trường mới; `pnpm build` xanh (PWA, `sw.js`) |
| 10 | Chạy thật, E2E | Đạt | Không đổi giao diện người chơi thấy (file `draft`, chưa có trò); `CI=1 pnpm exec playwright test`: `114 passed, 8 skipped` (4.7m), khổ máy tính + điện thoại, gồm `draft-preview.spec.ts` |
| 11 | Tài liệu | Đạt | design §4.1, §4.5; `tasks.md` |
| 12 | Self review | Đạt | Đọc lại diff, tự sửa 3 chỗ: thông báo X "phải chứa x", cờ `l.upper ?? ''` khi file hỏng, bỏ ép kiểu ở `released.test.ts` |
| 13 | Review + phản biện | Đạt | 1 vòng, không Critical / High; 2 Medium, 5 Low đã sửa (bảng dưới) |
| 14 | Bảo mật | Đạt | Lượt riêng: 0 finding (id màn so khớp bằng `===` trên dữ liệu đóng gói, không tra key theo id người gọi; không gọi mạng, không log) |
| 15 | CI xanh | Chưa đạt | Chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 (đúng sai, test) | `feat/alphabet-age-group` + thay đổi chưa commit | 0 | 0 | 2 | 5 | 0 |
| 1 (bảo mật) | như trên | 0 | 0 | 0 | 0 | 0 |

Đã sửa: bản xem trước bấm màn chữ cái không có trò thì không mở (`App.vue`); `alphabetHost` dùng chung cho
`findPlayableLevel` và `alphabetStates` (vùng chứa draft / thiếu thì không màn nào); Hạt ở đảo không có file chữ cái trả
`null`; `file: null` thay `undefined` làm dấu "không có file"; thông báo X, trùng chữ, chữ lạ không tính là đã học; nhận
bản xem trước khi `status` thiếu; tier theo vùng chứa.

## Còn lại

- Chạy lại `tools/tts` cho 3 tên trò mới khi làm việc 6.
- PR xếp chồng: gộp PR #33 trước, rồi đổi base PR này sang `main` trước khi gộp.
