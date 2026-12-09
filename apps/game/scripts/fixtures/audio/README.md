# Bộ âm thanh giả cho CI (spec play-asset-delivery, PAD-Q9)

Ba file `.m4a` 0,4 giây (tiếng bíp AAC 48 kbps mono, không phải giọng đọc) và một `manifest.json` cùng dạng với bản
`tools/tts` sinh ra. Workflow `Android` ở PR chép thư mục này vào `apps/game/public/audio/` trước `build:app` để kiểm đường
gói âm thanh vào asset pack `audio_bundled` mà không cần tạo âm thanh thật. **Không dùng cho bản phát hành.**

Tạo lại (cần Docker):

```bash
docker run --rm -v "$PWD/apps/game/scripts/fixtures/audio:/out" --entrypoint sh jrottenberg/ffmpeg:7.1-alpine -c '
gen() { ffmpeg -loglevel error -y -f lavfi -i "sine=frequency=$2:duration=0.4" -c:a aac -b:a 48k -ac 1 "/out/$1"; }
gen vi-vieneu-1/fixture-vi-welcome.m4a 440
gen en-kokoro-emma/fixture-en-apple.m4a 660
gen ja-voicevox-3/fixture-ja-neko.m4a 880'
```
