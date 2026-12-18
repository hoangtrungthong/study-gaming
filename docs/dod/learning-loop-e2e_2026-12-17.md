# Vòng lặp học — E2E nhiệm vụ, rương ngày / tuần (learning-loop việc 11, 12.5)

Ngày 2026-12-17. Chỉ thêm test E2E và sửa tài liệu, không đổi code app. Spec `learning-loop` (tasks.md việc 11.1, 11.2, 12.5;
design §4–§6, §8, §10). Nhánh `test/loop-e2e`, tạo từ `origin/main` `5389a86`, rebase lên `afae2eb` (sau khi #119 nhiệm vụ tuần
và #122 đồ của tuần merge), rồi lên `395ad27` (2026-12-18: #125 / #126 của phiên khác đã làm 11.3 bằng
`e2e/mission-sync.spec.ts` và đánh dấu 11.1, 11.2, 12.5 theo các ca có sẵn; nhánh này bỏ ca hai máy trong `account.spec.ts`
vì trùng, giữ các ca chơi thật việc cuối, ghi thêm vào 11.2 của tasks.md).

## Đã làm

1. **11.1 `mission.spec.ts`** (file có từ #122: đồ của tuần, Mầm "Bày ngay", Hạt không rương) thêm 2 ca:
   - **Chồi làm thật đủ 4 việc** (đồng hồ giả 2026-03-03): bấm "Chơi" của thẻ nhiệm vụ lần lượt mở màn 1 đảo Anh, màn 1 đảo
     Nhật (Ghép Đôi + Viết Lại Từ), Chơi tự do Ghép Đôi, lượt ôn (Nghe Chọn). Sau 3 việc: chưa có rương, gói chưa có `claims`.
     Việc cuối xong thì rương `day:2026-03-03` vào gói cùng lần lưu kết quả; về trang chủ mở rương "+1 Đèn Pin"; dải tuần
     `🎁 1/4`; tải lại không hiện lại; kho Đèn Pin 3 + 1 = 4.
   - **Mầm ba ngày liền** (2026-03-02 → 03-04, đổi đồng hồ rồi tải lại): hai ngày đầu nhiệm vụ xong → thẻ nhiệm vụ nhận rương
     ngày khi gắn, chưa có rương tuần; hộp quà tuần đếm 0 → 1 → 2 trên 3. Ngày ba chơi thật việc cuối (Chơi tự do, nút "Chơi"
     lớn) → rương ngày rồi rương tuần (+3 Đèn Pin), nút lớn thành 🎁, 3 chấm; gói có đúng 3 khoá ngày + 1 khoá tuần.
   - Đã có, không lặp: Chồi thấy dải tuần, rương ngày → rương tuần khi sửa gói (`progress.spec.ts` "Nhiệm vụ tuần"); Mầm nút 🎁
     (`progress.spec.ts` "Rương ngày, Mầm"); Hạt không rương (`mission.spec.ts` của #122).
2. **11.2**
   - `offline.spec.ts` +1: mất mạng, chơi thật việc cuối (màn 1) → rương vào kho cùng lần lưu kết quả, mở được, tải lại không
     hiện lại, kho 4. Ca "rương ngày + tuần khi mất mạng" (sửa gói) đã có từ #122.
   - `ads-off.spec.ts` +3 (Mầm / Chồi / Cây, bản mặc định): chơi xong việc cuối (Chơi tự do) → bảng kết quả và màn mở rương
     không có phần tử `ad-*`, không liên kết, không yêu cầu mạng tới quảng cáo, không `adsbygoogle`.
   - `ads.spec.ts` +1 (bản bật quảng cáo, Cây app): chơi xong việc cuối rồi về trang chủ mở rương: 0 phần tử quảng cáo, nhật ký
     nhà cung cấp giả không có `interstitial` / `rewarded`; bản đồ vẫn có banner (rương sạch không phải vì quảng cáo tắt). Ca
     Mầm / Chồi / Cây mở rương khi thẻ gắn và "Bày ngay" đã có từ #122.
3. **11.3:** bỏ (trùng `mission-sync.spec.ts` của #125, đã merge).
4. **12.5 tài liệu.** `docs/ads.md` đoạn "Rương nhiệm vụ…" ghi các ca E2E mới. `docs/deploy.md` mục gói 5 (việc 1.7): bước kiểm
   sau deploy ghi `schema: 5` đã cũ (main là gói 6 từ engagement việc 1, `types.ts:18`) → đổi thành "trả đúng `PROGRESS_SCHEMA`",
   test máy chủ là "gói 7 bị bỏ" (`sync.e2e.test.ts:179`), hai cảnh báo áp dụng cả gói 6.
5. **tasks.md:** 11.1, 11.2, 12.5 đã `[x]` trên `main`; ghi thêm ca chơi thật ở 11.2.

## Theo nhóm tuổi

| Nhóm | E2E |
|---|---|
| Hạt | Không rương (đã có, #122) |
| Mầm | Ba ngày → rương tuần, nút 🎁; bản tắt quảng cáo: rương không quảng cáo |
| Chồi | Đủ 4 việc thật → rương; mất mạng; bản tắt quảng cáo |
| Cây | Bản tắt và bản bật quảng cáo (app): rương không quảng cáo, bản đồ vẫn có banner |

## Kết quả chạy

Docker (`study-gaming-game`, volume `sgwt_ll11_*`), sau `pnpm --filter @study/content build`.

| Lệnh | Kết quả |
|---|---|
| `pnpm lint`, `pnpm -r typecheck`, `pnpm format:check` | sạch (5 gói typecheck Done) |
| Vitest `packages/content` | 1093 passed |
| Vitest `tools/content-sources` | 219 passed, 1 failed: `decompress.test.ts` bzip2 (lỗi môi trường, image không có `bzip2`; không liên quan) |
| Vitest `apps/game` | 162 file, 1741 passed |
| `node scripts/coverage-changed.mjs origin/main` | "Không có file code nào cần đo" (diff chỉ có `e2e/` và tài liệu) |
| E2E lần 1 (`-g` các ca mới, `--workers=1`) | 14 passed; 2 failed: ca `ads-off` Mầm (Viết Lại Từ của Mầm) → sửa (Self review) |
| E2E lần 2 (`mission`, `offline`, `ads-off`, `ads`, `progress` đủ file, `--workers=1`) | 74 passed; 18 failed đều ở khổ điện thoại sau khi `vite preview` chết vì `ENOMEM` (`ERR_CONNECTION_REFUSED`) |
| E2E lần 2b (`offline`, `progress`, `--project=phone`, `--workers=1`) | 19 passed |
| E2E lần 3 (`ads-off`, `mission` đủ file, `--workers=1`) | 24 passed |

Mỗi ca mới xanh ít nhất 2 lần ở cả hai khổ: `mission.spec.ts` 2 ca (lần 1, 2, 3), `offline.spec.ts` 1 ca (lần 1, 2 máy tính,
2b điện thoại), `ads.spec.ts` 1 ca (lần 1, 2), `ads-off.spec.ts` 3 ca bản sửa (lần 2, 3). Ảnh đã xem: `mission-real-chest-phone` (rương "+1 Đèn Pin", thẻ 4/4, dải `🎁 1/4`),
`mission-mam-gift-desktop` (nút lớn 🎁, hộp quà 3 chấm).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 11.1, 11.2, 12.5 có thêm ca chơi thật (mục "Đã làm"); 11.3 ở #125 |
| 2 | Test xanh | Đạt | Xem "Kết quả chạy" (verify) |
| 2a | Độ phủ 100% file bị đổi | Đạt | Không file `src/` nào bị đổi; `coverage-changed` in "Không có file code nào cần đo" |
| 2b | Lint, typecheck | Đạt | Xem "Kết quả chạy" |
| 3 | Chơi không cần mạng | Đạt | `offline.spec.ts` ca mới xanh (service worker thật, `context.setOffline`) |
| 4 | Song ngữ, giọng đọc | Không đổi | Không thêm câu đọc / chữ; câu nháp của rương vẫn chờ việc 10 |
| 5 | Nhóm tuổi | Đạt | Bảng "Theo nhóm tuổi" |
| 6 | Nội dung bài học | Không đổi | Không sửa dữ liệu bài học |
| 7 | Quảng cáo, mua bán | Đạt | `ads-off.spec.ts`, `ads.spec.ts` ca mới xanh: rương 0 quảng cáo ở Mầm / Chồi / Cây, cả bản bật quảng cáo |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Chỉ test, không dữ liệu thật; review bảo mật 0 finding |
| 9 | Cấu hình, build | Không đổi | Không biến mới; E2E build `vue-tsc` + `vite build` các bản |
| 10 | Chạy thật, E2E | Đạt | Xem "Kết quả chạy"; ảnh `mission-real-chest-*`, `mission-mam-week-chest-*`, `mission-mam-gift-*` khổ điện thoại + máy tính |
| 11 | Tài liệu | Đạt | `tasks.md`, `docs/ads.md`, `docs/deploy.md` |
| 12 | Self review | Đạt | 1 chỗ tự sửa: ca `ads-off` Mầm lúc đầu chơi màn có Viết Lại Từ (Mầm dùng bàn phím nhỏ, helper `playWrite` không hợp) → đổi việc cuối thành Chơi tự do ngày 2026-03-04 |
| 13 | Review + phản biện | Đạt | 1 vòng, 0 Critical / High, 4 Low đã sửa (xem Review) |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 finding |
| 15 | CI xanh | Chưa đạt | Chờ CI của PR |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff origin/main` (chung) | 0 | 0 | 0 | 4 | 0 |
| 1 | `git diff origin/main` (bảo mật) | 0 | 0 | 0 | 0 | 0 |

Low đã sửa: (1)–(3) ở ca hai máy `account.spec.ts` (nay bỏ, trùng #125); (4) `ads.spec.ts`
tên ca nói "không toàn màn hình" nhưng toàn màn hình chỉ có khi bấm "Màn tiếp" → bỏ ý đó khỏi tên ca và `docs/ads.md`.

## Còn lại

- Lỗi app: không thấy.
