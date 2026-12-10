# Nhóm tuổi Hạt và gói tiến độ bản 3 (alphabet việc 2)

Ngày 2026-12-10, feature. Nguồn: spec `.kiro/specs/alphabet/` (AB-2, AB-Q10, AB-Q12, AB-Q14; design §2, §3; tasks việc 2).
Nhánh `feat/alphabet-age-group` từ `main` `de3d2f1`, một commit.

## Đã làm

- Nhóm tuổi thứ tư **Hạt 🌰** (khoảng 3–4 tuổi): `AgeGroup` thêm `'hat'`; một danh sách `AGE_GROUPS` và hàm `isLittle`
  (Hạt hoặc Mầm) ở `packages/content/src/ages.ts`, thay hai danh sách viết tay ở `settings.ts`, `migrate.ts`.
- Màn tạo hồ sơ và Cài đặt có Hạt đứng đầu; chọn Hạt khi tạo hồ sơ không cần cổng, đổi ở Cài đặt qua cổng. Câu đọc
  `phrases.profileAgeHat`. Tốc độ đọc mặc định 0,8. Giới hạn 15 phút / ngày rồi cổng phụ huynh (`PLAY_LIMIT_MINUTES.hat`).
- Mọi hành vi "trẻ nhỏ" của Mầm áp cho Hạt qua `isLittle`: không quảng cáo (`ads/rules.ts`), đọc tên nút trước khi
  chuyển, chữ to / bàn phím ảo (Mưa Chữ, Hứng Sao), ô to ở Nghe Chọn / Lật Thẻ / Đưa Bit / Viết Lại Từ / Vẽ Kana (class
  `little` thay `.mam` / `.age-mam`). Các bảng cấu hình trò có khoá `hat` = giá trị Mầm.
- Sửa lỗ hổng cũ: màn Tài khoản chỉ có cổng phụ huynh cho Mầm / Chồi; nay mọi hồ sơ không phải Cây.
- Gói tiến độ: `PROGRESS_SCHEMA = 3`; `schemaOf` cho gói hồ sơ Hạt số 3, nhóm khác 2 (AB-Q12). `migrateProgress`,
  `emptyProgress`, `mergeProgress`, đổi nhóm tuổi ở Cài đặt và `updateProfile` đều tính lại. Máy cũ gặp gói Hạt thấy
  `'newer'` (giữ, báo cập nhật), không xoá.
- Máy chủ: không cần migration. Thêm: dòng đã lưu mang gói mới hơn bản máy chủ đang chạy (hạ bản) thì giữ nguyên,
  không ghi đè (`sync.service.ts`). Test API gói Hạt, đổi sang Mầm, gói 4, dòng mới hơn.
- Tài liệu: `AGENTS.md` mục 2.4, `docs/game-design.md` mục 4 (cột Hạt, ghi rõ phần đang làm), `docs/ads.md` mục 4,
  `docs/deploy.md` (máy chủ trước app, hạ bản), `.kiro/specs/mvp-accounts/design.md`, `docs/feature-checklist.md`,
  `docs/ai/00-overview.md`, `tasks.md` việc 2.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Yêu cầu 1.1–1.5, 9.1–9.4 và tasks 2.1–2.5 có code + test: `ages.test.ts`, `littleAges.test.ts`, `migrate/merge/review/mission.test.ts`, `repo/store/storeSync/playTime.test.ts`, `ProfileFormView`, `views` (Cài đặt), `AccountView`, `BuyAdFree`, `ListenView`, `sync.e2e.test.ts`. Góc chữ cái, ba trò: việc 3–7, PR sau |
| 2 | Test xanh | Đạt | content `532 passed`; game `868 passed` (87 file; loại 2 file chỉ hỏng trên Windows do symlink / tar như `main`). Không thêm skip / todo |
| 2a | Độ phủ 100% file bị đổi | Chưa đạt | `node scripts/coverage-changed.mjs origin/main`: 29 / 30 file 100%; `apps/server/src/sync/sync.service.ts` chưa đo vì máy này không có PostgreSQL / Docker. Dòng mới có test `sync.e2e.test.ts` "dòng đã lưu mang gói bản mới hơn"; chờ CI |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch; `pnpm typecheck` 5 gói sạch |
| 3 | Chơi không cần mạng | Đạt | Không thêm file tĩnh; E2E `offline.spec.ts` xanh |
| 4 | Song ngữ, giọng đọc | Đạt | Câu mới `profileAgeHat` nằm trong `phrases` nên có trong `pnpm speech-list` (`collectSpeech`, `speech.ts:156`); đang dùng giọng của máy tới lần chạy `tools/tts` sau |
| 5 | Nhóm tuổi | Đạt | `shared.test.ts`: 9 bảng có đủ 4 khoá, Hạt = Mầm; `littleAges.test.ts` chạy luật quảng cáo cho 4 nhóm; `playTime.test.ts` Hạt 15 phút → cổng |
| 6 | Nội dung bài học | Không đổi | Không đổi dữ liệu bài học |
| 7 | Quảng cáo, mua bán | Đạt | `decide` từ chối Hạt mọi vị trí (`littleAges.test.ts`); `pnpm ads:check` "Đạt: 41 file"; E2E `ads-off.spec.ts` chạy thêm nhóm Hạt; cổng mua Hạt (`BuyAdFree.test.ts`) |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không dữ liệu cá nhân mới (nhóm tuổi vẫn là mã); log máy chủ chỉ mã hồ sơ; cổng phụ huynh Tài khoản cho mọi nhóm trừ Cây |
| 9 | Cấu hình, build | Đạt | Không biến môi trường mới; `pnpm build` xanh, precache 311 mục (9309 KiB, không đổi) |
| 10 | Chạy thật, E2E | Đạt | `CI=1 pnpm exec playwright test`: `114 passed, 8 skipped` (5.4m), khổ máy tính + điện thoại; ảnh: không đổi giao diện ngoài nút Hạt ở màn chọn tuổi |
| 11 | Tài liệu | Đạt | Các file ở "Đã làm"; `tasks.md` việc 2 `[x]` |
| 12 | Self review | Đạt | Đọc lại diff, tự sửa 3 chỗ: cổng Tài khoản khi chưa có hồ sơ giữ như cũ (`!!active`), test cũ dùng `schema: 3` làm "gói mới hơn" đổi sang 4, vòng quảng cáo tắt E2E thêm Hạt |
| 13 | Review + phản biện | Đạt | 1 vòng, không finding Critical / High nên không cần phản biện; Medium / Low đã sửa (bảng dưới) |
| 14 | Bảo mật | Đạt | Lượt riêng: 0 Critical / High / Medium, 1 Low (`updateProfile` chưa tính lại `schema`) đã sửa + test |
| 15 | CI xanh | Chưa đạt | Chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 (đúng sai, test) | `origin/main` + thay đổi chưa commit | 0 | 0 | 4 | 6 | 0 |
| 1 (bảo mật) | như trên | 0 | 0 | 0 | 1 | 0 |

Đã sửa: CSS trẻ nhỏ theo class `little`; test nhận gói Hạt từ máy chủ; test Cài đặt đổi sang Hạt qua cổng; máy chủ không
ghi đè dòng mang gói mới hơn; test gói 4 có thể đỏ thật; test `updateProfile` đủ flush; tài liệu ghi phần đang làm; đoạn
`deploy.md` đặt lại chỗ; đổi tên `isMam` → `little`, `MAM_LABEL_MAX_MS` → `LITTLE_LABEL_MAX_MS`, sửa chú thích.
Chưa sửa (hỏi chủ sản phẩm): Low 7 — Hạt không có quà 1 Đèn Pin / ngày (`record.ts:163`, theo AB-Q5 (a)) mà tạm thời vẫn
chơi trò thường qua trang chủ.

## Còn lại

- Test API máy chủ và độ phủ `sync.service.ts` chỉ chạy ở CI (máy này không có PostgreSQL).
- Lần chạy E2E đầu đỏ 8 test vì ổ C: đầy (`ENOSPC`); chạy lại sau khi có chỗ trống thì xanh.
- Hạt tạm vào trang chủ / bản đồ thường tới khi có góc chữ cái (alphabet việc 5).
- Sau khi bé hết 15 phút, phụ huynh qua cổng mở thêm 20 phút như Mầm (`EXTRA_MINUTES`); spec không nói số này.
- Câu `profileAgeHat` chưa có giọng tạo sẵn: chạy `pnpm speech-list` rồi `tools/tts` ở lần tạo âm thanh sau.
- Thứ tự phát hành: máy chủ trước app cửa hàng (`docs/deploy.md` mục 6).
