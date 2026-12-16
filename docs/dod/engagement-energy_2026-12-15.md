# Đèn Năng Lượng (engagement phần 4)

Ngày 2026-12-15, feature, spec `.kiro/specs/engagement/` (Yêu cầu 4, design §6 cùng các ghi chú "chốt 2026-12-15", việc
4.1–4.3; EN-Q7…Q12 chốt (a)). Chủ sản phẩm chốt 2026-12-15: trừ đèn lúc xong màn, không ngắt giữa màn; hết đèn chỉ chặn màn
chưa xong. Nhánh `feat/engage-energy` tách từ `main` sau khi merge PR #97, chưa commit.

## Đã làm

- `packages/content/src/progress/energy.ts`:
  - `energyActive`: chỉ Cây, `energyOn !== false`.
  - `energyLevel`: chỉ màn của vùng, gồm màn trùm.
  - `lampsNow`, `minutesToNextLamp`: hồi 1 đèn mỗi 30 phút. Giờ máy lùi thì không hồi thêm, số phút nói ra tối đa 30.
    Mốc hỏng hoặc xa hơn 1 ngày trong tương lai thì coi như đầy.
  - `spendLamps`: 1 đèn mỗi từ sai, không dưới 0. `refillLamps`: nạp đầy.
- `record.ts`: `recordLevel` trừ đèn ở màn vùng, nạp đầy khi xong phần 1 của lượt ôn. Chỉ khi `energyActive`.
- App, `src/progress/energy.ts`:
  - `energyOn`, `lampsLeft`, `lampsEmpty`, `tickEnergy` (chỉ đổi khi số đèn đổi).
  - `energyBlocks`: hết đèn thì chặn màn có trạng thái khác `done`.
  - `lampsSpeech`, `energyChange`, `energyNoteText` / `energyNoteSpeech`.
- `components/EnergyLamps.vue`: nút "🔋 n /5" có nhãn đọc màn hình. Chạm thì Tomo đọc số đèn, số phút tới đèn sau, cách nạp
  đầy.
  - Hiện ở trang chủ (Cây), hàng công cụ của đảo, và thanh đầu trò khi chơi màn có tính đèn (`playingLamps`).
- Chặn khi hết đèn:
  - `App.playLevel` (nhiệm vụ, màn trùm, Màn tiếp) và `IslandView.tapLevel` báo bằng giọng Tomo.
  - "Màn tiếp" ẩn khi màn sau bị chặn. Màn đã xong vẫn chơi lại được.
- Lời nhắc hết đèn:
  - Ở đảo có kèm nút "Ôn tập" (`reviewState` dùng chung với `ReviewButton`).
  - Ở trang chủ chỉ có chữ.
- Bảng kết quả (`resultEnergyKey`):
  - Báo "Bạn mất n Đèn Năng Lượng. Bạn còn x Đèn Năng Lượng." hoặc "Đèn Năng Lượng đã nạp đầy rồi!"; hết đèn thì báo luôn lời
    nhắc.
  - Tomo đọc sau lời kết quả, trước lời mời Đèn Pin, một lần.
  - "Chơi lại" xoá lời báo của lượt trước.
- Câu đọc mới: `energyName`, `energyHave`, `energyLost`, `energyUnit`, `energyNext`, `energyMinutes`, `energyFull`,
  `energyExplain`, `energyEmpty`, `energyRefilled`.
- Công tắc của bố mẹ (`parent-energy`) đã có từ phần 1.
- Tài liệu cập nhật: tasks 4.1–4.3, design §6, `docs/ai/00-overview.md`, `docs/feature-checklist.md`.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Yêu cầu 4.1–4.4 và 2 điểm chốt 2026-12-15 đều có code và test: `energy.test.ts` (content), `EnergyLamps.test.ts`, `IslandView.test.ts`, `HomeView.test.ts`, `App.test.ts` ("Đèn Năng Lượng"), `adComponents.test.ts`, `e2e/energy.spec.ts`. Màn trùm chưa thắng đi chung luật `state !== 'done'` với màn đã vượt (có test); nội dung hiện chưa có màn trùm thật nên chưa test riêng |
| 2 | Test xanh | Đạt | Content `vitest run`: 955 passed. App chạy theo nhóm thư mục (cả bộ một lần bị OOM trên máy): App + components + IslandView + HomeView + littleAges 287, views 179, progress 123, games 600, các thư mục còn lại 378; 0 đỏ. Không thêm `skip` / `todo` |
| 2a | Độ phủ 100% file bị đổi | Đạt | Có `--coverage.include` cho từng file: `energy.ts` (content + app), `record.ts`, `phrases.ts`, `App.vue`, `ResultPanel.vue`, `GameHud.vue`, `ReviewButton.vue`, `nextStep.ts`, `EnergyLamps.vue`, `map.ts`, `IslandView.vue`, `HomeView.vue`: đều 100% dòng. CI chạy `coverage:changed` |
| 2b | Lint, typecheck | Đạt | `pnpm lint` sạch, `pnpm typecheck` sạch (content, server, game, tools) |
| 3 | Chơi không cần mạng | Đạt | Không gọi mạng, đèn nằm trong gói tiến độ. Không thêm file tĩnh. `e2e/offline.spec.ts` nằm trong lượt E2E 66 passed |
| 4 | Song ngữ, giọng đọc | Đạt | Mọi chữ mới đều được Tomo đọc (`lampsSpeech`, `energyNoteSpeech`, lời nhắc). Số đọc bằng `numberSegments`. `pnpm speech-list` có các câu `energy*`. Chưa chạy `tools/tts`, đang dùng giọng của máy |
| 5 | Nhóm tuổi | Đạt | Chỉ Cây. Test: Chồi không có đèn, không bị trừ; Cây tắt công tắc thì không có đèn (unit, component, App) |
| 6 | Nội dung bài học | Không đổi | Không đổi bộ từ / câu hỏi |
| 7 | Quảng cáo, mua bán | Đạt | Không bán đèn, không quảng cáo để hồi đèn (review bảo mật xác nhận EN-Q11). Lời mời Đèn Pin vẫn như cũ, chờ sau lời báo đèn. "Màn tiếp" (có quảng cáo toàn màn hình) ẩn khi màn sau bị chặn |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gửi thêm dữ liệu, không log. Đèn hỏng thì coi như đầy, không làm hỏng việc ghi màn |
| 9 | Cấu hình, build | Đạt | Không thêm biến. `pnpm build` xanh, gồm PWA |
| 10 | Chạy thật, E2E | Đạt | `e2e/energy.spec.ts` (Cây sai → hết đèn → màn chưa xong bị chặn, màn đã xong chơi lại được → ôn → nạp đầy), desktop + phone, ảnh `energy-lost`, `energy-empty`, `energy-refilled`. Lượt E2E liên quan: energy, map, review, play, layout, goal, skip, offline, parent = 66 passed |
| 11 | Tài liệu | Đạt | Tasks 4.1–4.3 đã đánh dấu, design §6 ghi điểm chốt, `docs/ai/00-overview.md`, `docs/feature-checklist.md` |
| 12 | Self review | Đạt | Tự sửa 3 chỗ sau khi xem ảnh E2E: số đèn "1/5" trùng dạng tiến độ "1/4" (tách "/5" nhỏ), 🔋 của lời nhắc rơi xuống dòng riêng, dòng "Tomo nói" chép lại lời nhắc |
| 13 | Review + phản biện | Đạt | 1 vòng, 3 reviewer (đúng sai; test + thiết kế; hiệu năng + offline + nội dung). 0 Critical / High nên không cần phản biện. Đã sửa các Medium / Low (bảng dưới) |
| 14 | Bảo mật | Đạt | Reviewer riêng: 0 Critical / High, 1 Medium, 1 Low. Đã sửa Low và phần đèn của Medium; phần gộp dữ liệu ghi ở "Còn lại" |
| 15 | CI xanh | Chưa đạt | Chưa push, chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `main` + thay đổi chưa commit, 3 chiều chung | 0 | 0 | 7 | 14 | 0 (không có C/H) |
| 1 | Bảo mật | 0 | 0 | 1 | 1 | 0 |

Đã sửa:

- "Chơi lại" còn hiện lời báo đèn cũ.
- Lời "màn mới" sai luật (chơi lại màn đã xong cũng trừ): đổi thành "màn trên bản đồ".
- Hết đèn đọc "còn không đèn": giờ báo luôn lời nhắc. Chữ và lời đọc khớp nhau (bỏ "/5").
- E2E kiểm chặn bằng điều kiện chắc chắn (Tomo đã đọc lời nhắc).
- Thêm test màn đã vượt bị chặn, công tắc tắt thì lời nhắc ẩn, "Màn tiếp" còn khi màn sau đã xong.
- Gom `reviewState` và `lampsEmpty` về một chỗ. `EnergyNote` chuyển vào `nextStep.ts`. Nút dùng `var(--touch)`.
- Đồng hồ đèn chỉ đổi khi số đèn đổi.
- Số phút tối đa 30. Mốc hỏng hoặc xa trong tương lai không làm hỏng việc ghi, không khoá đèn.

## Còn lại

- Bảo mật, Medium, chưa sửa: các trường gộp "bản sửa sau cùng" (`energy`, cài đặt…) tin `updatedAt` ở tương lai. Máy đặt giờ
  sớm hơn rồi đồng bộ thì bản đó thắng mọi bản sau cho tới ngày đó.
  - Phần đèn đã giảm: mốc xa hơn 1 ngày thì coi như đầy.
  - Muốn chặn hẳn phải kẹp mốc ở máy chủ / `stamp()` cho mọi trường. Đây là đổi chung ngoài phần 4, cần người dùng quyết.
- Low, chưa sửa:
  - Lời báo đèn so số đèn trước / sau khi ghi. Nếu máy khác đồng bộ chen vào đúng lúc đó, lời báo có thể sai. Dữ liệu vẫn đúng.
  - Chỉnh giờ máy lùi rồi tiến lại có thể hồi đèn sớm. Đây là giới hạn của việc tính theo giờ máy.
  - Nhãn đọc màn hình của nút đèn ghép chữ "còn … trên …" trong component.
- ~~`energyEmpty` dài 3 câu, đọc lại mỗi lần chạm màn bị chặn.~~ Đã làm ở nhánh `fix/energy-tap-phrase`: lượt chạm đọc câu ngắn
  `energyEmptyTap` (chủ sản phẩm chốt 2026-12-15), xem `docs/dod/energy-tap-phrase_2026-12-15.md`.
- Chưa tạo giọng thu sẵn cho các câu `energy*` (`tools/tts`). Máy không có giọng tiếng Việt sẽ không đọc được, giống phần 3.
- Màn trùm: nội dung hiện chưa có màn trùm thật, chưa có test riêng ngoài luật chung.
