# Bản xem trước vùng draft

Ngày 2026-12-10. Feature. Phục vụ content-sources việc 11.4 (chủ sản phẩm duyệt vùng `draft` bằng cách chơi thật). Nhánh
`feat/draft-preview`.

## Đã làm

- Cờ build `VITE_SHOW_DRAFTS=1` → hằng `__SHOW_DRAFTS__` (`apps/game/src/preview/buildFlags.ts`, `vite.config.ts`):
  - chỉ bật với đúng giá trị `1`;
  - bản cửa hàng (mode `capacitor`, `STORE_BUILD=true`) bật cờ thì build lỗi;
  - Vitest luôn tắt cờ;
  - bật cờ thì build ra `dist-drafts`, không ghi đè `dist`.
- Bản xem trước:
  - vùng `draft` hiện trên bản đồ theo `order`, có nhãn "Bản nháp", mọi màn mở sẵn;
  - màn trò của vùng `draft` có dải "Bản nháp" nổi trên cùng, không chiếm chỗ;
  - vùng `draft` không làm cổng mở vùng / tầng, nên vùng đã duyệt khoá / mở như bản phát hành (`unlock.ts`).
- Kho tiến độ riêng:
  - DB, kênh và khoá giữa các tab có đuôi `-draft-preview`;
  - không đọc / xoá khoá cũ trong `localStorage` của kho thật;
  - không đồng bộ tiến độ lên tài khoản (`account/sync.ts`).
- Bản thường: hằng tắt nên Rollup bỏ hẳn mã / chữ xem trước. Lọc vùng so với `reviewed`, nên `status` gõ sai thì vùng vẫn ẩn.
- Bốn điểm chủ sản phẩm chốt: mở hết màn draft, giữ thao tác tài khoản, dải chỉ ở màn draft chơi từ bản đồ, `localStorage`
  dùng chung.
- E2E `draft-preview.spec.ts` (cổng 4176). Các bản build E2E khác đặt `VITE_SHOW_DRAFTS=0`.
- Tài liệu: `docs/content-authoring.md` (lệnh, cổng 4176, cảnh báo tài khoản dùng chung), `AGENTS.md`, `docs/deploy.md`,
  `.env.example`, `docker-compose.yml`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Bốn điểm đã chốt có test: `unlock.test.ts`, `regions.test.ts`, `preview/*.test.ts`, `sync`, `store`, `repo`, `entitlement`, e2e |
| 2 | Test xanh | Đạt | content 447 passed; game 851 passed. 3 test Windows (`release-audio`, `split-audio-pack`: symlink, tar) đỏ cả trên main ở máy Windows, xanh trên CI Linux |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`: 13/13 file 100% |
| 2b | Lint, typecheck | Đạt | `pnpm lint` 0, `pnpm typecheck` 0, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | E2E `offline.spec.ts` xanh trong 98 passed. Bản xem trước dùng cùng PWA |
| 4 | Song ngữ, giọng đọc | Không đổi | Nhãn "Bản nháp" cho người duyệt, không phải lời cho bé, không đọc thành tiếng |
| 5 | Nhóm tuổi | Không đổi | Không đổi cấu hình theo nhóm tuổi |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu nội dung |
| 7 | Quảng cáo, mua bán | Đạt | Cờ "đã mua" cũ trong `localStorage` không bị đọc / xoá ở bản xem trước (`entitlement.ts`); E2E ads xanh |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gửi tiến độ chơi thử lên máy chủ; `.env.example` chỉ thêm tên biến rỗng |
| 9 | Cấu hình, build | Đạt | `VITE_SHOW_DRAFTS=` trong `.env.example`; `pnpm build` 0 |
| 10 | Chạy thật, E2E | Đạt | `pnpm exec playwright test`: 98 passed, 8 skipped, 0 failed; `drafts-desktop` và `drafts-phone` xanh |
| 11 | Tài liệu | Đạt | `docs/content-authoring.md`, `AGENTS.md`, `docs/deploy.md` |
| 12 | Self review | Đạt | Đọc lại diff; đổi thứ tự điều kiện để bản thường không chạy logic xem trước (`App.vue`, `IslandView.vue`) |
| 13 | Review + phản biện | Đạt | 1 vòng, 0 Critical / High. Đã sửa M1, L1, L2, L4, L6 |
| 14 | Bảo mật | Đạt | 1 lượt riêng, 0 Critical / High / Medium. Đã sửa L1 (build ra `dist-drafts`), L3 (lọc theo `reviewed`), L4 (ghi tài liệu), L5 (cổng 4176) |
| 15 | CI xanh | Chưa đạt | Chờ CI sau khi push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `origin/main` + file chưa commit (đúng sai, test, offline, hiệu năng) | 0 | 0 | 1 | 6 | 0 |
| 1 | Bảo mật | 0 | 0 | 0 | 5 | 0 |

## Còn lại

- Chưa sửa (Low, chấp nhận):
  - Playwright luôn build thêm bản `dist-drafts`, kể cả khi chỉ chạy project `desktop`, giống bản ads.
  - "Đồng bộ" ở bản xem trước không báo gì.
- CI chưa có bước kiểm bản phát hành không chứa chữ / mã xem trước. Reviewer đã kiểm tay bản build tắt cờ.
- Nội dung vùng `draft` đã nằm trong JS của bản phát hành từ trước (chỉ lọc lúc chạy). Không do thay đổi này.
- Tài khoản dùng chung với bản thường cùng địa chỉ: xoá tài khoản ở bản xem trước là xoá tài khoản thật. Đã ghi tài liệu.
