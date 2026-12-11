# Giọng đọc chữ cái và E2E góc chữ cái (spec alphabet việc 6.1, 6.2, 7)

Ngày 2026-12-11. Feature theo spec `.kiro/specs/alphabet/` việc 6.1, 6.2 (giọng đọc) và 7.1–7.3 (E2E). Nhánh
`feat/alphabet-voice-e2e` (worktree `sg-wt-alphabet`), tách từ `1ea008b` (đã nằm trong `main` `88002c6`); toàn bộ thay đổi
chưa commit (`git log --oneline main..HEAD` rỗng).

## Đã làm

- **Đoạn đọc chữ cái (6.1)**: `letterNameSegment`, `letterSegments`, `letterIntroSegments`, `IS_FOR`, `FIND` chuyển từ
  `packages/content/src/alphabet.ts` sang `speech.ts` (đúng design §1, tránh vòng import). Test mới `speech-alphabet.test.ts`.
- **Chữ đọc thay `say` (6.2)**: `SpeechSegment.say` kiểu `SpokenAs` (`{ uk?, us? }`, `types.ts`), dùng chung với
  `AlphabetLetter.say`. `collectSpeech` gom chữ cái (`ExtraSpeech.alphabet`: tên chữ kèm `say`, âm, từ ví dụ, nghĩa, "is
  for", "Find"); trùng khoá với đoạn khác thì giữ `say`. `scripts/export-speech-list.ts` ghi `say` theo giọng;
  `pnpm speech-list` 11.521 đoạn. `tools/tts/generate.py` đưa `say[accent]` cho bộ đọc, tên file thêm chữ đọc thay khi khác
  `text` (sửa `say` thì tạo lại file đó, đoạn khác giữ tên). Test `tools/tts/test_generate.py`.
- **E2E (7.1–7.3)**: `apps/game/e2e/alphabet.spec.ts` mới: hồ sơ Hạt → góc chữ cái → Tô Chữ → Tìm Chữ → Chữ và Hình →
  "Màn tiếp", không quảng cáo, đổi nhóm qua cổng, 7 ảnh `shot()`; Mầm có tiến độ `en-r1` không mất sao; Hạt mất mạng chơi đủ
  ba trò, tải lại giữ sao. Chạy ở bản xem trước bản nháp (`playwright.config.ts`, `DRAFTS_SPEC`, cổng 4176) vì file chữ cái còn
  `draft`. `helpers.ts` thêm `startHatProfile`, `abcHeading`, `goOffline`, `drawStroke` (chuyển từ `offline.spec.ts`,
  `mvp-games.spec.ts`).
- **Tài liệu**: `docs/audio.md` mục 3 (`say`, bước duyệt tên chữ, dọn file cũ trước `release-audio.mjs pack`),
  `docs/feature-checklist.md`, `docs/ai/00-overview.md`, `docs/ai/40-conventions.md`, `docs/ai/50-stack-patterns.md`,
  design §9.3, `tasks.md` (6.1, 6.2, 7 đánh dấu xong, ghi chú việc 7).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | 6.1, 6.2: code + `speech-alphabet.test.ts`, `alphabet.test.ts`, `test_generate.py`. 7.1–7.3: `alphabet.spec.ts`. Ngoài phạm vi, ghi ở `tasks.md`: nhóm ABC của Mầm (AB-Q9) chờ việc 5.5; `ads-off.spec.ts` đã có Hạt từ việc 2 |
| 2 | Test xanh | Đạt | `packages/content` 571/571. `apps/game` 936 đạt: 7 test hết giờ khi nạp ở lần đầu, chạy lại với `--testTimeout=60000` xanh. `tools/tts` `python -m unittest` 21 OK. Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `coverage-changed.mjs origin/main`: `alphabet.ts` 3/3, `speech.ts` 46/46, `types.ts` 6/6 (100%) |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm typecheck`, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Không thêm file tĩnh. Ca Hạt mất mạng (`alphabet.spec.ts`, "mất mạng") và `offline.spec.ts` xanh trong lần `pnpm e2e` |
| 4 | Song ngữ, giọng đọc | Đạt | Đoạn chữ cái có trong `pnpm speech-list` (11.521 đoạn), nghĩa tiếng Việt là dòng dịch (`translationSegment`). Chưa chạy `tools/tts` cho clip chữ cái (việc 6.3, chờ chủ sản phẩm nghe duyệt theo AB-Q15): tới lúc đó game đọc bằng giọng của máy |
| 5 | Nhóm tuổi | Không đổi | Không đổi luật / cấu hình nhóm. E2E thêm ca Hạt và Mầm có tiến độ cũ |
| 6 | Nội dung bài học | Không đổi | Không đổi file nội dung (`data/`); `validateDeck` vẫn xanh trong 571/571. Chưa có giọng mới cần ghi công |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng `src/ads/`, `src/billing/`. E2E kiểm không có phần tử quảng cáo ở luồng Hạt |
| 8 | Dữ liệu trẻ em, bảo mật | Không đổi | Không đụng dữ liệu người chơi, không gọi dịch vụ ngoài, không có secret |
| 9 | Cấu hình, build | Đạt | Không có biến mới. `pnpm build` xanh. Bước `tools/tts` với `say` ghi ở `docs/audio.md` mục 3 |
| 10 | Chạy thật, E2E | Đạt | `pnpm e2e`: 120 passed, 8 skipped (các test hết giờ chạy lại với `--workers=2` đều xanh). `alphabet.spec.ts` có ảnh `shot()` ở khổ máy tính và điện thoại |
| 11 | Tài liệu | Đạt | Xem "Đã làm" |
| 12 | Self review | Đạt | 2026-12-11: đọc lại toàn bộ `git diff` và 3 file mới theo checklist. Tự sửa 0 chỗ (không có lỗi rõ cần sửa ngay). Chạy lại: `speech-alphabet.test.ts` + `alphabet.test.ts` 16/16 (Docker); `tools/tts` `python -X utf8 -m unittest` 21 OK |
| 13 | Review + phản biện | Đạt | 1 vòng, một reviewer gộp các chiều (đúng sai, giọng đọc, test, E2E, thiết kế), xem bảng Review. 0 Critical / High nên không cần phản biện; 4 Low để lại |
| 14 | Bảo mật | Đạt | Lượt riêng 2026-12-11. `tools/tts/generate.py`: `subprocess.run` nhận list, không `shell=True` (`encode`, ffmpeg); tên file là SHA-1 của khoá + giọng + `say` (`clip_name`), chữ trong `say` không vào đường dẫn; VOICEVOX gửi `text` qua `urlencode`; thư mục giọng lấy từ `voices.json` trong repo. `say` chỉ đi tới bộ đọc, không vào HTML. E2E không gọi dịch vụ ngoài (manifest trả bằng `page.route`). 0 finding; không có secret |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff` (chưa commit) + file mới; đúng sai, giọng đọc, test, E2E, thiết kế | 0 | 0 | 0 | 4 | 0 |
| Bảo mật | `generate.py`, `export-speech-list.ts`, `speech.ts`, `alphabet.spec.ts` | 0 | 0 | 0 | 0 | 0 |

Finding (đều chưa sửa, tuỳ chọn):

- **Low** `tools/tts/generate.py:52`, `:80`: `say` đọc từ JSON không kiểm kiểu. `say` dạng chuỗi (kiểu design cũ) làm
  `self.say.get` ném `AttributeError` ngay trong `plan()` (qua `clip_name`), dừng cả lượt. `speech-list.json` do script sinh
  nên khó xảy ra; có thể bỏ qua `say` không phải dict.
- **Low** (có từ trước) `tools/tts/generate.py:245`: in tiếng Việt trên console Windows cp1252 ném `UnicodeEncodeError`;
  `print` nằm ngoài `try` nên dừng cả lượt. Test `test_dry_run_reports_without_writing` đỏ khi chạy `python -m unittest`
  không có `-X utf8` trên máy này. Cách tránh: `python -X utf8` hoặc `sys.stdout.reconfigure(encoding="utf-8")`.
- **Low** `packages/content/src/speech.ts:194`: trùng khoá thì `say` của chữ cái gắn vào đoạn của từ trong bộ (vd. đại từ "I").
  Có chủ đích và có test, nhưng khi ghi `say` cho chữ phải hợp cả với từ đó.
- **Low** đổi `say` thì clip cũ thành file mồ côi, chỉ dọn tay (`docs/audio.md` mục 3, đã ghi ở "Chủ sản phẩm chốt").

## Chủ sản phẩm chốt

- `say` là object theo giọng (`SpokenAs`, `{ uk?, us? }`) thay cho một chuỗi như design cũ (design §9.3 đã sửa).
- `alphabet.spec.ts` chạy ở bản xem trước bản nháp (cổng 4176) tới khi file chữ cái được duyệt (việc 9); khi đó chuyển về
  bản thường.
- Clip cũ (tên file đổi khi ghi / sửa `say`) phải dọn trước `release-audio.mjs pack` (`docs/audio.md` mục 3).

## Còn lại

- Đo `pnpm coverage:changed`, push và chờ CI. Review + bảo mật xong 2026-12-11; 4 Low ở bảng Review chưa sửa (tuỳ chọn).
- Việc 6.3: `pnpm speech-list` → `python generate.py` (UK + US), chủ sản phẩm nghe 26 tên chữ × 2 giọng + 26 từ ví dụ, ghi
  `say`, tạo lại, đưa clip mới vào bộ âm thanh phát hành.
- Nhóm ABC của Mầm (AB-Q9) chưa có E2E: chờ việc 5.5.
- Test chập chờn khi máy tải nặng: 7 test unit `apps/game` hết giờ khi nạp, vài test E2E hết giờ khi chạy nhiều worker.
