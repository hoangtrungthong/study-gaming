# Nét chữ cái để tô (alphabet việc 3)

Ngày 2026-12-10, feature. Nguồn: spec `.kiro/specs/alphabet/` (AB-3, AB-Q11; design §6; tasks 3.1–3.3). Nhánh
`feat/alphabet-strokes` từ `feat/alphabet-content-main` (PR #35), một commit.

## Đã làm

- Tách phần đọc SVG chung (M / L / C / S → đường gấp khúc, thứ tự nét, làm tròn) từ `kanjivg.ts` sang `svgStrokes.ts`;
  `kanjivg.ts` xuất lại tên cũ. `pnpm kana-strokes` sinh lại `kana-strokes.json` giống từng byte.
- 52 SVG tự vẽ ở `packages/content/art/letters/` (A–Z, a–z) theo AB-Q11: chữ in khớp Andika (`a`, `g` một tầng, `l` có
  đuôi), trên xuống, trái sang phải, `b h m n p r u` một nét, chấm của `i`, `j` vẽ sau thân.
- `letterStrokes.ts`: `letterFromSvg`, `buildLetterList`, `formatLetterFile`, `loadLetterStrokes` (nạp lazy),
  `findLetterStrokes`, `DOT_MAX`, `isDotStroke`, `strokeLength`. Lệnh `pnpm letter-strokes` sinh
  `data/letter-strokes.json` (bỏ qua prettier như file kana).
- `validateLetterStrokes`: đủ 52 hình theo thứ tự, nét ≥ 2 điểm, trong khung, nét chấm chỉ ở `i`, `j` và hai chữ đó phải
  có chấm.
- `strokeMatch.ts` (dùng chung với Vẽ Kana): nét chấm nhận một lần chạm hoặc nét ngắn nằm trong `DOT_ZONE` = 10 quanh
  tâm chấm; nét khép kín vẽ ngược chiều báo "hướng" thay vì "hình dạng".
- Tài liệu: `docs/content-authoring.md` mục 9a, `AGENTS.md` (lệnh), design §6.3, tasks 3, 3.1–3.3 `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 3.1: `letterStrokes.test.ts` (2 SVG mẫu + 52 SVG thật, file sinh ra khớp file đã ghi), `kanjivg.test.ts` giữ nguyên; 3.2: `strokeMatch.test.ts` (chạm đúng / lệch, tô lại đầu thân, nét khép kín), mọi nét kana dài hơn `DOT_MAX`; 3.3: 52 SVG + JSON. Tô thử trong trò khi có Tô Chữ (việc 4) |
| 2 | Test xanh | Đạt | content `33 file, 560 passed`; game `874 passed`. Không thêm skip / todo |
| 2a | Độ phủ 100% file bị đổi | Đạt | `coverage-changed feat/alphabet-content-main`: 6 / 6 file 100% (`strokeMatch.ts`, `svgStrokes.ts`, `letterStrokes.ts`, `kanjivg.ts`, `validate.ts`, `index.ts`) |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm typecheck`, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | `letter-strokes.json` nằm trong bundle (import động, chunk JS được precache khi có trò dùng); chưa có trò gọi nên precache không đổi (311 mục) |
| 4 | Song ngữ, giọng đọc | Không đổi | Không câu đọc mới |
| 5 | Nhóm tuổi | Đạt | Vùng chấm cố định, không theo ngưỡng nhóm tuổi; test với ngưỡng Mầm và Chồi |
| 6 | Nội dung bài học | Đạt | `validateLetterStrokes` sạch; nét tự vẽ, không chép đường viền phông (bộ đọc không nhận lệnh `Z` của đường viền), `credits.json` không đổi |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm; `pnpm ads:check` "Đạt: 41 file" |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không dữ liệu cá nhân, không gọi mạng; xem mục 14 |
| 9 | Cấu hình, build | Đạt | Lệnh mới `pnpm letter-strokes` ghi ở `AGENTS.md`; `pnpm build` xanh |
| 10 | Chạy thật, E2E | Đạt | Không đổi giao diện; `CI=1 pnpm exec playwright test` (Vẽ Kana dùng chung `strokeMatch`): `114 passed, 8 skipped` (4.8m), gồm Vẽ Kana và offline |
| 11 | Tài liệu | Đạt | content-authoring 9a, AGENTS.md, design §6.3, tasks |
| 12 | Self review | Đạt | Tự sửa 2 chỗ: B tách 3 nét (bỏ đoạn đi lại giữa hai bụng), tên dòng bảng AGENTS.md ngắn lại để không định dạng lại cả bảng; ảnh 52 hình tự kiểm |
| 13 | Review + phản biện | Đạt | 1 vòng, không Critical / High; 1 Medium, 2 Low đã sửa (bảng dưới) |
| 14 | Bảo mật | Đạt | Lượt riêng: 0 finding; 1 ghi chú (số rất lớn trong SVG làm script build lỗi, chỉ ở SVG trong repo, không khai thác được) |
| 15 | CI xanh | Chưa đạt | Chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 (đúng sai, test, thiết kế) | `feat/alphabet-content-main` + chưa commit | 0 | 0 | 1 | 4 | 0 |
| 1 (bảo mật) | như trên | 0 | 0 | 0 | 0 | 0 |

Đã sửa: chấm nhận cả nét tô lại đầu thân i / j (ngưỡng lớn theo nhóm tuổi) → vùng chấm cố định 10, mọi điểm phải trong
vùng; O / o vẽ ngược chiều báo "hình dạng" → báo "hướng"; thêm test hai trường hợp đó. Không sửa: chữ một nét (b, h…) bé
nhấc tay giữa chừng nhận lý do "hướng" (lời nhắc chung "vẽ lại nét" vẫn đúng); `n`, `m` dừng giữa thân vẫn qua ở ngưỡng
Hạt / Mầm (dễ cho trẻ nhỏ, chỉnh khi thử với trẻ).

## Còn lại

- Việc 4: bảng tô phải gửi một lần chạm (không kéo) thành nét một điểm, để chấm i / j tô được; thêm test ở màn.
- Tô thử 52 chữ trong trò (`VITE_SHOW_DRAFTS=1 pnpm dev`) khi có Tô Chữ.
