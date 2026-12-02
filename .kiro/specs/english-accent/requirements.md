# Tài liệu yêu cầu — Giọng tiếng Anh Anh / Mỹ (english-accent)

> Viết ngày 2026-12-01. Chủ sản phẩm chốt: mặc định giọng **Anh (UK)**, người chơi đổi được sang **Mỹ (US)** trong Cài đặt;
> chuẩn phát âm tham chiếu là Cambridge Dictionary (có cả UK và US). Bốn điểm còn lại chốt cùng ngày theo đề xuất (mục
> "Quyết định đã thống nhất").

## Giới thiệu

Hiện game chỉ có một kiểu giọng tiếng Anh, và trên thực tế là giọng Mỹ: giọng tạo sẵn Kokoro `af_heart` (American) và giọng
máy dự phòng `en-US`. Spec này thêm lựa chọn giọng Anh / Mỹ cho phần tiếng Anh dùng để học, áp cho cả file tạo sẵn lẫn giọng
của máy.

**Ngoài phạm vi:** tạo file âm thanh thật (cần tải mô hình TTS — việc 11 của `phase-0-prototype`); nghe so sánh VieNeu /
Kokoro (Q-17); đổi cách viết (colour / color) — nội dung giữ như hiện có.

### Hiện trạng đã rà trong code (2026-12-01, `main` df8cddf)

- Cài đặt (`apps/game/src/settings.ts:4-14`) có `voices` (giọng chọn cho từng ngôn ngữ), không có accent.
- Chọn file tạo sẵn: `resolveClip` (`apps/game/src/audio/speaker.ts:48`) — giọng người chọn trước, rồi giọng đầu tiên của
  ngôn ngữ có file. Không biết giọng nào là UK / US.
- Giọng máy dự phòng: `pickVoice` (`apps/game/src/audio/browserBackend.ts:15`) dùng mã cố định `en-US` (`:4`), ưu tiên giọng
  chạy trên máy; giọng online chỉ khi có mạng và chữ không riêng tư (CC-3).
- Danh sách giọng tạo sẵn: `tools/tts/voices.json` — tiếng Anh có `en-vieneu-1` và `en-kokoro-heart` (`af_heart`,
  `langCode: a` = Mỹ). Manifest do `build_manifest` (`tools/tts/generate.py`) ghi, không có trường accent.
- Màn Cài đặt (`apps/game/src/views/SettingsView.vue:39-63, 150-157`): mỗi ngôn ngữ một ô chọn giọng và nút "Nghe thử"; câu
  nghe thử tiếng Anh / Nhật không nằm trong danh sách tạo sẵn nên luôn đọc bằng giọng máy.

### Tra cứu bên ngoài (2026-12-01)

| Nguồn | Điều liên quan |
|---|---|
| [Kokoro-82M VOICES.md](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) | Tiếng Anh Anh dùng `lang_code='b'`. Điểm các giọng Anh: `bf_emma` B-, `bf_isabella` C, `bm_george` C, `bm_fable` C, `bm_lewis` D+, `bf_alice` / `bf_lily` / `bm_daniel` D. Giọng Mỹ `af_heart` là A |
| [MDN — SpeechSynthesisVoice.lang](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/lang) | Mã BCP 47 (`en-GB`, `en-US`); một số máy Android trả `en_GB` |

## Quyết định đã thống nhất

| # | Nội dung | Chốt |
|---|---|---|
| QĐ-1 | Giọng mặc định | Anh (UK). Đổi một chỗ: `DEFAULT_ENGLISH_ACCENT` (`apps/game/src/audio/accent.ts`) |
| QĐ-2 | Chuẩn phát âm tham chiếu | Cambridge Dictionary (UK và US) |
| QĐ-3 | Giọng Kokoro UK ứng viên (2026-12-01) | `bf_emma` (`langCode: b`) — điểm cao nhất trong các giọng Anh của Kokoro. Đổi một chỗ: `tools/tts/voices.json` |
| QĐ-4 | VieNeu tiếng Anh (2026-12-01) | Không gắn accent, chỉ dự phòng khi không có giọng đúng accent; xếp loại lại sau khi nghe so sánh Q-17 |
| QĐ-5 | Ai thấy tuỳ chọn (2026-12-01) | Mọi nhóm tuổi, kể cả Mầm; không qua cổng phụ huynh (không ảnh hưởng giới hạn giờ chơi) |
| QĐ-6 | Giọng máy dự phòng (2026-12-01) | Giọng chạy trên máy đứng trước đúng accent (chơi không mạng, không gửi chữ ra ngoài). Hệ quả đã chấp nhận: máy chỉ có giọng `en-US` chạy trên máy (hay gặp ở Chrome trên Windows) thì người chọn UK nghe giọng Mỹ ở phần đọc bằng giọng máy |
| QĐ-7 | Giọng tiếng Anh được tạo (Q-17, content-sources CS-Q21, 2026-12-02) | Chỉ tạo và đóng gói `en-kokoro-emma` (UK), đứng đầu tiếng Anh trong `voices.json`; `en-kokoro-heart` (US) và `en-vieneu-1` để `enabled: false`. Chọn US: web đọc giọng `en-US` của máy, app phát file UK |

## Chờ chốt

Không còn.

## Thuật ngữ

- **Accent:** `uk` (giọng Anh, `en-GB`) hoặc `us` (giọng Mỹ, `en-US`).
- **Giọng chưa xếp loại:** giọng tiếng Anh trong manifest không có `accent` (hiện là VieNeu).

## Yêu cầu

### Yêu cầu 1 — Cài đặt accent

**User story:** Là người học, tôi muốn chọn giọng tiếng Anh Anh hoặc Mỹ để nghe đúng kiểu phát âm mình muốn học.

1. Cài đặt có trường `englishAccent` (`uk` | `us`), mặc định `uk`, lưu theo hồ sơ cùng các cài đặt khác.
2. Cài đặt cũ chưa có trường này, hoặc giá trị lạ, đọc ra `uk`.
3. Màn Cài đặt có hai nút "Giọng Anh (UK)" / "Giọng Mỹ (US)" (cao tối thiểu 48px, `aria-pressed`); mọi nhóm tuổi thấy, không
   qua cổng phụ huynh (QĐ-5).
4. Đổi accent thì bỏ giọng tiếng Anh đã chọn (giọng đó thuộc accent cũ), quay về giọng mặc định của accent mới.
5. Ô chọn giọng tiếng Anh chỉ liệt kê giọng đúng accent đang chọn; giọng chưa xếp loại không hiện (QĐ-4).
6. Tải lại trang vẫn giữ accent đã chọn.

### Yêu cầu 2 — File tạo sẵn theo accent

1. Manifest ghi `accent` cho giọng tiếng Anh có khai báo trong `voices.json`.
2. Đọc một đoạn tiếng Anh: giọng đúng accent đứng trước (giọng người chọn đứng đầu chỉ khi cùng accent), rồi tới giọng tiếng
   Anh khác (giọng người chọn trước, kể cả giọng chưa xếp loại); không có file thì đọc bằng giọng máy.
3. Ngôn ngữ khác giữ cách chọn cũ.
4. `voices.json` có giọng `en-kokoro-emma` (`bf_emma`, `langCode: b`, `accent: uk`); `en-kokoro-heart` gắn `accent: us`.
5. Câu "Nghe thử" của Cài đặt nằm trong danh sách tạo sẵn (`voiceSamples`), để nghe thử đúng giọng tạo sẵn của accent.

### Yêu cầu 3 — Giọng máy theo accent

1. Đoạn tiếng Anh đọc bằng giọng máy: giọng trên máy đúng accent → giọng trên máy tiếng Anh khác → giọng online đúng accent →
   giọng online tiếng Anh khác (QĐ-6). Nhận cả cách viết `en_GB`.
2. Giọng online vẫn chỉ dùng khi có mạng và chữ không riêng tư (CC-3).
