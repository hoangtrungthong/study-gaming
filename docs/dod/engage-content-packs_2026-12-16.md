# Gói nội dung tải về (engagement phần 6, việc 6.2)

Sửa 2026-12-17: thêm bản sửa sau review vòng 1 (1 High, 10 Medium, Low) và 4 điểm chủ sản phẩm chốt 2026-12-17 (design §8.12).
Sửa lần 2 cùng ngày: bản sửa sau review vòng 2 (1 High, 6 Medium, 9 Low, 3 ghi chú bảo mật).
Sửa lần 3 cùng ngày: bản sửa sau review vòng 3 (3 Medium, 8 Low) và gộp `origin/main` (36cbf68) vào nhánh.

Ngày 2026-12-16 (xong 2026-12-17), feature, spec `.kiro/specs/engagement/` (design §8.1–§8.12, việc 6.2; CP-Q1…Q13, SP-1…SP-3
đã chốt 2026-12-16). Nhánh `feat/engage-packs` tách từ `origin/main` (3707e4f), chưa commit.

## Đã làm

- `packages/content`: lớp phủ nội dung `contentOverlay.ts` và các getter `deckOf`, `regionsOfSubject`, `allRegions`,
  `sentenceDeckOf`, `effectiveReleasedLevelIds`. Luật tiến độ (`unlock`, `alphabet`, `themeWeek`, `wordOfDay`, `mission`,
  `review`, `skipTest`, `srs`, `migrate`) đọc qua các getter này nên thấy được vùng của gói. `packs/`: định dạng gói, đọc chặt
  (`parse.ts`), kiểm chữ ký ECDSA P-256 bằng WebCrypto (`crypto.ts`), `PACK_KEYS` **rỗng** (`keys.ts`), gộp gói (`install.ts`:
  thay vùng `draft`, giữ vùng `reviewed`, thêm từ / câu mới, mã màn theo `seq`), kiểm nội dung trên máy (`validate.ts`), gói chờ
  tải (`select.ts`), `data/packs.json` + test (`registry.ts`).
- `tools/content-sources`: lệnh `pack`, `pack-voice`, `pack-keygen`, `pack-sign`, `catalog-sign`. Hai lệnh ký đọc đường khoá từ
  `PACK_SIGNING_KEY`; `pack-keygen` từ chối ghi khoá vào trong repo. Ghi ra `dist-packs/` (đã gitignore).
- `apps/game/src/packs/`:
  - `installer.ts`: gộp gói lúc khởi động (trước khi nạp tiến độ, `bootstrap.ts`). Cờ `tomo.packs.booting` tắt gói mới nhất
    sau một lần khởi động lỗi.
  - Kiểm `catalog.json` mỗi ngày một lần khi mở trang chủ. Yêu cầu là `GET` trơn: `credentials: 'omit'`, `no-referrer`, không có
    mã máy / mã hồ sơ.
  - Tự tải khi Wi-Fi (`@capacitor/network`, web dùng `navigator.connection`). Kiểm chỗ trống, tải tiếp được khi đứt giữa
    chừng, kiểm cỡ + SHA-256, kiểm nội dung trên máy, rồi đổi một lần sang `tomo.packs.v1`.
  - Thu hồi gói. Chặn danh mục cũ phát lại (`issuedAt`).
  - `manager.ts` dùng `contentVersion` để màn hiện vùng mới ngay.
- Âm thanh của gói:
  - `audio/index.ts` gộp manifest (CP-Q13 (a)). Giọng chỉ gói có thì ẩn ở bộ chọn, vẫn ghi công.
  - Đường `packs/…` phát bằng URL `blob:` từ Cache Storage (`clipSource.ts`). `warmAudioCache` không tải và không xoá âm thanh
    gói. Service worker không bắt `/packs/`.
- Tomo báo vùng mới một lần cho mỗi gói ở trang chủ: `phrases.newContent` + tên đảo + `newContentEnd`. **Chữ chờ chủ sản phẩm
  duyệt.**
- Góc phụ huynh có thẻ "🆕 Nội dung mới" (`PacksCard.vue`): danh sách "Nội dung mới đã cài" và nút "Tải (N MB)" (SP-3).
- Phát hành:
  - Caddy `handle /packs/*` (`docker/caddy/Caddyfile`): thư mục gói `immutable` 1 năm, `catalog.json` / `.sig` `no-cache`, CORS
    cho `https://localhost`, chỉ GET.
  - `docker-compose.prod.yml` gắn `deploy/packs`.
  - `VITE_PACKS_ORIGIN` trong `apps/game/.env.example`.
  - `docs/deploy.md` mục 7b (khoá, phát, thu hồi, đổi khoá, SP-2) và `README.md`.
- `capacitor.config.ts` thêm `@capacitor/network` vào `NATIVE_PLUGINS`; đã `cap sync android`.

### Sửa sau review vòng 1 (2026-12-17)

- **High:** gói không hợp với bản app từng bị tải đủ rồi mới bỏ, và không được nhớ. Hậu quả: Wi-Fi tải lại mỗi lần mở trang chủ,
  nút "Tải (N MB)" hiện mãi.
  - Nay thứ tự là: `pack.json` + chữ ký, rồi `packCompatible` (`requires`, `minContent`, trò; chưa tải tệp nào), rồi
    `content.json` + `validatePack`, rồi mới tải âm thanh.
  - Gói bị từ chối nhớ trong `tomo.packs.v1` (`rejected`: `id` + `seq` + `size` + `appContentKey`). Gói đó không tải lại và không
    tính vào cỡ chờ, tới khi dòng danh mục đổi hoặc bản app đổi.
  - Gói `requires` gói bị từ chối cũng bị từ chối.
- **Medium:**
  - Mỗi lần ghi trạng thái đọc lại bản mới nhất (`update`), nên lời báo của Tomo ghi giữa lượt tải không mất.
  - Thu hồi gỡ luôn gói `requires` nó, ngay trong lần chạy.
  - `validatePack` gộp thử như `installPacks`: dữ liệu đóng gói + gói đang bật + gói này.
  - Trần byte: danh mục 256 KB, chỉ mục 1 MB, chữ ký 256 B, mỗi tệp đúng cỡ. Đọc theo luồng, dừng khi vượt trần, từ chối sớm
    theo `Content-Length`.
  - Bước dọn âm thanh không xoá đường `packs/`. Lúc khởi động, gói mất âm thanh bị bỏ để tải lại.
  - Bố mẹ bấm "Tải" khi lượt tự động đang chạy: chờ lượt đó xong rồi chạy lượt của bố mẹ.
  - Xoá tệp theo danh sách trong chỉ mục; chỉ duyệt khoá của bộ nhớ đệm khi chỉ mục đã mất, và không chờ việc đó lúc khởi động.
- **Low đã làm:**
  - Tệp tạm: kiểm lại băm trước khi dùng lại.
  - So `size` của chỉ mục với cỡ ghi trong danh mục.
  - Mã nội dung theo mẫu `CONTENT_ID_PATTERN`, có trần số phần tử.
  - Caddy chỉ phục vụ đúng các dạng đường của gói, đường khác trả 404 (`nosniff` đã có cho cả site).
  - `pack-keygen`: so theo đường thật (junction / symlink không lách được); deploy.md có ghi chú quyền tệp trên Windows.
  - Khoá thử E2E chỉ nhận ở `vite build --mode e2e-packs`; mọi bản build khác có khoá thử thì lỗi.
  - Trình duyệt báo mất mạng thì không gọi máy phát.
  - Tải 4 tệp cùng lúc.
  - Xoá tệp của gói vừa bị tắt lúc khởi động.
  - Cache Storage lỗi tạm lúc khởi động thì giữ gói (không coi là mất).
  - `planVoicePacks` bỏ gói đã thu hồi.
  - deploy.md: chép thư mục gói trước, danh mục sau cùng; xoá thư mục gói bị thu hồi; ghi ngoại lệ `immutable` khi đổi khoá.
  - E2E thêm cookie trước khi kiểm yêu cầu gói không mang cookie.
  - `storePolicy.test.ts` quét thêm `audio/clipSource.ts` và `audio/index.ts`.
- **Chủ sản phẩm chốt 2026-12-17:**
  - (a) Từ của gói thay từ trong app khi chỉ vùng `draft` dùng từ đó (`mergePacks`).
  - (b) Gói ký bằng khoá sau này cho thôi dùng vẫn giữ, chỉ gỡ khi thu hồi (giữ nguyên hành vi, đã ghi tài liệu).
  - (c) Cờ quay lui xoá khi màn đầu tiên hiện (`App.vue` → `onFirstScreenShown`).
  - (d) Tomo báo vùng mới cả ở góc chữ cái của Hạt.
  - Ghi ở design §8.12 và `docs/game-design.md` §12.1.

### Sửa sau review vòng 2 (2026-12-17)

- **High:** byte của mọi tệp âm thanh từng nằm trong bộ nhớ tới khi tải xong cả gói. Nay mỗi tệp ghi vào bộ nhớ tạm rồi bỏ byte
  ngay (`fetchFile` chỉ trả `ok` / `bad` / `network`); cùng lúc tối đa 4 tệp. `content.json` đọc lại từ bộ nhớ tạm.
- **Medium:**
  - Lượt tự động gặp mất mạng giữa lúc tải một gói thì không thử lại gói đó trong ngày (`tried` trong `tomo.packs.v1`); bố mẹ
    bấm "Tải" thì thử ngay.
  - Hàm đọc / kiểm (`parsePackIndex`, `packCompatible`, `parsePackContent`, `validatePack`, chữ ký) ném lỗi thì từ chối gói,
    không coi là mất mạng. `readLevel` kiểm kiểu từng trường của màn.
  - `mergePacks`: chỉ thay từ có trong dữ liệu đóng gói; từ một gói trước đã thêm thì gói sau không thay (CP-Q8).
  - Quay lui: bật gói lỗi lúc khởi động thì tắt ngay gói mới nhất và gói `requires` nó, bật lại phần còn lại. Cờ chỉ xoá khi màn
    đầu dựng mà không component nào báo lỗi (`trackRenderErrors` → `app.config.errorHandler`, xoá cờ sau `nextTick`). Giữ chốt
    (c): xoá ở màn đầu tiên dựng được, kể cả màn chọn hồ sơ.
  - Khởi động không liệt kê cả bộ nhớ âm thanh: hỏi `match` đúng các khoá của gói, mỗi đợt 64.
- **Low:**
  - Xoá tệp lúc khởi động chạy sau, không chặn màn đầu; xoá theo danh sách chỉ ở bộ nhớ chính của tệp + bộ nhớ tạm.
  - Gói `requires` một gói chưa bật lần này thì chưa tải (không từ chối mãi); gói chờ `requires` gói vừa bị từ chối bỏ khỏi
    danh sách chờ ngay.
  - Nhận danh mục thì dọn tệp tạm của gói không còn chờ tải.
  - Một tệp sai thì không bắt đầu tải tệp mới.
  - Lượt tải chờ việc xoá tệp lúc khởi động xong (không xoá nhầm tệp vừa tải lại).
  - Câu chữ: sửa gói = gói mã mới (đợt mới), không phải cùng mã `seq` mới (`state.ts`, deploy.md, design §8.12); test cũ đổi tên
    thành ca phòng thủ, thêm ca gói mã mới.
  - `onHomeShown` bắt lỗi của lượt kiểm tự động.
- **Bảo mật:**
  - Danh mục ghi `issuedAt` muộn hơn giờ máy quá 1 ngày (`CATALOG_CLOCK_SKEW_MS`) thì bỏ. Danh mục ký bằng khoá khác và cho
    khoá của danh mục đã nhận thôi dùng thì nhận dù cũ hơn (`catalogKeyId`).
  - Nội dung gói: chỉ chép các trường đã biết của vùng / màn / từ / câu / giọng, kiểm kiểu từng trường.
  - Tải với `redirect: 'error'`.
  - Caddy luôn gửi `Vary: Origin` dưới `/packs/`.
  - `pack-sign` / `catalog-sign` không ký khi khoá ký nằm trong `retiredKeys` của `packs.json`.

### Sửa sau review vòng 3 (2026-12-17)

- **Medium:**
  - Ghi một tệp vào bộ nhớ đệm lỗi (hết chỗ) giữa lúc tải: mọi việc tải dừng, lượt tải chỉ kết thúc khi các việc đang chạy đã
    xong (không còn tải ngầm sau đó).
  - Không mở được kho tiến độ lúc khởi động cũng giữ cờ quay lui như lỗi dựng màn (`startupFailed` → `noteStartupError`).
  - Bảo mật: thứ tự trong `PACK_KEYS` là thứ tự đổi khoá; danh mục chỉ được cho thôi dùng khoá đứng trước khoá ký nó, không bao
    giờ chính khoá ký, sai thì bỏ cả danh mục. Ghi ở design §8.4, §8.12, deploy.md (khoá dự phòng đặt sau khoá đang dùng),
    `keys.ts`.
- **Low:**
  - Design §8.12: lỗi màn đầu (hay kho tiến độ) không do gói mà lặp lại thì mỗi lần mở tắt thêm một gói; máy có giờ chậm quá 1
    ngày không nhận lệnh thu hồi tới khi giờ máy đúng lại.
  - Bật gói lỗi lúc đang chạy (vừa cài, hoặc bật lại sau thu hồi): tắt gói đó (hoặc gói mới nhất còn lại), bật lại phần còn lại
    (`applySafely`, dùng chung với lúc khởi động).
  - `validatePack` gộp thử xếp theo `seq` như lúc bật (`activeSeqs`).
  - Khởi động: hàm đọc `pack.json` / `content.json` trong bộ nhớ ném lỗi thì bỏ gói để tải lại; chỉ lỗi Cache Storage mới bỏ qua
    lần này.
  - Gói chờ tải cần một gói đang bật mà lần này chưa đọc được: không tính vào nút "Tải (N MB)", lượt tải bỏ qua (không xin chỗ,
    không ghi log).
  - Bảo mật: kiểm phát lại làm lại ngay lúc ghi trạng thái (hai thẻ cùng mở).
  - Bảo mật: lỗi đường truyền (chữ ký sai, chỉ mục / tệp quá cỡ, tệp sai SHA-256) không còn nhớ là từ chối: tính là một lần tải
    hỏng, lượt tự động thử lại tối đa một lần mỗi ngày (`tried`), bố mẹ bấm thì thử ngay. Dữ liệu đã ký mà không dùng được (không
    hợp với bản app, chỉ mục / nội dung sai) vẫn vào `rejected`. Chữ ký `pack.json` kiểm trước khi đọc chỉ mục.
- **Gộp `origin/main`:** nhánh chưa có commit riêng nên tiến thẳng (fast-forward) lên `origin/main` 36cbf68; phần chưa commit đặt
  lại lên trên. Xung đột ở 5 file, giữ ý cả hai bên:
  - `design.md` §8.12 (bên kia không có đoạn này);
  - `tasks.md` 6.2 (giữ `[x]` và ghi chú của việc này);
  - `docs/game-design.md` §12.1 (giữ cả dòng "Câu ví dụ thứ hai" và dòng gói nội dung);
  - `playwright.config.ts` (giữ `second-example-draft` trong `DRAFTS_SPEC` và các dự án gói);
  - `progress/migrate.ts` (giữ `allRegions` của việc này và `weekStart` của bên kia).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Mỗi điểm của design §8.1–§8.12 có code và test: content `src/packs/packs.test.ts` + `registry.test.ts`; app `src/packs/*.test.ts` (installer 37 test, có ca từ chối sớm + nhớ, tải lại khi danh mục / bản app đổi, thu hồi kéo theo gói phụ thuộc, trần byte, lời báo giữa lượt tải, bố mẹ bấm khi lượt tự động đang chạy, mất âm thanh lúc khởi động); tools `pack.test.ts`, `packCli.test.ts`; E2E `e2e/packs.spec.ts`. 4 điểm chủ sản phẩm chốt 2026-12-17 đã làm và có test (`mergePacks`, `onFirstScreenShown`, `AlphabetHomeView.test.ts`) |
| 2 | Test xanh | Đạt (trừ 3 đỏ có sẵn) | Sau bản sửa vòng 3 và gộp `origin/main`: content 60 file, 1074 passed; tools 27 file, 220 passed; app `src` 157 file, 1689 passed. Lượt trước, cả app (gồm `scripts`): 3 ca đỏ, đều có sẵn trên `main` ở `apps/game/scripts` (`release-audio`, `split-audio-pack`): Windows không cho tạo symlink (EPERM) và `tar` lỗi. Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `vitest run src --coverage` của app (sau bản sửa vòng 3 và gộp `origin/main`): 157 file, 1689 passed. Sau đó `node scripts/coverage-changed.mjs origin/main`: "Đạt: mọi file bị đổi phủ 100%" (52 file của app, content, tools). `realDeps` / tạo installer lười trong `manager.ts` (gọi API trình duyệt thật) có `v8 ignore` kèm lý do, đã phủ bằng E2E `packs.spec.ts` |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch (đã sửa 1 lỗi biến thừa); `pnpm typecheck` sạch ở 5 gói; prettier `--check` sạch trên các file đổi |
| 3 | Chơi không cần mạng | Đạt | E2E gói: cài xong, tắt mạng, tải lại, vùng gói còn và tên vùng phát bằng `blob:`. Sau bản sửa vòng 3 và gộp `origin/main`: `e2e/offline.spec.ts`, máy tính + điện thoại: 14 passed trên bản build mới (vòng 1: offline + parent / layout / map / house 56 passed) |
| 4 | Song ngữ, giọng đọc | Đạt | `newContent` / `newContentEnd` ở `phrases.ts`, có trong `pnpm speech-list` (12188 đoạn, 2 câu mới có mặt). Chưa có file giọng tạo sẵn: đang đọc bằng giọng máy. Tên vùng của gói: âm thanh đi trong gói |
| 5 | Nhóm tuổi | Đạt | Không đổi luật theo nhóm tuổi. Lời báo đọc ở trang chủ mọi nhóm và ở góc chữ cái của Hạt (chốt 2026-12-17). Nút tải chỉ có ở Góc phụ huynh, sau cổng phụ huynh. E2E age / progress / skip / energy / goal / review / week-board: 36 test, 35 passed lần đầu. Ca phone "Rương ngày (learning-loop §5)" đỏ khi máy tải nặng (không thấy nút Đèn Pin); chạy riêng 3/3 passed |
| 6 | Nội dung bài học | Đạt | App chạy lại `validatePack` (vùng, từ, câu, mê cung…) trên máy trước khi bật gói. Lệnh `pack` chỉ nhận vùng `reviewed` có mã phát hành. Thử: mọi vùng draft en (50) / ja (32) / it (4) đóng gói đều qua kiểm |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm quảng cáo / mua. Gói miễn phí; chữ ký không dùng làm "khoá mở" (design §8.11.3) |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | `src/packs/storePolicy.test.ts`: mã gói không có `v-html` / `innerHTML` / `eval` / `new Function` / `import()` động; không có header, cookie, `deviceId`, `profileId`, `userAgent`; cả app chỉ một `v-html` (QR chuyển khoản). Test installer kiểm `credentials: 'omit'`. E2E kiểm yêu cầu gói không có cookie, `authorization`, query. Không có khoá thật: E2E tạo cặp khoá mỗi lượt; `PACK_KEYS` rỗng |
| 9 | Cấu hình, build | Đạt | `VITE_PACKS_ORIGIN` có trong `.env.example` (trống). `pnpm build` xanh (game precache 504 mục, admin, server, content). README thêm dòng lệnh gói và `src/packs/` |
| 10 | Chạy thật, E2E | Đạt (trừ máy thật) | Sau bản sửa vòng 3 và gộp `origin/main`: `e2e/packs.spec.ts` × `packs-desktop` + `packs-phone`: 10 passed (bản build `--mode e2e-packs`, cổng riêng 4183; offline ở 4184). Ngày `issuedAt` của danh mục trong spec dời về 2026 (luật mới bỏ danh mục ghi ngày tương lai). Ảnh `parent-packs`, `packs-map`. **Chưa thử trên máy Android thật** (`@capacitor/network`, Cache Storage của WebView, phát `blob:`) |
| 11 | Tài liệu | Đạt | `tasks.md` 6.2 [x]; design §8.12 (ghi chú khi làm + 4 điểm chốt 2026-12-17); `docs/game-design.md` §12.1; `docs/deploy.md` 7b; `docs/content-authoring.md` mục 10; `docs/feature-checklist.md`; `docs/ai/00-overview.md`; `AGENTS.md`; `README.md` |
| 12 | Self review | Đạt | Đọc lại toàn bộ diff theo checklist, **tự sửa 6 chỗ**: biến thừa trong test (lint); thiếu `@capacitor/network` trong `NATIVE_PLUGINS` nên `cap sync` bỏ plugin; sai chữ ký `editSavedDocs` trong E2E; CRLF + định dạng ở 30 file; regex test chính sách bắt nhầm chú thích "không v-html"; đoạn SP-2 trong deploy.md ghi điều spec không nói |
| 13 | Review + phản biện | Đạt | 3 vòng (bảng Review); vòng 3 không còn Critical / High, các Medium / Low đã sửa |
| 14 | Bảo mật | Đạt | Vòng 1 (0C/0H/1M/8L), vòng 2 (0C/0H/1M/2L, 3 ghi chú), vòng 3 (0C/0H/1M/3L, ghi chú) đều đã sửa; ghi chú để lại ở "Còn lại" |
| 15 | CI xanh | Chưa đạt | Chờ CI (chưa commit, chưa push) |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `main...` (chưa commit), chiều đúng sai | 0 | 0 | 5 | 9 | – |
| 1 | cùng phạm vi, offline + test + thiết kế | 0 | 1 | 4 | 8 | 0 / 3 (High: 3/3 STANDS) |
| 1 | cùng phạm vi, bảo mật (mục 14) | 0 | 0 | 1 | 8 | – |
| 2 | bản sửa vòng 1 (chưa commit), chiều đúng sai | 0 | 1 | 5 | 7 | 0 / 3 (High: 2/3 STANDS, 1 chỉ cãi mức) |
| 2 | cùng phạm vi, bảo mật (mục 14) | 0 | 0 | 1 | 2 | – (thêm 3 ghi chú) |
| 3 | bản sửa vòng 2 (chưa commit), chiều đúng sai | 0 | 0 | 2 | 5 | 0 |
| 3 | cùng phạm vi, bảo mật (mục 14) | 0 | 0 | 1 | 3 | 0 (thêm ghi chú) |

High vòng 1 đứng sau 3 phản biện. Một phản biện thu hẹp: trò lạ đã bị bỏ ở `pack.json` (`isKnownGame`), nhưng gói vẫn nằm trong
danh sách chờ nên mỗi lần vào `pack.json` + chữ ký đều tải lại. Đã sửa: nhớ gói bị từ chối (mục "Sửa sau review vòng 1").

High vòng 2 (byte âm thanh giữ tới hết gói): 2/3 phản biện giữ High, 1 cho là Medium (gói thật khoảng 10–20 MB, chưa thấy lỗi trên
máy), không ai bác lỗi. Đã sửa (mục "Sửa sau review vòng 2").

## Còn lại

- **Khoá (chủ sản phẩm):** chạy `pack-keygen` 2 lần, chép 2 khoá công khai vào `PACK_KEYS`, cất khoá riêng + bản `age` ngoài repo
  (`docs/deploy.md` mục 7b). Trước bước này app không nhận gói nào.
- **Phát gói thật:** chờ máy ảo / tên miền (CC-21 / CC-22). Caddyfile mới **chưa được Caddy kiểm** vì Docker không chạy trên máy
  dev lúc làm (`caddy validate` chưa chạy).
- **SP-2:** người giữ tài khoản Google Play xem lại Data safety và xếp hạng nội dung khi phát bản app đầu tiên biết tải gói. Bản
  iOS: đối chiếu nguyên văn Apple 5.1.4.
- **Thử tay trên máy Android thật:** `@capacitor/network`, Cache Storage của WebView, phát `blob:`.
- Câu `newContent` / `newContentEnd` chờ chủ sản phẩm duyệt chữ, rồi tạo âm thanh.
- Các lựa chọn của lệnh `pack` (design §8.12, `docs/content-authoring.md` mục 10) chờ chủ sản phẩm xem lại.
- **Chỗ đọc thẳng dữ liệu đóng gói, không thấy gói** (review vòng 1, chưa sửa trong việc này):
  - `decor.ts` (đồ thưởng theo vùng);
  - Góc Luyện Gõ (typing);
  - emoji SVG của từ mới trong gói (từ của gói hiện emoji của máy).
- `IslandView` không theo `contentVersion`: gói cài lúc đang mở bản đồ đảo thì phải rời đảo vào lại mới thấy vùng mới.
- Ghi chú bảo mật vòng 3, để nguyên:
  - nhánh `res.body` rỗng (đọc `arrayBuffer` rồi mới so trần);
  - lúc khởi động app tin nội dung trong Cache Storage (không kiểm lại chữ ký / băm);
  - gói ký bằng khoá sau này thôi dùng vẫn giữ tới khi thu hồi (chốt (b)).
- Lỗi màn đầu (hay kho tiến độ) không do gói mà lặp lại mỗi lần mở thì mỗi lần mở tắt thêm một gói (chốt (c) + §8.7).
- Giờ máy chậm hơn giờ thật quá 1 ngày thì máy bỏ danh mục mới (coi là ghi ngày tương lai) tới khi giờ máy đúng lại.
- `path_regexp` của Caddy không dùng `{n}` (Caddyfile đọc `{…}` là placeholder), nên khớp lỏng hơn mẫu của app; app vẫn kiểm đủ.
- `cap sync android` cũng thêm `capacitor-plugin-cdv-purchase` vào `android/*.gradle`: plugin đã có trong `NATIVE_PLUGINS` từ
  trước, nhưng file Gradle trên `main` chưa sync.
- E2E trên Windows: Playwright treo lúc tắt máy chủ xem trước nó tự bật. Lượt chạy treo để lại tiến trình giữ cổng 4173 / 4174 /
  4176 / 4177. Kết quả E2E ở trên chạy bằng máy chủ xem trước tự bật ở cổng khác (4179, 4180), cùng lệnh build như
  `playwright.config.ts`; config tạm đã xoá.
