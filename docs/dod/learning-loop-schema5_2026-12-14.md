# Gói tiến độ `schema: 5` (learning-loop việc 1)

Ngày 2026-12-14. Feature (nền dữ liệu, chưa đổi luật ôn và chưa có màn hình mới). Spec `learning-loop` design §3 (§3.1–§3.5),
việc 1.1–1.7 trong `.kiro/specs/learning-loop/tasks.md`; chủ sản phẩm đã chốt LL-Q1…LL-Q18 theo đề xuất (PR #89), phần này
theo LL-Q4 (a) (gói 5 một lần) và LL-Q5 (a) (`fromV4`). Nhánh `feat/loop-schema5` (từ `main` + PR #89). Chưa commit, mọi thay
đổi còn trong cây làm việc.

## Đã làm

1. **Kiểu gói 5 (1.1).** `packages/content/src/progress/types.ts`: `PROGRESS_SCHEMA = 5`; `SrsCard` mới (`due`, `ivl`, `ease`,
   `lapses`, `kind?`, dấu sửa; mọi số là số nguyên), `SrsCardV4` (thẻ gói 2…4, chỉ làm đầu vào nâng gói); `MissionTask` thêm
   `stars` / `free` / `typing`; `RewardClaim` + `CLAIM_HINTS_MAX = 10`; `ProgressDocV5` có `claims?`; `ProgressDoc` trỏ tới gói
   5; `schemaOf` trả 5; comment kho Đèn Pin ghi `Σ claims[*].hints`. `MissionCard.vue` chỉ đổi đủ để kiểu đúng: việc `stars` mở
   màn như việc màn, việc `free` hiện bằng mã việc, `free` / `typing` chưa mở được (nối ở việc 5.2; bản này chưa tạo hai loại đó).
2. **Hằng số lịch ôn (1.2).** `srs.ts`: `EASE_START/MIN/MAX/WRONG/RIGHT`, `IVL_MAX`, `MASTERED_IVL`, `LEGACY_INTERVALS`;
   `easeFromLapses`, `fromV4`. `applyOutcome` vẫn theo thang cũ 1 → 3 → 7 → 14 → 30 (bậc suy từ `ivl`), `ease` giữ nguyên, thẻ
   mới `ease` 250; thẻ `ivl` > 30 (do luật sau ghi) đúng thì không rút ngắn. Lịch ôn người chơi thấy không đổi.
3. **Nâng gói (1.3).** `migrate.ts`: đọc gói 1…5, gói 6 trở lên `'newer'`. Thẻ gói 1 (từ bộ đếm) và gói 2…4 đi qua `fromV4`
   (giữ hạn, số lần quên, loại, dấu sửa; không dùng giờ hiện tại). Thẻ gói 5: thiếu hạn hợp lệ thì bỏ; `ivl` không phải số thì
   suy từ `step`, không có thì 1; `ease` không phải số thì suy từ số lần quên; số lẻ làm tròn xuống, ngoài khoảng thì kẹp.
   `readTask` đọc ba loại việc mới (môn của `free` phải có thật). `readClaims`: khoá `day:<ngày thật>` / `week:<thứ Hai>`, `at`
   ISO, `hints` số nguyên 0…10, `decor` lọc chuỗi; hỏng thì bỏ rương đó; không còn rương nào thì không có trường `claims`.
4. **Gộp (1.4).** `merge.ts`: `claims` hợp theo khoá, cùng khoá giữ lần nhận sớm hơn (`compareIso`, bằng thì so nội dung).
5. **Chọn thẻ, số liệu phụ huynh (1.5).** `review.ts`: `dueCards` sắp theo hạn, rồi `ivl`, rồi id. `summary.ts`: "đã thuộc" khi
   `ivl ≥ 30`.
6. **Máy chủ (1.6).** Không đổi code. `apps/server/test/sync.e2e.test.ts`: gói 5 (thẻ mới, việc mới, `claims`) lưu được, hai máy
   cùng nhận một rương còn một; gói 4 của app cũ gộp vào dòng gói 5 không mất `claims`, thẻ app cũ vừa ôn thắng với ease suy từ
   số lần quên; dòng gói 4 đã lưu trả về là gói 5 mà không ghi lại, gộp với gói 5 thì thành gói 5; gói 6 bị bỏ, dòng giữ nguyên.
   Các ca cũ đổi số gói 4 → 5.
7. **Tài liệu (1.7).** `docs/deploy.md` (gói 5: máy chủ trước app, app cũ, mất ease của thẻ app cũ vừa ôn, khoảng app cũ không
   nhận gộp khi deploy `main` trước bản cửa hàng, không hạ bản máy chủ sau gói 5), `docs/ai/00-overview.md`,
   `docs/feature-checklist.md`, `tasks.md` đánh dấu 1, 1.1–1.7.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §3.1–§3.5, Yêu cầu 2, 3. Test: `srs.test.ts` (hằng số, `fromV4` 4 mức số lần quên, thang cũ trên thẻ mới), `migrate.test.ts` (gói 1/2/3/4 → 5, nâng hai lần cùng JSON, thẻ hỏng, việc mới, `claims` hỏng / thứ Hai / `__proto__`, gói 6, 2.000 thẻ + 1.250 khoá < 512 KB), `merge.test.ts` (`claims` + ba tính chất trên mẫu có `claims` và thẻ mới), `review.test.ts`, `summary.test.ts` (29 / 30 / 60), `sync.e2e.test.ts` |
| 2 | Test xanh | Đạt | Trong Docker (`verify.sh`): content `865 passed`; game `143 files, 1472 passed`; content-sources `183 passed, 1 failed` (`decompress.test.ts` bzip2, lỗi môi trường đã biết, không liên quan); máy chủ: unit `7 files, 58 passed`, API trên PostgreSQL 17 tạm `10 files, 128 passed`. Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" (`types.ts`, `srs.ts`, `migrate.ts`, `merge.ts`, `review.ts`, `summary.ts`, `MissionCard.vue`) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` 5 gói xanh; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Không thêm file tĩnh; gói vẫn lưu trên máy như trước |
| 4 | Song ngữ, giọng đọc | Không đổi | Không có chữ / lời đọc mới (câu cho việc mới ở việc 10) |
| 5 | Nhóm tuổi | Không đổi | Luật không phụ thuộc nhóm tuổi; gói Hạt cũng là gói 5 (`migrate.test.ts`, `store.test.ts`, `storeSync.test.ts`) |
| 6 | Nội dung bài học | Không đổi | Không đụng dữ liệu bài học |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng `ads/`, `billing/` |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không thêm dữ liệu cá nhân, không thêm log; `claims` chỉ có khoá ngày, thời điểm nhận, số Đèn Pin. Đầu vào lọc: khoá rương theo mẫu, `hints` ≤ 10, `__proto__` bỏ, số thẻ luôn là số nguyên trong khoảng |
| 9 | Cấu hình, build | Đạt | Không biến mới. Build PWA chạy trong E2E (Playwright tự build) |
| 10 | Chạy thật, E2E | Đạt | Không đổi giao diện. `e2e/review.spec.ts`, `offline.spec.ts`, `progress.spec.ts` (khổ máy tính + điện thoại) trong Docker, `--workers=1`: `26 passed`. Lần chạy song song đầu đỏ cả 26 ca (kể cả ca không liên quan; từng ca chạy riêng thì xanh), coi là lỗi môi trường máy chung |
| 11 | Tài liệu | Đạt | `tasks.md` 1, 1.1–1.7 `[x]` kèm ghi chú ngày; `docs/deploy.md`, `docs/ai/00-overview.md`, `docs/feature-checklist.md` |
| 12 | Self review | Đạt | Tự đọc diff, sửa 4 chỗ: `decor` không phải mảng thì không thêm trường; test gửi lại gói ở máy chủ (bỏ so `updatedAt` vì đồng hồ thử cố định); `mission.test.ts` và `storeSync.test.ts` còn thẻ `step` / gói 4 (typecheck và test đỏ ở lần chạy đầu) |
| 13 | Review + phản biện | Đạt | 1 vòng, reviewer đúng sai: 0 Critical, 0 High, 5 Low. Không có Critical / High nên không cần phản biện |
| 14 | Bảo mật | Đạt | Reviewer riêng (dữ liệu trẻ em, bảo mật): 0 Critical, 0 High, 2 Medium (tài liệu phát hành, đã sửa), 5 Low |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff` (đúng sai; dữ liệu trẻ em + bảo mật: 2 reviewer) | 0 | 0 | 2 | 10 | — |

- Đã sửa: (Medium) `deploy.md` ghi rõ khoảng app cũ không nhận gộp nếu `main` được deploy trước khi có bản app gói 5 để gửi duyệt
  (LL-Q18), và không hạ bản máy chủ sau gói 5 (bản web cũ đọc gói 5 là "bản mới hơn", không lưu); (Low) bước kiểm sau khi lên
  ghi kiểm trên máy chủ thật; (Low) thẻ `ivl` > 30 đúng thì không rút ngắn về 30; (Low) tên test `__proto__` của `claims`.
- Để lại, ghi ở "Còn lại": các Low còn lại.

## Còn lại

1. **E2E:** chỉ chạy ba spec chạm tới gói / lịch ôn; CI chạy đủ `pnpm e2e`.
2. **Cần chủ sản phẩm chọn (trước lần deploy máy chủ đầu tiên sau khi merge):** không deploy `main` lên máy chủ thật cho tới khi
   có bản app gói 5 để gửi duyệt, hoặc chấp nhận app cửa hàng cũ không nhận gộp từ máy khác suốt thời gian làm phần B–E
   (`docs/deploy.md` mục 6). Không mất dữ liệu ở cả hai cách.
3. **Low để lại (review):**
   - `claims` không có trần số khoá và không kiểm ngày của khoá với `at`: tài khoản tự gửi gói giả được nhiều Đèn Pin, và dòng
     máy chủ có thể lớn quá 512 KB sau nhiều lần gộp (máy chủ chỉ kiểm cỡ gói gửi lên). Cùng loại với `adHints`, `levels`,
     `missions` hiện có; kho Đèn Pin chưa cộng `claims` tới việc 6.2. Đề xuất xét ở việc 6.
   - `hints` > 10 thì bỏ cả rương (theo design §3.3) thay vì kẹp: nếu bản sau đổi bảng thưởng vượt 10 thì rương bị nhận lại.
   - `claims[*].at` là thời điểm đầy đủ (design §5.1) trong khi design §10 viết "chỉ có ngày và số Đèn Pin"; đã có các dấu thời
     điểm tương tự trong gói. Sửa câu ở §10 khi làm việc 12.
   - `at` chấp nhận mọi chuỗi `Date.parse` đọc được (như mọi trường thời điểm khác); gói giả có thể làm hai máy chọn khác nhau.
   - Việc `free` / `typing` của bản sau đứng đầu danh sách thì nút "Chơi" của bản này không mở được; việc `stars` chưa được đánh
     dấu xong (`markMissions`, việc 4.2). Bản này không tạo các loại đó và LL-Q18 chỉ phát hành gói 5 khi đủ phần.
   - (Có từ trước) `mergeRecord` đọc cả thuộc tính kế thừa (khoá `constructor` trong `srs` / `levels`); `sync.service.ts` so JSON
     với `jsonb` nên gần như luôn ghi lại dòng.
