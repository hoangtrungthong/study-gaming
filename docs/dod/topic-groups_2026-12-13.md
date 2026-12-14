# Nhóm chủ đề `topic` (phase-2 việc 13)

- **Ngày:** 2026-12-13.
- **Loại:** feature (kiểu nội dung + dữ liệu nháp, chưa có trò dùng).
- **Nguồn:** spec `phase-2`, việc 13 (P2-Q13 (a), design §4.3, B-1). Không gồm 13.1 `library`, 13.2 `sort`.
- **Nhánh:** `feat/topic-groups`, rẽ từ `origin/main` d1d5e8b. Chưa commit (`git log --oneline d1d5e8b..HEAD` rỗng).

## Đã làm

- `LearnItem.topic?: Topic` và `TOPICS` (mã → tên tiếng Việt, 23 nhóm) ở cuối `packages/content/src/types.ts`:
  - chung en / ja: `animal`, `food`, `color`, `nature`, `family`, `people`, `number`, `greeting`, `household`, `school`,
    `vehicle`, `place`, `play`, `time`, `action`, `describe`, `function` (từ chức năng);
  - IT: `hardware`, `software`, `coding`, `network`, `data`, `safety`.
- `validateDeck` (`packages/content/src/validate.ts`): `topic` không bắt buộc; có mà không phải mã của `TOPICS` thì báo lỗi
  (tra bằng `Object.hasOwn`, `constructor` / `toString` cũng là lỗi).
- **AI gắn nhóm (nháp, chờ chủ sản phẩm duyệt)** cho 278 từ dùng ở vùng 1–5 mỗi đảo (vùng đã duyệt r1–r2 và lô P2-C r3–r5):
  en 100, ja 100, it 78. Chỉ thêm dòng `"topic"` ngay sau `meaningVi`; không đổi chữ nào khác của dữ liệu.
- Bảng duyệt (`tools/content-sources/src/reviewSheet.ts`): cột "Chủ đề" (`ReviewRow.topic`, dạng "Con vật (animal)") ở CSV
  và bảng thẻ Markdown; đầu bảng ghi "Cột Chủ đề do AI gắn (P2-Q13), chờ chủ sản phẩm duyệt" kèm danh sách nhóm. Mã lạ ghi
  nguyên mã.
- Test: `packages/content/src/validate-topic.test.ts` (mã hợp lệ / lạ, tên tiếng Việt, mọi từ của vùng 1–5 có `topic`),
  `reviewSheet.test.ts` (cột, tiêu đề, dòng không phải thẻ để trống, mã lạ).
- Tài liệu: `docs/content-authoring.md` (bảng trường), `docs/ai/00-overview.md`, `docs/feature-checklist.md`, tasks 13 (ghi
  phần dev xong, chưa tick).

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | `LearnItem.topic`, `TOPICS`, kiểm mã (`validate.ts`), gắn cho vùng đã duyệt + lô P2-C, cột bảng duyệt; mỗi điểm có test ở `validate-topic.test.ts`, `reviewSheet.test.ts`. Phần "chủ sản phẩm duyệt" chưa làm (chờ người) |
| 2 | Test xanh | Đạt | Trong Docker, `--maxWorkers=1`: `@study/content` 38 file, 742 passed, 0 failed; `content-sources` 155 passed, 1 failed là `decompress.test.ts` (bzip2 không có trong container, lỗi môi trường đã biết, không liên quan). `apps/game`, `apps/server` không đổi nên không chạy lại |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs d1d5e8b`: `types.ts` 7/7, `validate.ts` 123/123, `reviewSheet.ts` 55/55 |
| 2b | Lint, typecheck | Đạt | `pnpm -r typecheck` 5 gói Done; `pnpm lint` sạch; `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Không đổi | Không thêm file tĩnh; `topic` nằm trong JSON đã đóng gói |
| 4 | Song ngữ, giọng đọc | Không đổi | `topic` không được đọc to, không thêm câu vào `speech-list` |
| 5 | Nhóm tuổi | Không đổi | Chưa có trò dùng `topic` (13.1, 13.2) |
| 6 | Nội dung bài học | Đạt | `validateDeck` sạch (test `content.test.ts`, `validate-topic.test.ts`); `pnpm content-check` mã 0 (báo cáo sinh ra đã xoá); diff dữ liệu chỉ có dòng `"topic"` (en 100, ja 100, it 78) |
| 7 | Quảng cáo, mua bán | Không đổi | Không chạm |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không dữ liệu cá nhân, không gọi dịch vụ ngoài |
| 9 | Cấu hình, build | Không đổi | Không biến mới, không đổi build |
| 10 | Chạy thật, E2E | Không đổi | Người chơi chưa thấy gì (chưa có trò dùng nhóm) |
| 11 | Tài liệu | Đạt | 4 file tài liệu + tasks.md như trên |
| 12 | Self review | Đạt | Đọc lại diff; tự sửa 3 chỗ: mã `home` đổi thành `household` (trùng nghĩa từ en `home`), ja `水` sang `food` (dạy như đồ uống), bảng duyệt tra `TOPICS` bằng `Object.hasOwn` |
| 13 | Review + phản biện | Đạt | 1 vòng, 0 Critical / High (bảng dưới) |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 finding (1 Low thông tin, đã sửa: tra `TOPICS` ở bảng duyệt) |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `d1d5e8b` + thay đổi chưa commit (đúng sai, nội dung, test, thiết kế) | 0 | 0 | 2 | 11 | 0 |
| 1 | Bảo mật | 0 | 0 | 0 | 1 | 0 |

- Medium đã sửa: ja `水` → `food`. Medium còn: từ của vùng đã duyệt (r1–r2, 106 từ) không có trong bảng duyệt draft → liệt
  kê ở phụ lục dưới để chủ sản phẩm duyệt.
- Low đã sửa: mã `home` → `household`; tra `TOPICS` bằng `Object.hasOwn` ở bảng duyệt.
- Low để chủ sản phẩm quyết (mục "Còn lại"): nhóm chỉ 1–2 từ, `birth` → `time`, từ điều khiển (`left`, `start`…) →
  `coding`, kiểm nhóm theo môn, `build-tiers` chưa gắn `topic` cho thẻ mới, bảng `draft-<môn>` chưa sinh lại.

## Còn lại

- Chủ sản phẩm duyệt nhóm (phụ lục; vùng r3–r5 còn ở cột Chủ đề khi sinh lại bảng `review-sheet <môn> --regions 3-5`).
- Bảng `docs/content-review/draft-*.md/.csv` chưa sinh lại (để nhánh lô P2-C sinh, tránh ghi đè lẫn nhau).
- `build-tiers` chưa ánh xạ nhóm CEFR-J sang `TOPICS` cho thẻ mới; test chỉ đòi `topic` ở vùng 1–5.
- Câu hỏi cho chủ sản phẩm: `topic` có bắt buộc với mọi từ không; nhóm có buộc theo môn không (en không dùng `hardware`);
  bộ 23 nhóm (thiếu `body`, `clothes` của design vì chưa có từ); nhóm ít từ (en `greeting`, `vehicle`, `place`, `describe`,
  ja `action`, `place`) có gộp không; có cần gắn `topic` cho mọi từ (kể cả vùng 6+) trước khi làm E1 / I5.

## Phụ lục: nhóm AI gắn (chờ duyệt)

| Môn | Nhóm (số từ) | Từ |
|---|---|---|
| en | | |
| | `food` (2) | apple, egg |
| | `animal` (12) | cat, dog, fish, bird, crab, duck, butterfly, bee, frog, rabbit, snail, pet |
| | `nature` (9) | sun, sea, flower, tree, leaf, grass, rainbow, cloud, rain |
| | `greeting` (1) | hello |
| | `people` (17) | friend, partner, neighbor, man, woman, name, person, age, girl, Miss, character, guy, Mr., spy, Mrs., foreigner, interviewer |
| | `vehicle` (1) | boat |
| | `number` (6) | one, two, three, four, five, number |
| | `color` (12) | red, blue, green, yellow, pink, purple, orange, black, white, brown, color, gray |
| | `function` (12) | the, and, of, a, in, it, you, he, for, they, that, we |
| | `family` (24) | child, family, parent, mother, father, kid, wife, son, husband, brother, baby, daughter, sister, grandma, grandpa, cousin, grandmother, uncle, aunt, mum, dad, mom, grandfather, grandparent |
| | `place` (1) | home |
| | `time` (2) | birth, date |
| | `describe` (1) | favorite |
| ja | | |
| | `animal` (7) | ねこ, いぬ, さかな, とり, うさぎ, パンダ, ライオン |
| | `food` (28) | りんご, いちご, みかん, 水, コーヒー, パン, ケーキ, バナナ, トマト, ジュース, ミルク, ラーメン, あさごはん, おかし, おちゃ, おべんとう, ぎゅうにゅう, くだもの, こうちゃ, ごはん, さとう, しお, たべもの, たまご, とりにく, にく, のみもの, やさい |
| | `nature` (3) | 山, 木, さくら |
| | `school` (4) | 本, 先生, ペン, ノート |
| | `action` (1) | 食べます |
| | `greeting` (2) | こんにちは, ありがとう |
| | `number` (3) | ひとつ, ふたつ, いくつ |
| | `people` (6) | 友達, 男, 男の子, 女, 女の子, 人 |
| | `play` (3) | ボール, ピアノ, ギター |
| | `vehicle` (2) | バス, タクシー |
| | `place` (1) | ホテル |
| | `household` (6) | カメラ, テレビ, おさら, カップ, ちゃわん, はし |
| | `family` (18) | あに, あね, いもうと, お母さん, おじいさん, おじさん, お父さん, おとうと, おにいさん, おねえさん, おばあさん, おばさん, かぞく, こども, りょうしん, おくさん, かてい, きょうだい |
| | `color` (13) | あお, あおい, あか, あかい, いろ, きいろ, きいろい, くろ, くろい, 白, 白い, ちゃいろ, みどり |
| | `function` (3) | あそこ, あの, あれ |
| it | | |
| | `hardware` (23) | CPU, RAM, keyboard, mouse, screen, printer, speaker, headphones, microphone, camera, smartphone, battery, charger, desktop computer, laptop, tablet, computer case, touchscreen, home row, hardware, drive, number row, scroll wheel |
| | `data` (12) | file, folder, information, information processing, text, sound, image, data, tree diagram, directory tree, subfolder, multimedia |
| | `coding` (17) | code, command, program, step, forward, left, right, turn, repeat, goal, start, stop, loop, bug, debug, algorithm, error |
| | `software` (12) | double-click, drag and drop, application software, software, presentation software, icon, slide, mouse pointer, copy, freeware, slide transition, word processor |
| | `network` (9) | internet, web page, hypertext, keyword, search engine, website, wifi, information search, search tool |
| | `safety` (5) | personal information, copyright, information security, privacy, password |
