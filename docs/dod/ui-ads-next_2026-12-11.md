# Quảng cáo toàn màn hình chỉ khi bấm "Màn tiếp"

Ngày 2026-12-11. Feature. Spec `ui-redesign` việc 8 (Yêu cầu 9; UI-12, UI-14), thay `mvp-ads` CC-16. Nhánh
`feat/ui-ads-next`, đã rebase lên `origin/main` (`d4c64d9`, gồm PR #43). Chưa commit (`git log --oneline origin/main..HEAD`
rỗng), mọi thay đổi còn trong cây làm việc.

## Đã làm

- **Trước:** nhóm Cây trên app có thể gặp quảng cáo toàn màn hình khi bấm "Chơi lại" hoặc "Về đảo" ở màn tổng kết.
- **Sau:** chỉ nút "Màn tiếp" (sang màn sau trên bản đồ) mới hiện, sau khi bé bấm. "Chơi lại", "Về đảo", "Tiếp: Viết Lại
  Từ", phần sau của lượt ôn và chơi tự do không bao giờ có. Luật tần suất giữ nguyên (đếm mọi màn tổng kết, tối đa 1 lần
  mỗi 3 màn, cách ≥ 3 phút, không ở lần tổng kết đầu sau khi mở app).
- Code:
  - `components/nextStep.ts`: thêm cờ `interstitial` vào `NextStep`.
  - `App.vue`: chỉ đặt cờ cho "Màn tiếp" (một dòng).
  - `components/ResultPanel.vue`: `leave(go, interstitial)` chỉ gọi `adService.maybeInterstitial()` khi có cờ và bảng có
    tính cho quảng cáo. Khoá "đang tải quảng cáo" chặn mọi nút. Bảng bị gỡ khi quảng cáo chưa đóng (vd. nút Back về đảo)
    thì huỷ hẹn giờ an toàn, không sang màn sau.
  - `ads/adService.ts`: chỉ sửa comment.
- Test: `adComponents.test.ts` (khối "ResultPanel và quảng cáo" viết lại, thêm test gỡ bảng), `App.test.ts` (cờ đúng cho
  từng bước tiếp), `e2e/ads.spec.ts` (Cây app: "Chơi lại" ×3 và "Về đảo" khi đã đủ lượt → không có; "Tiếp: Viết Lại Từ"
  → không có; "Màn tiếp" → có, đóng thì vào Nghe Chọn của màn 2).
- Tài liệu: `mvp-ads` CC-16 (requirements, design, tasks), `ui-redesign` UI-12 và việc 8, `docs/ads.md`,
  `docs/ai/00-overview.md`, `docs/feature-checklist.md`, `docs/game-design.md` mục 12.1.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | UI-12, UI-14, CC-16 mới có code (`App.vue`, `ResultPanel.vue`, `nextStep.ts`) và test: unit (`adComponents.test.ts`, `App.test.ts`) và E2E `ads.spec.ts` "Cây (app)" |
| 2 | Test xanh | Đạt | Sau rebase: `vitest run --coverage --testTimeout=60000 --maxWorkers=2` ở `apps/game`: 98 file, 963 passed, 0 failed. Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main apps/game/`: `App.vue` 194/194, `adService.ts` 89/89, `ResultPanel.vue` 29/29, `nextStep.ts` 2/2 |
| 2b | Lint, typecheck | Đạt | `pnpm lint` thoát 0, `pnpm typecheck` thoát 0, `pnpm format:check` thoát 0 |
| 3 | Chơi không cần mạng | Không đổi | Không thêm file, không đổi `vite.config.ts`. Mất mạng thì bộ luật trả `null`, "Màn tiếp" đi ngay trong cùng lần chạm; E2E "Cây: mất mạng" xanh |
| 4 | Song ngữ, giọng đọc | Không đổi | Không có câu đọc mới. Lời đọc kết quả vẫn không bị cắt: chỉ dừng khi bé đã bấm "Màn tiếp" |
| 5 | Nhóm tuổi | Không đổi | Bộ luật theo nhóm (`rules.ts`) không đổi; E2E Mầm / Chồi / Cây xanh |
| 6 | Nội dung bài học | Không đổi | Không đổi `packages/content` |
| 7 | Quảng cáo, mua bán | Đạt | `pnpm build` rồi `pnpm ads:check`: "48 file trong apps/game/dist không có mã quảng cáo". Bộ luật `decide()` vẫn chạy trên đường mới (Hạt / Mầm, đang chơi / gõ / nghe, mất mạng, đã mua, cấu hình từ xa). Không đổi phần mua bán hay bản cửa hàng |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Không thêm log, gọi mạng, dữ liệu cá nhân hay secret |
| 9 | Cấu hình, build | Đạt | Không có biến mới. `pnpm build` thoát 0 sau rebase |
| 10 | Chạy thật, E2E | Đạt | Sau rebase: `ads.spec.ts` + `ads-off.spec.ts`, khổ máy tính và điện thoại, một worker: 30 passed. Chưa chạy hết `pnpm e2e` (Docker 7,6 GB chia cho nhiều agent; chạy song song thì mọi test hết giờ). Ảnh `ads-interstitial-*.png` ở `apps/game/test-results/` (không commit) |
| 11 | Tài liệu | Đạt | Spec `ui-redesign` (việc 8 `[x]`, UI-12 ghi rõ nút "Màn tiếp"), `mvp-ads` CC-16 / design / tasks, `docs/ads.md`, `docs/ai/00-overview.md`, `docs/feature-checklist.md`, `docs/game-design.md` |
| 12 | Self review | Đạt | Tự sửa 1 chỗ: gói lại comment của `maybeInterstitial` cho liền câu |
| 13 | Review + phản biện | Đạt | 2 vòng (bảng dưới), không có Critical / High nên không cần phản biện. Medium "gỡ bảng khi quảng cáo chưa đóng vẫn vào màn sau" đã sửa và có test |
| 14 | Bảo mật | Đạt | 1 lượt review riêng (quảng cáo cho trẻ em): 0 finding. Cờ chỉ thu hẹp chỗ gọi quảng cáo, chỉ `App.vue` đặt được (qua `provide` với Symbol riêng) |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `88002c6` + cây làm việc (5 reviewer: đúng sai, test, thiết kế, offline / hiệu năng / nội dung, bảo mật) | 0 | 0 | 2 | 11 | 0 |
| 2 | Bản sửa gỡ bảng ở `ResultPanel.vue` và test | 0 | 0 | 0 | 1 | 0 |

Đã sửa: Medium đúng sai (cờ `gone` + huỷ hẹn giờ khi gỡ bảng); Low: comment / tài liệu còn ghi "rời tổng kết" (`adService.ts`,
`mvp-ads/design.md`, `game-design.md`, `mvp-ads/tasks.md`, UI-12), test helper truyền nhãn riêng, E2E kiểm nhật ký quảng cáo
sau mỗi lần bấm và kiểm đúng màn sau, test đếm hẹn giờ sau khi gỡ.

Không sửa (có lý do):
- Medium thiết kế: đặt tên cờ theo "loại bước" (`newLevel`) thay vì `interstitial`. Giữ `interstitial` vì đây là thay đổi
  nhỏ nhất, comment ở `nextStep.ts` đã ghi rõ nghĩa. Có thể đổi khi làm thành phần dùng chung (việc 3).
- Low: tần suất đếm mọi màn tổng kết (gồm "Chơi lại", bảng trước Viết Lại Từ), nên "1 lần mỗi 3 màn" thực tế dày hơn.
  Đưa cho chủ sản phẩm (mục "Còn lại").
- Low: sau khi quảng cáo đóng, màn sau mở ngoài cử chỉ chạm nên iOS có thể không tự bật bàn phím. Có từ trước ("Chơi lại"
  cũ), đã ghi ở comment `adService.ts`; app iOS chưa có.
- Low thông tin (offline, hiệu năng): không có việc cần làm.

## Còn lại

- CI: chờ push.
- Chưa chạy hết `pnpm e2e` (chỉ chạy hai spec quảng cáo), vì máy thiếu RAM.
- Câu hỏi cho chủ sản phẩm:
  1. Web không có toàn màn hình. Khối quảng cáo trong trang ở tổng kết (CC-10) vẫn hiện ở mọi bảng tổng kết có tính (chỉ
     Cây). UI-12 chỉ nói toàn màn hình nên giữ nguyên. Có cần giới hạn khối này luôn không?
  2. Toàn màn hình giờ ít hơn (chỉ ai bấm "Màn tiếp"). Doanh thu như vậy có chấp nhận được không?
  3. Bộ đếm "1 lần mỗi 3 màn" vẫn tính mọi bảng tổng kết. Màn có từ mới cho hai bảng (trò chính, Viết Lại Từ). Có muốn
     chỉ đếm màn xong hẳn không?
- Chưa có provider AdMob cho app (`mvp-ads` task 7), nên luồng này mới chạy với nhà cung cấp giả trong E2E.
