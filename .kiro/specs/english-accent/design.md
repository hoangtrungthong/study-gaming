# Thiết kế — Giọng tiếng Anh Anh / Mỹ (english-accent)

## 1. Tổng quan các lớp

| Lớp | File | Thay đổi |
|---|---|---|
| Kiểu chung | `apps/game/src/audio/accent.ts` (mới) | `EnglishAccent`, `ENGLISH_ACCENTS`, `DEFAULT_ENGLISH_ACCENT = 'uk'`, `ACCENT_TAG` (uk → `en-GB`, us → `en-US`), `isEnglishAccent` |
| Cài đặt | `apps/game/src/settings.ts` | `Settings.englishAccent`; `parseSettings` lấy `uk` khi thiếu / sai |
| Chọn file | `apps/game/src/audio/speaker.ts` | `VoiceInfo.accent?`, `SpeakerOptions.englishAccent?`, `resolveClip(..., englishAccent?)` |
| Giọng máy | `apps/game/src/audio/browserBackend.ts` | `createBrowserBackend(getEnglishAccent)`, `pickVoice` theo thứ tự ở Yêu cầu 3 |
| Nối | `apps/game/src/audio/index.ts` | truyền `settings.englishAccent` cho backend và `Speaker` |
| Màn hình | `apps/game/src/views/SettingsView.vue` | nút UK / US, lọc giọng tiếng Anh theo accent, đổi accent thì xoá `voices.en` |
| Nội dung | `packages/content/src/speech.ts` | `voiceSamples` (câu Nghe thử), thêm vào `collectSpeech` |
| Công cụ âm thanh | `tools/tts/voices.json`, `generate.py` | `accent` trong voices.json và manifest; giọng `en-kokoro-emma` |

## 2. Dữ liệu

- `Settings.englishAccent: 'uk' | 'us'` nằm trong `settings` của gói tiến độ (hồ sơ). Không đổi `schema`: gói cũ thiếu trường
  thì `parseSettings` điền `uk`. Đồng bộ nhiều máy đi theo cả khối `settings` như các trường khác (`mergeProgress`: bản ghi
  sau thắng cả khối). Hệ quả đã biết: máy chạy bản cũ (chưa có trường này) đổi bất kỳ cài đặt nào thì sau đồng bộ accent về
  `uk` ở mọi máy.
- Giọng tiếng Anh đã lưu mà khác accent đang chọn (vd. chọn `en-kokoro-heart` trước khi có tuỳ chọn, rồi accent mặc định
  `uk`): `resolveClip` không ưu tiên giọng đó, ô chọn hiện "Mặc định" cho khớp với giọng thật sự phát.
- Manifest: `voices[].accent?: 'uk' | 'us'`. `accent` không nằm trong khoá định danh file (`VOICE_IDENTITY_KEYS`), nên gắn
  accent cho giọng đã có không đổi tên file, không phải tạo lại.

## 3. Thứ tự chọn

`resolveClip` xếp giọng cùng ngôn ngữ theo hạng `(khác accent ? 2 : 0) + (là giọng người chọn ? 0 : 1)`, rồi lấy giọng đầu
tiên có file. Chỉ áp cho tiếng Anh khi có `englishAccent`; giọng chưa xếp loại tính là khác accent.

`pickVoice` (giọng máy): trên máy + đúng mã → trên máy + tiếng Anh → online + đúng mã → online + tiếng Anh. Online = có mạng,
chữ không riêng tư, `localService = false`.

## 4. Màn hình

Trong khung "Giọng đọc", trên các ô chọn giọng: hai nút cạnh nhau (lưới 2 cột, cao ≥ 48px, `aria-pressed`, nhóm
`aria-label="Giọng tiếng Anh"`). Ô "Tiếng Anh" ghi "Mặc định" khi manifest có bất kỳ giọng tiếng Anh nào (kể cả chỉ có giọng
chưa xếp loại, vì vẫn phát file dự phòng), "Giọng của máy" khi không có.

## 5. Offline

Không thêm loại file mới. File của `en-kokoro-emma` (khi tạo) nằm ở `audio/<giọng>/` như các giọng khác và được tải sẵn theo
manifest (`warmAudioCache`).

## 6. Test

- Unit: `settings.test.ts` (mặc định, cài đặt cũ, giá trị lạ), `speaker.test.ts` (thứ tự theo accent, `Speaker` đổi file khi
  đổi accent), `browserBackend.test.ts` (en-GB / en-US, giọng trên máy trước accent, `en_GB`), `index.test.ts` (nối cài đặt),
  `views.test.ts` (nút, lọc, xoá giọng, Mầm không qua cổng), `speech-mvp.test.ts` (`voiceSamples` có trong danh sách),
  `tools/tts/test_generate.py` (manifest giữ `accent`).
- E2E `apps/game/e2e/play.spec.ts`: mặc định UK, Nghe thử đọc `en-GB`, đổi sang US đọc `en-US`, tải lại vẫn giữ.
