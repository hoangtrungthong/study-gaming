# Nhà của Tomo — dữ liệu đồ trang trí (phase-2 việc 19.1)

Ngày 2026-12-13 (chạy kiểm 2026-12-14). Feature (nền dữ liệu, chưa có màn hình). Spec `phase-2` design §7.1, P2-Q24…P2-Q28,
D-1; việc 19.1 trong `.kiro/specs/phase-2/tasks.md`. Nhánh `feat/tomo-house-data` từ `origin/main` (`6064ec0`). Chưa commit
(`git log --oneline origin/main..HEAD` rỗng), mọi thay đổi còn trong cây làm việc.

## Đã làm

1. **`packages/content/data/decor.json`.** 7 ô cố định (`ceiling`, `wall-left`, `window`, `wall-right`, `shelf`, `table`,
   `floor`; P2-Q26 "6–9 ô", tên theo danh sách ở design §7.1) và 45 đồ: 3 đồ (`region`, `boss`, `bonus`; D-1) cho mỗi vùng
   `en/ja/it-r1…r5` (15 vùng của giai đoạn 2, P2-Q21). Mã đồ `<vùng>-<nguồn>`, emoji Twemoji tạm (P2-Q27), tên tiếng Việt,
   ô bày được. Emoji là **bản nháp** theo chủ đề vùng, chờ chủ sản phẩm duyệt.
2. **Kiểu** (`src/types.ts`): `DECOR_SOURCES`, `DecorSource`, `DecorSlot`, `DecorItem`, `DecorFile`.
3. **`validateDecor`** (`src/validate.ts`): 6–9 ô, mã ô slug không trùng (không trùng được `updatedAt` / `updatedBy`), tên ô;
   mã đồ `<vùng>-<nguồn>` không trùng, vùng có thật, nguồn hợp lệ, emoji không trùng (không kể U+FE0F), tên, ô có thật,
   `art` không rỗng; vùng có đồ thì đủ ba nguồn; ô nào cũng có đồ. File thật được kiểm trong `src/validate-decor.test.ts`
   (hợp lệ; đúng 45 đồ cho đúng 15 vùng).
4. **`src/progress/decor.ts`:**
   - `ownedDecor(doc)`: đồ suy từ gói, không lưu "đã có" (design §7.1): `region` khi xong 6 màn thường đầu của vùng (màn
     trùm không tính; nội dung nối thêm màn vào cuối vùng không lấy lại đồ), `boss` khi có `levels['<vùng>-l7']` (không phụ
     thuộc code màn trùm đang ở PR khác), `bonus` khi có trong `decor.bonus`.
   - `placeDecor(doc, slot, itemId | null, edit)`: bày / cất đồ đã có vào đúng ô, ghi dấu sửa cho cả phòng (gộp "sửa sau
     cùng" cả khối); ô lạ, đồ lạ, sai ô, chưa có, không đổi gì thì trả lại đúng `doc`; chỉ chép các ô có thật (khoá lạ của
     gói không đi theo).
   - `placedDecor(doc)`: đồ đang bày hợp lệ của từng ô (cho màn 19.2). `regionDecor(regionId)`: ba đồ của vùng.
   - `grantBonusDecor(doc, itemId, at)`: ghi đồ thưởng vào `decor.bonus` (đã có thì giữ lúc nhận cũ), chỉ nhận đồ `bonus`.
     Việc 19.2 gọi cho Mầm khi xong vùng (D-1), việc 19.3 gọi khi xem quảng cáo / đã mua.
5. **Gói tiến độ, máy chủ: không đổi.** Gói `schema: 4` (việc 1) đã khai báo `decor` (`progress/types.ts`), `migrateProgress`
   đã đọc (`readDecor`), `mergeProgress` đã gộp (`bonus` hợp giữ lúc sớm hơn, `room` sửa sau cùng). Không nâng `schema`,
   không đổi `apps/server`.
6. **Tài liệu.** `docs/content-authoring.md` mục 9f (mới), `docs/ai/00-overview.md`, `docs/feature-checklist.md`, `tasks.md`
   19.1 `[x]`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Việc 19.1: `decor.json` + `validateDecor`; `ownedDecor`, `placeDecor`. Test `decor.test.ts`: đồ suy từ `levels` (vùng, trùm, thưởng), gộp mọi cặp gói không mất đồ, bày đồ đổi ô, phòng gộp sửa sau cùng. D-1: 3 đồ / vùng, 45 đồ |
| 2 | Test xanh | Đạt | Trong Docker (`--maxWorkers=1`): content `765 passed`; game `119 files, 1261 passed`; content-sources `155 passed, 1 failed` (`decompress.test.ts` bzip2: thiếu `bzip2` trong ảnh Docker, lỗi môi trường có từ trước, không liên quan). Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" (`decor.ts`, `validate.ts`, `types.ts`, `index.ts`) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` 5 gói xanh; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Dữ liệu là JSON trong gói `@study/content` (vào bản build như `regions`). Chưa có màn; SVG Twemoji của đồ thêm ở 19.2 |
| 4 | Song ngữ, giọng đọc | Không đổi | Chưa có lời đọc mới; `nameVi` của đồ vào `pnpm speech-list` ở 19.2 (màn hiện đồ) |
| 5 | Nhóm tuổi | Không đổi | Luật tuổi (Hạt không có Nhà, Mầm nhận đồ thưởng luôn) nằm ở màn / thưởng (19.2, 19.3); 19.1 chỉ có `grantBonusDecor` |
| 6 | Nội dung bài học | Đạt | Không đổi bài học. `decor.json` kiểm bằng `validateDecor` (xanh); emoji Twemoji CC-BY đã ghi công |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng `ads/`, `billing/` |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không dữ liệu cá nhân, không log. Gói từ máy khác qua `migrateProgress` (bỏ `__proto__`, chỉ giữ chuỗi); `decor.ts` chỉ tra theo mã trong `decor.json`, dùng `Object.hasOwn` cho phòng |
| 9 | Cấu hình, build | Không đổi | Không biến mới, không file tĩnh mới |
| 10 | Chạy thật, E2E | Không đổi | Chưa có giao diện; E2E `house.spec.ts` ở việc 19.5 |
| 11 | Tài liệu | Đạt | `tasks.md` 19.1; `docs/content-authoring.md` mục 9f; `docs/ai/00-overview.md`; `docs/feature-checklist.md` |
| 12 | Self review | Đạt | Tự đọc diff, sửa 4 chỗ: `placeDecor` đọc ô hiện tại qua `Object.hasOwn` (ô `constructor` trả hàm của prototype, test đỏ rồi xanh), bỏ `subjectDecor` không dùng, bỏ destructuring vi phạm lint, ghi đúng hook (test decor không chạy trong pre-commit) |
| 13 | Review + phản biện | Đạt | 1 vòng (mục Review): 0 Critical, 0 High; Medium đã sửa |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical, 0 High, 0 Medium, 3 Low (2 đã sửa, 1 ghi ở "Còn lại") |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff origin/main` + file mới (đúng sai / thiết kế / test / dữ liệu: 1 reviewer; bảo mật: 1 reviewer) | 0 | 0 | 2 | 9 | — (không có Critical / High) |

- Medium đã sửa: (1) nội dung sau nối màn vào cuối vùng làm mất đồ vùng: nay chỉ tính 6 màn thường đầu
  (`REGION_SHAPE.levels`), test mới; (2) thiếu file DoD: là file này.
- Low đã sửa: `placeDecor` chép khoá lạ của phòng (nay chỉ chép ô có thật) và tra phòng không qua `Object.hasOwn` (ô tên
  `constructor`); emoji trùng chỉ khác U+FE0F; bỏ một test thừa; ghi chú hai nghĩa "vùng xong" (`decor.ts` / `unlock.ts`).
- Low ghi lại, không sửa: xem "Còn lại".

## Còn lại

1. **Cần chủ sản phẩm quyết:** danh sách 7 ô, 45 emoji / tên đồ và ô của từng đồ (bản nháp); ô `table` có 12 đồ, `shelf` 8,
   ô khác 5. Đồ cho vùng sau `r5` (khi P2-C duyệt thêm vùng). Mầm đã xong vùng **trước** khi có Nhà: có nhận đồ thưởng bù
   khi mở Nhà lần đầu không (đề xuất: có, 19.2 gọi `grantBonusDecor`).
2. **Cho việc 19.2:** thêm emoji của đồ vào `playerEmoji` rồi `pnpm twemoji` (kiểm bản đã ghim có `1faad.svg` cho 🪭); đưa
   `nameVi` vào `pnpm speech-list`; màn nhận đồ cuối vùng so `ownedDecor` trước / sau lượt chơi (không dùng `regionState`,
   vốn tính cả màn trùm khi màn trùm vào dữ liệu); gọi `grantBonusDecor` cho Mầm (D-1).
3. **Mô hình tin client (có từ trước):** đồ thưởng, như sao màn, do máy tự khai trong gói; gói giả có thể có đồ thưởng không
   qua quảng cáo. Chỉ quan trọng nếu đồ thưởng thành thứ phải trả tiền.
