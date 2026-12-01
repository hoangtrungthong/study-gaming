# Giọng tiếng Anh Anh / Mỹ (spec english-accent)

Ngày 2026-12-01. Feature theo spec `.kiro/specs/english-accent/` (QĐ-1…QĐ-6, Yêu cầu 1–3) và kịch bản `docs/game-design.md`
mục 10.3, 12.1. Nhánh `feat/english-accent` từ `main` df8cddf, chưa commit (người dùng commit khi duyệt). Chưa ghép `main`
mới (có mvp-android, PR #8): `audio/speaker.ts` sẽ xung đột, phần accent gói trong `resolveClip` (một hàm xếp hạng) để dễ ghép.

## Đã làm

- **Cài đặt** `englishAccent` (`uk` mặc định | `us`), lưu theo hồ sơ; cài đặt cũ / giá trị lạ đọc ra `uk`
  (`apps/game/src/settings.ts`, kiểu chung ở `apps/game/src/audio/accent.ts`).
- **Màn Cài đặt:** hai nút "Giọng Anh (UK)" / "Giọng Mỹ (US)" (cao 48px, `aria-pressed`), mọi nhóm tuổi, không cổng phụ huynh;
  ô giọng tiếng Anh chỉ liệt kê giọng đúng accent; đổi accent thì bỏ giọng tiếng Anh đã chọn; giọng đã lưu khác accent hiện
  "Mặc định".
- **File tạo sẵn:** `resolveClip` ưu tiên giọng đúng accent (giọng người chọn đứng đầu khi cùng accent), rồi giọng tiếng Anh
  khác, rồi giọng máy. Ngôn ngữ khác không đổi.
- **Giọng máy:** `pickVoice` chọn `en-GB` / `en-US` theo accent, giọng chạy trên máy luôn trước (QĐ-6), giữ CC-3 (chữ riêng tư
  không tới giọng online), nhận `en_GB`.
- **Công cụ âm thanh:** `voices.json` gắn `accent` (`en-kokoro-heart` us, mới `en-kokoro-emma` = `bf_emma` uk), VieNeu không
  gắn (QĐ-4); `generate.py` ghi `accent` vào manifest và báo lỗi accent sai.
- **Nghe thử** dùng `voiceSamples` (`packages/content/src/speech.ts`), có trong `pnpm speech-list` (1082 đoạn) để nghe đúng giọng
  tạo sẵn.

## Checklist

| # | Mục | Kết quả | Bằng chứng / thiếu gì |
|---|---|---|---|
| 1 | Đúng yêu cầu | Đạt | Yêu cầu 1–3, QĐ-1…6 có code và test; `tasks.md` 0–9 xong |
| 2 | Test xanh | Đạt | `pnpm -r test:coverage`: content 328 passed, game 503 passed, 0 đỏ, không `skip` / `todo`; `tools/tts` `python -m unittest` Ran 16 tests, OK |
| 2a | Độ phủ 100% file bị đổi | Đạt | `pnpm coverage:changed`: 7 / 7 file 100% |
| 2b | Lint, typecheck | Đạt | `pnpm lint`, `pnpm typecheck`, `pnpm format:check` sạch |
| 3 | Chơi không cần mạng | Đạt | Không thêm loại file; file giọng mới đi theo manifest + `warmAudioCache` như cũ; giọng máy ưu tiên giọng trên máy; `offline.spec.ts` xanh |
| 4 | Song ngữ, giọng đọc | Đạt | Câu Nghe thử vào `pnpm speech-list` (1082 đoạn). **Chưa tạo âm thanh thật** (không tải mô hình TTS theo brief): đang dùng giọng của máy `en-GB` / `en-US` |
| 5 | Nhóm tuổi | Đạt | Tuỳ chọn hiện cho mọi nhóm, test nhóm Mầm đổi accent không qua cổng (`views.test.ts`) |
| 6 | Nội dung bài học | Đạt | Không đổi từ / câu. Giọng `bf_emma` thuộc Kokoro-82M (Apache-2.0), dùng thương mại được |
| 7 | Quảng cáo, mua bán | Không đổi | Diff không chạm quảng cáo / mua bán |
| 8 | Dữ liệu trẻ em, bảo mật | Đạt | Không gọi mạng mới; `pickVoice` chỉ dùng giọng online khi có mạng và chữ không riêng tư (test CC-3 giữ nguyên, reviewer kiểm) |
| 9 | Cấu hình, build | Đạt | `pnpm build` xanh; không biến môi trường mới; bước tạo giọng UK ghi ở `docs/audio.md` |
| 10 | Chạy thật, E2E | Đạt | `CI=1 pnpm e2e`: 54 passed (máy tính + điện thoại), gồm test mới ở `play.spec.ts` (mặc định UK đọc `en-GB`, đổi US đọc `en-US`, tải lại vẫn giữ) và ảnh `settings-accent` |
| 11 | Tài liệu | Đạt | Spec `english-accent`, `docs/game-design.md` 10.3 + 12.1, `docs/audio.md`, `docs/feature-checklist.md`, `docs/ai/00-overview.md`, ghi chú việc 11 `phase-0-prototype` |
| 12 | Self review | Đạt | Tự sửa 3 chỗ: dòng thiếu phủ ở `audio/index.ts` (thêm test), chữ "Mặc định" / "Giọng của máy" khi chỉ có giọng chưa xếp loại, câu Nghe thử chưa có trong danh sách tạo sẵn |
| 13 | Review + phản biện | Đạt | 1 vòng (bảng dưới): 0 Critical / High nên không cần phản biện; đã sửa Medium và 3 / 4 Low |
| 14 | Bảo mật | Đạt | Lượt riêng chiều riêng tư / bảo mật trong cùng reviewer: không có finding |
| 15 | CI xanh | Chưa đạt | Chưa push — chờ CI |

## Review

| Vòng | Phạm vi | Critical | High | Medium | Low | Bị phản biện bác |
|---|---|---|---|---|---|---|
| 1 | `git diff main` + file mới (đúng sai; riêng tư / bảo mật) | 0 | 0 | 1 | 4 | — |

Đã sửa: Medium (giọng đã lưu khác accent làm ô chọn sai), Low e2e có thể qua mà không phát Nghe thử, Low test để lộ cài đặt
sang test sau, Low `accent` gõ sai không báo lỗi. Low còn lại ghi ở design §2 (xem dưới).

## Còn lại

- **Tạo file giọng Anh** `en-kokoro-emma` khi tạo âm thanh thật (`phase-0-prototype` việc 11), nghe so sánh, rồi xếp loại
  VieNeu tiếng Anh (Q-17).
- **Hệ quả đã chấp nhận (QĐ-6):** máy chỉ có giọng `en-US` chạy trên máy thì người chọn UK nghe giọng Mỹ ở phần đọc bằng giọng
  máy.
- **Đồng bộ với bản cũ:** máy chạy bản chưa có `englishAccent` đổi cài đặt thì sau đồng bộ accent về `uk` (design §2).
- **Ghép `main`:** xung đột dự kiến ở `apps/game/src/audio/speaker.ts` (`findClip` / `clipUrl` của mvp-android) — người điều
  phối gỡ.
- **CI:** chờ push.
