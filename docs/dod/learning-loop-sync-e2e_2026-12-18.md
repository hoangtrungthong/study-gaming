Sửa 2026-12-18 (CI lần 1 đỏ, mục "Đã làm" 3, mục 15).

# Vòng lặp học — E2E đồng bộ hai máy và rà việc cuối (learning-loop việc 11, 12.5, 13)

Ngày 2026-12-18. Test + tài liệu, spec `learning-loop` (tasks 11.1, 11.2, 11.3, 12.5, 13). Nhánh `test/loop-sync-e2e` từ
`origin/main` `c24924d`. Chưa commit. Việc 10.2 (tạo âm thanh, chờ chủ sản phẩm nghe duyệt) không thuộc phần này.

## Đã làm

1. **Rà 11.1, 11.2, 12.5 với code trên `main`** (đã làm ở `feat/loop-chest`, `feat/loop-week`, `feat/loop-week-decor`,
   `docs/loop-finish`), không thêm ca trùng:
   - xong việc cuối → rương, kho 3 + 1, tải lại không hiện lại: `progress.spec.ts` "Rương ngày (learning-loop §5)";
   - Mầm 3 ngày → rương tuần: `mission.spec.ts` "Mầm: rương tuần có đồ"; Chồi thấy dải tuần: `progress.spec.ts` "Nhiệm vụ
     tuần"; Hạt không rương, không dải: `mission.spec.ts` "Hạt (…)"; rương tuần không hiện lại sau tải lại: `mission.spec.ts`
     "Chồi: chơi xong việc cuối của ngày thứ 4";
   - mất mạng: `offline.spec.ts` "Mất mạng: rương ngày và rương tuần"; quảng cáo: `ads.spec.ts` "Mầm / Chồi / Cây (app): rương
     ngày, rương tuần, "Bày ngay", dải tuần không có quảng cáo nào";
   - `docs/ads.md` đoạn "Rương nhiệm vụ, nhiệm vụ tuần, đồ của tuần"; `docs/deploy.md` "Gói 5", "Đồ của tuần".
2. **11.3 — spec mới `apps/game/e2e/mission-sync.spec.ts`** (`E2E_API=1`, bỏ qua khi thiếu như `account.spec.ts`): hai context
   trình duyệt là hai máy, cùng tài khoản Google giả, cùng hồ sơ Cây. Mỗi máy đánh dấu một nửa nhiệm vụ hôm nay khi bị chặn
   `/api/sync/**` (chặn tới lần mở lại app); máy một gửi nửa của mình (máy chủ chưa đủ việc, chưa rương); máy hai nhận gói gộp
   → rương ngày hiện một lần; máy một nhận gói gộp → rương hiện một lần trên máy đó; sau thêm một vòng, máy chủ và hai máy đều
   chỉ có khoá `day:<hôm nay>`, 1 Đèn Pin, đúng bản ghi máy hai nhận trước (gộp giữ lần nhận sớm), không rương nào hiện lại.
3. **CI:** job `account-e2e` có `.env` đặt `SYNC_PER_10_MIN=120` (spec dùng khoảng 25 lượt đồng bộ / tài khoản, sát mức 30 /
   10 phút mặc định), có `grep -q` báo lỗi nếu dòng không đổi được; tên job giữ nguyên. **Lần push đầu (PR #125) job đỏ cả hai
   run** ở `purchases.spec.ts` "quản trị…" khổ điện thoại (ca chạy cuối): đăng nhập Google bị 429 ("Chờ một lát rồi gửi lại
   mã"), còn `mission-sync.spec.ts` xanh cả hai khổ. Nguyên nhân: `POST /api/auth/google` giới hạn 30 lần / 10 phút theo IP
   (`auth.controller.ts`, đếm trong bộ nhớ); tài khoản mới tốn 2 lần gọi (lần hai kèm đồng ý), account + purchases đã gần hết
   mức, spec mới thêm 3 lần / khổ là vượt. Sửa: `mission-sync.spec.ts` chạy ở bước riêng sau bước account + purchases, trước
   đó `docker compose restart server` (đếm lại từ đầu) và chờ `/api/health`; không nới giới hạn trong code.
4. **Tài liệu:** `tasks.md` 11.1, 11.2, 12.5, 13 `[x]` kèm chỗ có test / file DoD; 11.3 ghi đã viết, chờ CI. `docs/deploy.md`
   dòng E2E tài khoản thêm lệnh chạy spec mới.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Từng ý của 11.1, 11.2, 12.5 trỏ tới test / đoạn tài liệu (mục "Đã làm" 1); 11.3 có spec (mục 2), chạy thật ở CI |
| 2 | Test xanh | Đạt | Không đổi code `src` nên không unit test nào bị ảnh hưởng. E2E liên quan, cấu hình Playwright tạm cổng 4593 / 4594 (đã xoá cùng `dist-tmp-dod*`): `mission`, `offline`, `ads`, `mission-sync` → **50 passed, 2 skipped** (2 skip là `mission-sync.spec.ts` máy tính + điện thoại khi thiếu `E2E_API`); chạy lại riêng spec mới sau khi sửa review: 2 skipped |
| 2a | Độ phủ 100% file bị đổi | Không đổi | Không file nào trong `packages/*/src/`, `apps/*/src/` bị đổi (chỉ E2E, CI, tài liệu) |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm typecheck` Done cả 5 gói (gồm `apps/game` có `e2e/`); `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Không đổi app; `offline.spec.ts` xanh trong lượt trên |
| 4 | Song ngữ, giọng đọc | Không đổi | Không câu đọc mới |
| 5 | Nhóm tuổi | Không đổi | Không đổi app; spec mới dùng Cây (nhóm có rương ngày) |
| 6 | Nội dung bài học | Không đổi | Không đổi bộ từ / màn |
| 7 | Quảng cáo, mua bán | Không đổi | Không đổi app; `ads.spec.ts` xanh trong lượt trên |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Token Google giả `fake:<sub>:<email>` với email `@example.test` ngẫu nhiên (máy chủ chỉ nhận khi `AUTH_GOOGLE_FAKE=true`); không secret, không dữ liệu thật |
| 9 | Cấu hình, build | Đạt | Không biến mới; `SYNC_PER_10_MIN` đã có trong `.env.example`, chỉ nâng trong `.env` tạm của job CI (prod giữ 30). Build `vite build` chạy trong lượt E2E |
| 10 | Chạy thật, E2E | Chưa đạt | `mission-sync.spec.ts` cần db + mailpit + server (compose); máy dev không có Docker nên chưa chạy thật, chỉ kiểm kiểu / lint / bỏ qua đúng. Chạy ở job `account-e2e` |
| 11 | Tài liệu | Đạt | `tasks.md`, `docs/deploy.md` (mục "Đã làm" 4) |
| 12 | Self review | Đạt | 3 chỗ tự sửa: chờ đồng bộ bằng `expect.poll` kết quả thay vì chờ một phản hồi (lượt `keepalive` của trang cũ cũng khớp), bỏ khẳng định "máy một nhận" phụ thuộc thứ tự, giữ tên job CI (đổi tên làm lệch check bắt buộc) |
| 13 | Review + phản biện | Đạt | 2 vòng (bảng dưới), không còn Critical / High mở |
| 14 | Bảo mật | Đạt | Chiều bảo mật ở vòng 2: 0 finding |
| 15 | CI xanh | Chưa đạt | PR #125 lần 1: mọi job xanh trừ `account-e2e` (429 đăng nhập Google, mục "Đã làm" 3); chờ CI của bản sửa |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + chưa commit (đúng sai, thiết kế test) | 1 | 0 | 2 | 4 | 0 (Critical được nhận và sửa ngay, không chạy phản biện) |
| 2 | phần sửa + chỗ gọi tới, thêm chiều bảo mật | 0 | 0 | 0 | 2 | 0 |

Vòng 1 Critical: bỏ chặn đồng bộ ngay khi trang chủ hiện thì lượt đồng bộ của `initAccount` (sau `GET /api/me`) vẫn lọt lên
máy chủ → máy hai nhận rương sớm, test đỏ / chập chờn → giữ chặn tới lần `reopen`. Medium đã sửa: kiểm một lần không bắt được
lượt lọt (hết khi giữ chặn); khẳng định bản ghi máy chủ đúng bản máy hai. Low đã sửa: nguy cơ 429 (`SYNC_PER_10_MIN`), đọc gói
máy hai một lần (đổi sang poll), đóng context máy hai trong `finally`. Low giữ: máy hai tạo bằng `browser.newContext()` không theo
khổ của project (như `account.spec.ts`); rủi ro qua nửa đêm. Vòng 2 Low đã sửa: `grep -q` sau `sed` của CI; file cấu hình tạm
(đã xoá).

## Còn lại

- 11.3 chỉ đánh dấu `[x]` khi job `account-e2e` xanh với spec mới.
- 10.2 (âm thanh `tools/tts`, nghe duyệt) chờ chủ sản phẩm.
