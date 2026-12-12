# Bảng duyệt theo lô và lệnh phát hành lô vùng

- **Ngày:** 2026-12-12.
- **Loại:** feature.
- **Nguồn:** spec `phase-2`, việc 10.2 (P2-C, C-1 chốt theo đề xuất ở design §6, requirements P2-3).
- **Nhánh:** `feat/review-sheet-regions`, rẽ từ `origin/main` 1093655. Chưa commit (`git log --oneline origin/main..HEAD` rỗng).

## Đã làm

- `pnpm content-sources review-sheet [en|ja|it ...] --regions 3-5`: bảng duyệt chỉ gồm các vùng draft của lô.
  - Sửa `buildReviewSheet` (`tools/content-sources/src/reviewSheet.ts`) để nhận danh sách số vùng.
  - Vùng không có hoặc không còn `draft` thì báo lỗi.
  - Tiêu đề và câu lệnh trong bảng ghi số vùng của lô.
  - Dựng bảng của mọi môn trước rồi mới ghi, nên một môn lỗi thì không ghi bảng nào.
  - Hàm `parseRegionNumbers` đọc `3`, `3-5`, `3,4`, chặn số lớn hơn 999. Hàm `formatRegionNumbers` dùng chung cho lệnh mới.
- Lệnh mới `pnpm content-sources release <môn> <vùng ...>`.
  - Logic nằm ở `tools/content-sources/src/release.ts` (`planRelease`, không đụng file). Lệnh nằm ở `cli.ts` (`releaseCommand`).
  - Kết quả: đổi `status: 'reviewed'` và nối mã màn theo thứ tự vùng, thứ tự màn vào cuối `released-level-ids.json`.
  - Kiểm trước khi ghi:
    - vùng có và còn draft;
    - không có vùng draft nào đứng trước vùng cuối của lô;
    - mã màn chưa phát hành;
    - `validateRegions`, `validateRegionShape`, từng thẻ (`validateDeck`) và câu (`validateSentence`) của lô.
  - Có lỗi thì không ghi file nào. Ghi bằng file tạm rồi đổi tên.
  - Lệnh không đọc bảng duyệt; chỉ chạy khi người gọi tay.
- Tài liệu:
  - `docs/content-authoring.md` mục 10 bước 4;
  - `AGENTS.md` mục 4 (thêm dòng lệnh, design §13);
  - `docs/ai/00-overview.md`;
  - `.kiro/specs/phase-2/tasks.md` (đánh dấu 10.2).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §6: `--regions` → `reviewSheet.test.ts` (khối "lọc theo vùng", 6 ca), `cli.test.ts` "lệnh review-sheet" (3 ca mới). `release` đổi status, nối mã theo thứ tự, kiểm → `cli.test.ts` "lệnh release" (6 ca). Chạy thử trên bản chép dữ liệu thật (thư mục tạm, repo gắn chỉ đọc): `release en/ja/it 3-5` đều mã 0, nối 18 mã mỗi môn; 4 file dữ liệu ghi lại giống từng byte |
| 2 | Test xanh | Chưa đạt | `tools/content-sources`: 152 passed, 1 failed. Ca đỏ là `decompress.test.ts` cần `bzip2`, container không có; đây là lỗi môi trường đã biết, không do diff. `packages/content`: 720 passed. Chưa chạy máy này: `apps/game`, `apps/server` (diff không chạm; chờ CI) |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: `cli.ts` 152/152, `release.ts` 28/28, `reviewSheet.ts` 56/56 |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm typecheck` Done cả 5 gói; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Chỉ công cụ chạy tay, không đổi code game |
| 4 | Song ngữ, giọng đọc | Không đổi | Không thêm câu đọc; âm thanh vùng mới là việc 10.4 |
| 5 | Nhóm tuổi | Không đổi | Không đổi code game |
| 6 | Nội dung bài học | Không đổi | Không đổi file dữ liệu; `release` kiểm `validateDeck` từng thẻ của lô |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Lệnh chỉ in mã nội dung và lỗi kiểm; không secret, không dữ liệu cá nhân |
| 9 | Cấu hình, build | Không đổi | Không biến mới, không đổi build |
| 10 | Chạy thật, E2E | Không đổi | Không có thay đổi người chơi thấy; E2E `progress.spec.ts` là việc 10.5 |
| 11 | Tài liệu | Đạt | `docs/content-authoring.md` mục 10 bước 4, `AGENTS.md` mục 4, `docs/ai/00-overview.md`, tasks 10.2 `[x]`. Câu D-3 "duyệt cả tầng" để việc 10.5 sửa (đã ghi trỏ tới 10.5) |
| 12 | Self review | Đạt | Tự sửa 3 chỗ: kiểm môn bằng `Object.hasOwn` (trước là `in`, `constructor` lọt qua); chặn khoảng vùng quá lớn (`MAX_REGION_NUMBER`); dòng `kana.map` chưa phủ (thêm kana vào file mẫu) |
| 13 | Review + phản biện | Đạt | 1 vòng, 3 reviewer (đúng sai, test, thiết kế + tài liệu), không có finding Critical / High nên không cần phản biện; đã sửa các finding nêu ở mục Review |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical / High. Đường dẫn chỉ dựng từ môn trong `TIERS` và tầng trong `TIERS` (`../en`, `constructor`, `__proto__` bị từ chối, có test); số vùng là số nguyên ≤ 999; CSV / Markdown đã thoát ký tự. Sửa: ghi file tạm rồi đổi tên; lỗi của màn đặt sai mã trong lô không bị bỏ qua |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff origin/main` (chưa commit) | 0 | 0 | 8 | 17 | 0 (không có finding cần phản biện) |

Đã sửa sau vòng 1:

- **Lỗi của lô bị lọc mất.** Màn của lô mang mã vùng khác thì lỗi bị bỏ (`release.ts`). Sửa: giữ lỗi theo mã màn của lô; thêm test.
- **Ghi không nguyên khối.** Tầng ghi trước, `released-level-ids.json` ghi sau. Sửa: ghi hết ra file `.tmp` rồi mới đổi tên; test kiểm không còn file tạm.
- **`review-sheet --regions` ghi dở.** Chạy nhiều môn mà một môn lỗi thì môn trước đã ghi bảng. Sửa: dựng mọi bảng trước rồi mới ghi; thêm test.
- **Test thiếu ca.**
  - Thẻ / câu hỏng chỉ ở vùng ngoài lô không chặn lô.
  - Mọi ca lỗi đều so cả hai file, xác nhận không ghi gì.
- **Tài liệu.**
  - Trỏ D-3 sang 10.5.
  - Ghi "vùng cuối của lô".
  - `--regions` nhận một đối số.
  - Bảng lô ghi đè bảng cũ.
  - Thêm `pnpm twemoji` vào bước sau phát hành; lệnh cũng in bước này.
  - Kiểm của `release` chưa gồm luật "câu chỉ dùng từ đã dạy".

Không sửa (Low, ghi lại):

- Chưa có test lô trải hai tầng, vì mỗi đảo hiện chỉ có một tầng trong `TIERS`.
- Ca `formatJson` ghi lại giống từng byte chỉ chứng minh hàm cho kết quả ổn định. `pnpm format:check` chạy riêng, đã sạch.
- `released-level-ids.json` có khoá khác ngoài `levelIds` chưa có test (file thật chỉ có một khoá).

## Còn lại

Các điểm design §6 để ngỏ. Code đang làm theo cách an toàn hơn; chủ sản phẩm cần chốt.

1. **Phải phát hành theo thứ tự vùng?** Hiện: còn vùng draft đứng trước vùng cuối của lô thì từ chối.
2. **"Chạy kiểm" nghĩa là gì?** Hiện: kiểm trong lệnh trước khi ghi (`validateRegions`, `validateRegionShape`, thẻ, câu). Lệnh không tự chạy `pnpm --filter @study/content test` hay `pnpm content-check`, chỉ in bước tiếp theo.
3. **`release` có cần đọc bảng đã duyệt không?** Ví dụ: mọi dòng của lô có "ok", hoặc nội dung chưa đổi so với lúc sinh bảng. Hiện lệnh không đọc bảng: người gọi tự chịu trách nhiệm.
4. **Lỗi ở vùng ngoài lô có chặn không?** Hiện: không chặn.
5. **Tên file bảng của lô.** Hiện bảng lô ghi đè `draft-<môn>.md` / `.csv`, không có file riêng cho mỗi lô.
6. **Cú pháp số vùng.** Hiện `release` nhận nhiều đối số; `--regions` chỉ nhận một đối số. "Số vùng" là `order`, trùng với đuôi mã `<môn>-r<số>` theo `validateRegions`.
7. **Lệnh lùi lại phát hành.** Hiện không có lệnh lùi; sửa tay bằng git trước khi commit.
8. **Trạng thái ghi vào file.** Hiện ghi `status: 'reviewed'`, đúng chữ của design. Vùng `r1`, `r2` hiện không có khoá `status`, nên hai cách ghi cùng nghĩa.

Việc khác:

- Câu D-3 ở `docs/content-authoring.md` bước 4 sửa ở việc 10.5.
- Chưa chạy `apps/game`, `apps/server` test ở máy này; CI chưa chạy.
