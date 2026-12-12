# Bàn phím của Mầm trong Mưa Chữ và Viết Lại Từ (phase-2 việc 5.1, 5.2)

Ngày 2026-12-12, feature. Nguồn: `.kiro/specs/phase-2/` (requirements P2-Q9 (b), P2-Q10 (a), Yêu cầu 4; design §2.6;
tasks 5.1, 5.2). Nhánh `feat/little-keyboard`, rẽ từ `origin/main` `1093655`. Chưa commit: phiên chính commit và push.
Việc 5.3 (công tắc "QWERTY cho Mầm" trong Cài đặt) không thuộc phần này vì Cài đặt đang được viết lại ở PR #55.

## Đã làm

- `apps/game/src/games/keyboardMode.ts`: hàm `littleKeyboard(doc, settings)`.
  - Trả `'qwerty'` khi cả ba điều sau đúng: `isLittle(ageGroup)`, `qwertyDone(doc)` (bài `typing-l17` có sao), và
    `settings.littleQwerty !== false`.
  - Các trường hợp còn lại trả `'letters'`, kể cả khi chưa có hồ sơ (`doc === null`).
- `RainView.vue` và `WriteView.vue`:
  - Vẫn giữ điều kiện cũ để hiện bàn phím trên màn: trẻ nhỏ trong Mưa Chữ, `WRITE_CONFIG.virtualKeyboard` trong Viết Lại Từ.
  - Bên trong điều kiện đó, chọn `QwertyKeyboard` (có `backspace`, không truyền `highlight`) hoặc `VirtualKeyboard`.
  - Đọc `activeDoc` của `progress/store.ts`.
  - Ô nhập vẫn `readonly` / `inputmode="none"`. Hai hàm `press` / `backspace` dùng lại như cũ.
  - Tiếng Nhật: gõ romaji vào ô. Phần chấm và xem trước かな không đổi.
- Vùng mưa co theo chiều cao còn lại nhờ bố cục flex sẵn có (`.sky { flex: 1 }`). Không cần sửa CSS.
- E2E `apps/game/e2e/little-keyboard.spec.ts`, kèm helper `editSavedDocs` trong `e2e/helpers.ts`. Helper này sửa gói tiến
  độ đã lưu để có sao bài 17, vì màn Luyện gõ chưa có ở bản này.
- Tài liệu:
  - `tasks.md`: đánh dấu 5.1, 5.2.
  - `docs/game-design.md`: bảng nhóm tuổi ở mục 4, và đoạn ngoại lệ UI-7.
  - `docs/feature-checklist.md`: W1, W2.
  - `docs/ai/00-overview.md`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | **Yêu cầu 4.1 (P2-Q9 (b), P2-Q10 (a)):** bảng nhóm × xong chặng × công tắc trong `keyboardMode.test.ts` (27 test).<br>**Yêu cầu 4.2:** dùng chung `QwertyKeyboard`, phím cần gõ không sáng, vùng mưa không bị che (E2E). Tiếng Nhật gõ romaji trúng hạt (`RainView.test.ts`) và được chấm đúng (`WriteView.test.ts`).<br>**Yêu cầu 4.3:** Chồi / Cây không đổi (test ở cả hai màn) |
| 2 | Test xanh | Đạt | **Vitest game (Docker, `--maxWorkers=2`):** `108 files, 1121 passed`, 0 đỏ, không `skip`.<br>**Sau khi sửa kiểu trong 3 file test:** chạy lại `keyboardMode`, `rain`, `write`: `6 files, 75 passed` |
| 2a | Độ phủ 100% file bị đổi | Đạt | `node scripts/coverage-changed.mjs origin/main`:<br>• `RainView.vue` 130/130<br>• `WriteView.vue` 85/85<br>• `keyboardMode.ts` 0/0 (một biểu thức return; clover không ghi dòng, bảng test chạy đủ nhánh)<br>Kết quả: "mọi file bị đổi phủ 100%" |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm typecheck` (game, server, content-sources), `pnpm format:check` đều sạch |
| 3 | Chơi không cần mạng | Không đổi | Không có tài nguyên mới; code nằm trong bundle đã precache (`precache 455 entries`) |
| 4 | Song ngữ, giọng đọc | Không đổi | Không thêm câu đọc. Lời đọc của hai trò giữ nguyên |
| 5 | Nhóm tuổi | Đạt | Có test cho cả 4 nhóm × xong / chưa xong chặng × công tắc (thiếu / bật / tắt). Mầm vẫn không đếm giờ. Chồi / Cây vẫn gõ bằng bàn phím máy |
| 6 | Nội dung bài học | Không đổi | Không sửa dữ liệu bài học |
| 7 | Quảng cáo, mua bán | Không đổi | Không đụng tới quảng cáo hay mua bán |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gọi mạng, không log, không lưu phím đã gõ. Chỉ đọc `activeDoc` và `settings` có sẵn |
| 9 | Cấu hình, build | Đạt | `pnpm build` thoát 0, có PWA. Không thêm biến môi trường, không thêm thư viện |
| 10 | Chạy thật, E2E | Đạt | **`playwright --project=desktop --project=phone --workers=1`:** `little-keyboard`, `play`, `layout` (write / rain), các ca Viết Lại Từ của `mvp-games`: `32 passed`. Sau khi thêm kiểm bố cục Viết Lại Từ, chạy lại `little-keyboard`: `4 passed`.<br>**Ảnh:** `rain-mam-qwerty-{phone,desktop}.png`, `write-mam-qwerty-{phone,desktop}.png`. Đã xem ảnh khổ điện thoại: vùng mưa nằm trọn trên ô gõ và bàn phím |
| 11 | Tài liệu | Đạt | `tasks.md`, `docs/game-design.md` mục 4, `docs/feature-checklist.md`, `docs/ai/00-overview.md` |
| 12 | Self review | Đạt | Tự sửa 3 chỗ trước khi review:<br>• Kiểu literal `bestStars` trong test<br>• Ép kiểu `GameDoc` trong test (vue-tsc báo)<br>• Bộ lọc từ của `RainView.test.ts`: chỉ lấy từ gõ được bằng a–z, vì romaji của ー ra `-` |
| 13 | Review + phản biện | Đạt | 1 vòng, 1 reviewer gộp mọi chiều (đúng sai, test, bố cục, E2E). Không có Critical / High nên không cần phản biện, không cần vòng 2. Xem bảng dưới |
| 14 | Bảo mật | Đạt | Đã xem riêng phần bảo mật trong cùng lượt review: 0 finding.<br>• Code game không thêm đường mạng, log hay dữ liệu cá nhân.<br>• `editSavedDocs` chỉ dùng trong E2E, chạy trên kho của trình duyệt test |
| 15 | CI xanh | Chưa đạt | Chờ CI: chưa commit, chưa push |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff origin/main` + file mới (đúng sai, test, bố cục, E2E, bảo mật) | 0 | 0 | 2 | 6 | — |

**Đã sửa sau vòng 1:**
- E2E Viết Lại Từ: thêm kiểm thẻ đề và ô gõ nằm trên bàn phím, bàn phím nằm trong màn.
- `editSavedDocs`: không mở DB khi chưa có (tránh tạo DB rỗng). Báo lỗi rõ khi chưa có file. Ghi trong comment rằng hàm sửa mọi hồ sơ.

**Hai finding Medium chưa sửa,** chờ chủ sản phẩm (xem "Còn lại"):
- Từ có `-` / `'`.
- Từ có dấu cách trong Mưa Chữ.

**Low không sửa:**
- `WriteView.press` so số chữ romaji với vị trí かな khi tự thêm dấu cách. Hiện không ảnh hưởng vì không có cách đọc tiếng Nhật nào có dấu cách.
- Ô `.` của `Mr.` không tô xong. Lỗi này đã có từ trước.
- Kiểm "không sáng phím" luôn đúng vì màn không truyền `highlight`.
- Chưa có unit test QWERTY cho các ca: hạt rơi thì xoá ô, Enter, và chuỗi đúng → ẩn bàn phím → `next`. Các nhánh này dùng code cũ và đã được test với bàn phím chữ.

## Còn lại

**Cần chủ sản phẩm quyết.** Design §2.6 không nói về ký tự không phải chữ trên QWERTY.
- QWERTY chỉ có a–z và ⌫, còn `normalizeLatin` vẫn giữ `-` và `'`. Vì vậy các từ như `T-shirt`, `o'clock`, `double-click`
  không gõ được bằng QWERTY.
- Bàn phím chữ cũ có phím `-` / `'`, nên đây là bước lùi:
  - Mưa Chữ: hạt luôn rơi.
  - Viết Lại Từ: trẻ không qua được từ đó, kể cả khi đã hiện cả từ. Chỉ có thể thoát màn.
- Hiện chưa gặp được: các vùng đã phát hành (`released-level-ids.json`) không có từ nào như vậy. Từ loại này nằm ở vùng
  draft (vd. `en-r52`, `it-r4`).
- Cách sửa có thể chọn:
  - (a) Trên QWERTY tự chèn ký tự không phải chữ, như Viết Lại Từ đang tự chèn dấu cách.
  - (b) Khi so đáp án, bỏ qua `-` và `'`.
  - (c) Thêm phím `-` / `'`.
- Cần quyết trước khi duyệt các vùng đó.

**Có từ trước, không do thay đổi này.** Mưa Chữ không tự thêm dấu cách, với cả bàn phím chữ lẫn QWERTY. Vì vậy Mầm không
bao giờ phá được hạt có cụm từ (`last name`, `dining room`, nhiều từ IT). Vùng đã phát hành không có từ như vậy. Nên quyết
cùng điểm trên.

**Việc 5.3:** công tắc `littleQwerty` chưa có trên giao diện. Phụ huynh chưa tắt được QWERTY cho tới khi 5.3 xong (sau PR #55).
Người chơi cũng chưa thể tới trạng thái QWERTY cho tới khi màn Luyện gõ ra (việc 3), nên hai việc này nên ra cùng bản.

**Chưa kiểm:**
- Điện thoại xoay ngang (≈ 844 × 390): phím vẫn 48 px nên vùng mưa thấp.
- Thử trên máy thật thuộc việc 7.
