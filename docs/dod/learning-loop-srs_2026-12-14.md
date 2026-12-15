# Lịch ôn thích ứng (learning-loop việc 2–3)

Ngày 2026-12-14 (kiểm lại 2026-12-15 trên nền mới). Feature. Spec `learning-loop` design §2.1, §2.2, việc 2, 2.1, 3.1–3.3 và
phần SRS của 12.1–12.4 trong `.kiro/specs/learning-loop/tasks.md`; LL-Q1 (b), LL-Q2 (a), LL-Q3 (a), SR-Q1 (ghi chú bản quyền
SM-2). Nhánh `feat/loop-srs`, trên commit gói 5 `6832b39` (nhánh `feat/loop-schema5`, đã rebase lên `main` có #86). Chưa
commit, mọi thay đổi còn trong cây làm việc.

## Đã làm

1. **Luật lịch (2.1).** `packages/content/src/progress/srs.ts`: `applyOutcome` theo bảng §2.1, chỉ số nguyên. Sai: `ivl` 1,
   `ease` −20 (sàn 130), mai đến hạn, thêm một lần quên. Đèn Pin: giữ `ivl`, `ease`, mai đến hạn. Đúng khi đến hạn:
   `late = min(trễ, ivl)`, `base = ivl + floor(late / 2)`, `ivl' = min(60, max(ivl + 1, floor(base × ease / 100)))`,
   `ease' = min(300, ease + 5)`. Đúng khi chưa đến hạn: không đổi. Không rải ngày (LL-Q3). Bỏ `legacyStep` (luật tạm của 1.2);
   `LEGACY_INTERVALS` chỉ còn cho `fromV4`. Comment ghi chú bản quyền SuperMemo.
2. **App (3.1).** `record.ts` không phải sửa (đã gọi `applyOutcome` cùng chữ ký). `record.test.ts`: ôn trễ, phần 1 rồi phần 2
   cùng ngày.
3. **Màn Nguồn dữ liệu (3.2).** Hằng `SRS_CREDIT` ở `packages/content/src/credits.ts`, `CreditsView.vue` nối trước
   `SFX_CREDIT`. Link giấy phép đi qua cổng phụ huynh như các nguồn khác; hai địa chỉ SuperMemo trong câu ghi công chỉ là chữ.
4. **E2E (3.3).** `review.spec.ts`: 1 → 2 → 5 ngày (lượt ôn thứ hai 03-05), gõ sai một từ ở phần 2 → thẻ đó `ivl` 1, mai đến
   hạn, ease −20; mọi thẻ khác hoặc thưa ra đúng một lần hoặc chưa ôn; nút "Ôn" hôm sau chỉ đếm thẻ đến hạn. `offline.spec.ts`:
   hạn mới (2 ngày, ease 255), dòng SM-2 hiện khi mất mạng. `helpers.ts`: kiểu `SavedDoc.srs` có `ease`, `lapses`.
5. **Tài liệu.** `docs/game-design.md` (dòng "Ôn tập thông minh", ghi chú "thay bởi LL-Q1" ở nhật ký SR-Q1),
   `docs/feature-checklist.md`, `docs/ai/00-overview.md` (giữ phần `decor.ts` của `main`), `.kiro/specs/review-srs/requirements.md`
   (SR-Q1) và `design.md` §2 ghi "thay bởi learning-loop LL-Q1", `tasks.md` đánh dấu 2, 2.1, 3, 3.1–3.3, 12.4.
6. **Nền mới.** `decor.test.ts:12` (từ #86) còn `schema: 4` làm typecheck đỏ trên gói 5; đổi thành `schema: 5` (cùng bản sửa
   người điều phối làm trên `feat/loop-schema5`).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Design §2.1, §2.2. `srs.test.ts`: bảng §2.1, chuỗi §2.2 (ease 250 và 190), trễ ≤ / > `ivl`, sàn / trần ease, trần `ivl`, chưa đến hạn không đổi, giữ `kind`, cuối tháng / năm nhuận, vét cạn `ivl` 1…60 × `ease` 130…300 × trễ 0…`ivl` so với phép chia `BigInt`, chuỗi 2.000 lần ôn tất định; `record.test.ts`, `credits.test.ts`, `CreditsView.test.ts`, E2E |
| 2 | Test xanh | Đạt | Docker (`verify.sh ll2 ll2`): content `896 passed`; game `143 files, 1473 passed`; content-sources `183 passed, 1 failed` (`decompress.test.ts` cần lệnh `bzip2` mà image không có, lỗi môi trường đã biết, file không bị đổi). Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm -r typecheck` 5 gói "Done"; `pnpm format:check` sạch (lần đầu đỏ 4 file, đã chạy Prettier) |
| 3 | Chơi không cần mạng | Đạt | Không thêm file tĩnh; `SRS_CREDIT` là hằng trong gói. `offline.spec.ts` xanh (dòng SM-2 hiện khi mất mạng, thẻ ôn mất mạng theo hạn mới) |
| 4 | Song ngữ, giọng đọc | Không đổi | Chỉ thêm một dòng ghi công ở màn Nguồn dữ liệu (màn cho bố mẹ, tiếng Việt, không đọc), như `SFX_CREDIT` |
| 5 | Nhóm tuổi | Không đổi | Luật không phụ thuộc nhóm tuổi; trần thẻ / số phần theo nhóm (`review.ts`) không đổi. E2E Chồi và Mầm đều xanh |
| 6 | Nội dung bài học | Không đổi | Không đụng dữ liệu bài học. Câu ghi công SM-2 chép đúng điều kiện của SuperMemo World |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng `ads/`, `billing/` |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không thêm dữ liệu, log, secret. Thẻ từ gói đồng bộ đã được `migrate.ts` kẹp (`ivl` 1…60, `ease` 130…300, hạn là ngày thật) trước khi vào `applyOutcome`; `late` kẹp ở `ivl` |
| 9 | Cấu hình, build | Đạt | Không biến mới. Build PWA chạy trong E2E (Playwright tự build), `pnpm --filter @study/content build` xanh |
| 10 | Chạy thật, E2E | Đạt | `e2e/review.spec.ts` + `offline.spec.ts` (khổ máy tính + điện thoại) trong Docker, `--workers=1`: `16 passed`. Lần chạy song song trước đó 13 ca đỏ vì hết giờ chờ service worker (`goOffline`), kể cả ca không bị đổi; giống lỗi môi trường ghi ở báo cáo gói 5 |
| 11 | Tài liệu | Đạt | Xem "Đã làm" mục 5 |
| 12 | Self review | Đạt | Tự đọc diff; sửa 2 chỗ: định dạng 4 file, `decor.test.ts` gói 4 trên nền mới |
| 13 | Review + phản biện | Đạt | 1 vòng, 3 reviewer (đúng sai; test; offline + hiệu năng + tài liệu): 0 Critical, 0 High, 1 Medium, 7 Low. Đã sửa Medium và 5 Low (xem "Review") |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 finding |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff 6832b39` (đúng sai; test; offline + hiệu năng + tài liệu; bảo mật riêng: 4 reviewer) | 0 | 0 | 1 | 7 | — (không có Critical / High) |

Đã sửa: E2E ôn dùng `.some` nên không bắt lỗi phần 2 tính thẻ hai lần (Medium) → kiểm từng thẻ; thẻ sai chưa kiểm ease;
`offline.spec.ts` chưa kiểm ease; test vét cạn chưa có hạn giờ riêng (60 s); nhật ký SR-Q1 ở `game-design.md` và
`review-srs/design.md` §2 chưa ghi "thay bởi". Để nguyên: số thẻ đến hạn hôm sau tính từ gói đã lưu (sau khi kiểm từng thẻ
thì đủ); link DoD trong `tasks.md` (file này nay đã có).

## Còn lại

- Chờ CI sau khi push.
- `decor.test.ts` cũng được sửa trên `feat/loop-schema5`: khi rebase lên #90 cuối, bỏ bản trùng.
