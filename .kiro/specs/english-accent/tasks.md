# Kế hoạch triển khai — Giọng tiếng Anh Anh / Mỹ (english-accent)

Nhánh `feat/english-accent` từ `main` (df8cddf). Mỗi việc kèm test; file code bị đổi đạt 100% dòng (`pnpm -r test:coverage`
rồi `pnpm coverage:changed`). Không tải mô hình TTS.

- [x] 0. Hỏi chủ sản phẩm 4 điểm chờ chốt; ghi vào "Quyết định đã thống nhất" và `docs/game-design.md` mục 12.1
- [x] 1. `audio/accent.ts`; `settings.ts` thêm `englishAccent` (mặc định `uk`); test
- [x] 2. `speaker.ts`: `VoiceInfo.accent`, `resolveClip` theo accent, `Speaker` truyền accent; test
- [x] 3. `browserBackend.ts`: `pickVoice` theo accent, giữ ưu tiên giọng trên máy và CC-3; test
- [x] 4. `audio/index.ts` nối cài đặt vào backend và `Speaker`; test
- [x] 5. `tools/tts`: `accent` trong `voices.json` (+ `en-kokoro-emma`) và manifest; unittest
- [x] 6. `voiceSamples` trong `packages/content/src/speech.ts`, có trong `collectSpeech`; `pnpm speech-list`; test
- [x] 7. Màn Cài đặt: nút UK / US, lọc giọng tiếng Anh, đổi accent thì xoá giọng đã chọn; test giao diện
- [x] 8. E2E: Nghe thử đổi giọng theo accent, tải lại vẫn giữ
- [x] 9. Tài liệu (`docs/audio.md`, `docs/game-design.md` 10.3 / 12.1, `docs/feature-checklist.md`, ghi chú việc 11 của
      `phase-0-prototype`) và DoD `docs/dod/english-accent_2026-12-01.md`
- [ ] 10. (Ngoài nhánh này) Tạo file `en-kokoro-emma` khi tạo âm thanh thật (`phase-0-prototype` việc 11), nghe lại và xếp
      loại VieNeu sau Q-17
