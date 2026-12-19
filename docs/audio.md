# Giọng đọc và âm thanh

## 1. Game đọc to thế nào

1. Màn chơi gọi `speaker.say([...đoạn])` (`apps/game/src/audio/index.ts`). Mỗi đoạn có `lang` (vi/en/ja) và `text`.
2. `Speaker` (`src/audio/speaker.ts`) tìm file tạo sẵn trong `audio/manifest.json`: ưu tiên giọng người chơi chọn,
   rồi giọng đầu tiên của ngôn ngữ đó có file.
3. Có file → phát bằng `<audio>`. Không có file, hoặc file không phát được (lỗi tải, trình duyệt không giải mã được,
   bị chặn tự phát) → đọc bằng giọng của máy (`speechSynthesis`), ưu tiên giọng chạy trên máy; giọng online chỉ dùng khi có mạng.
4. Lượt đọc mới huỷ lượt cũ. Màn chơi báo chỉ số đoạn đang đọc để tô sáng phụ đề.

Loại đoạn:

| Hàm | Dùng cho | Khi người chơi tắt tiếng Việt |
|---|---|---|
| `termSegment(deck, item)` | Từ đang học (tiếng Nhật đọc theo かな) | Vẫn đọc |
| `translationSegment(text)` | Nghĩa, dịch ví dụ, giải thích, Hán Việt | **Bỏ** |
| `viSegment(text)` | Lời hướng dẫn / khen / nhắc của Tomo | Vẫn đọc |

## 2. Bộ đọc đã chốt

| Ngôn ngữ | Bộ đọc | Ghi chú |
|---|---|---|
| Tiếng Việt | [VieNeu-TTS](https://github.com/pnnbao97/VieNeu-TTS) (Apache-2.0) | Chạy CPU bằng ONNX, mô hình ~0,3–1 GB |
| Tiếng Nhật | [VOICEVOX](https://voicevox.hiroshiba.jp/) | Máy chủ đọc cổng 50021; ghi công bắt buộc — [voicevox-voices.md](voicevox-voices.md) |
| Tiếng Anh | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) giọng UK `bf_emma` | Đã chốt Q-17 (2026-12-02). Kokoro cần PyTorch |

Người chơi chọn giọng trong Cài đặt; mỗi ngôn ngữ 2–3 giọng, nhân vật giữ giọng cố định (kịch bản mục 10.3).

**Giọng tiếng Anh Anh / Mỹ** (spec `english-accent`): Cài đặt có "Giọng Anh (UK)" (mặc định) / "Giọng Mỹ (US)"
(`settings.englishAccent`). Giọng tiếng Anh trong `voices.json` ghi `accent: "uk"` hoặc `"us"`; game phát file của giọng đúng
accent trước, rồi giọng tiếng Anh khác (kể cả giọng không ghi `accent`, như VieNeu), cuối cùng giọng máy `en-GB` / `en-US`
(giọng chạy trên máy luôn đứng trước giọng online). Giọng Anh hiện là Kokoro `bf_emma` (`langCode: "b"`), giọng Mỹ là
`af_heart` (`langCode: "a"`). Đổi giọng mặc định: `DEFAULT_ENGLISH_ACCENT` (`apps/game/src/audio/accent.ts`).

**Giọng tiếng Anh được tạo (Q-17 / content-sources CS-Q21, 2026-12-02):** chỉ `en-kokoro-emma` (UK), đứng đầu tiếng Anh trong
`voices.json` nên là giọng mặc định và là giọng bản app đóng gói. `en-kokoro-heart` (US) và `en-vieneu-1` để `enabled: false`
(bật lại khi cần, mỗi giọng tiếng Anh thêm khoảng 50–75 MB ở tầng đầu). Người chơi chọn US: web đọc bằng giọng `en-US` của máy;
app (WebView không có giọng máy) phát file UK.

## 3. Tạo sẵn âm thanh (tools/tts)

`pnpm speech-list` gom mọi câu cần đọc (`collectSpeech`, `packages/content/src/speech.ts`): câu cố định của Tomo, thẻ từ của 3 đảo,
câu Xếp Câu (cả câu, từng khối, khối nhiễu), lời gợi ý mê cung (`hintVi`), tên từng chữ kana và chữ cái của góc chữ cái
(spec `alphabet` §9.4: tên chữ hoa `en|B`, từ ví dụ, nghĩa, "is for", "Find"; gom cả khi file chữ cái còn `draft`).
Đảo cờ (spec `chess` design §11, `boardSpeech` ở `packages/content/src/board/speech.ts`, script truyền vào
`collectSpeech` qua `ExtraSpeech.board`): tên quân hai loại cờ bằng tiếng Việt, tiếng Anh, tiếng Nhật (kana, cả tên hai bên
như 帥 すい / 将 しょう), và lời của dữ liệu cờ (tên vùng, `sayVi`, `explainVi`, `introVi`), gom cả file còn `draft`. Câu
`board…` mới trong `phrases.ts` là câu nháp: chủ sản phẩm duyệt lời rồi mới tạo âm thanh (việc 12.2 của spec `chess`).
Ngày 2026-12-10: 11.521 đoạn; 2026-12-19 (thêm đảo cờ, vẫn rỗng dữ liệu): 12.356 đoạn.

```bash
pnpm speech-list                               # ở gốc repo: xuất tools/tts/speech-list.json
cd tools/tts
python -m venv .venv && .venv/Scripts/activate # Windows; Linux/macOS: source .venv/bin/activate
pip install vieneu soundfile imageio-ffmpeg
docker run --rm -p 50021:50021 voicevox/voicevox_engine:cpu-latest   # cho tiếng Nhật
python generate.py --dry-run                   # xem cần tạo bao nhiêu file
python generate.py                             # tạo phần còn thiếu, ghi apps/game/public/audio/manifest.json
python generate.py --lang en --limit 50        # 50 câu tiếng Anh đầu tiên, để nghe so sánh
python generate.py --voice en-kokoro-emma      # chỉ một giọng
python -m unittest                             # test của công cụ
```

Kokoro: dùng môi trường ảo riêng (`pip install kokoro soundfile`) vì kéo theo PyTorch.
Dung lượng cần: khoảng 5 GB trống cho cả ba bộ đọc.

- Giọng khai báo ở `tools/tts/voices.json` (`id`, `lang`, `engine`, `label`, tham số bộ đọc, `credit` cho VOICEVOX,
  `accent` cho giọng tiếng Anh, `enabled`). Thêm / đổi `accent` không đổi tên file, không cần tạo lại.
- File ra: `apps/game/public/audio/<giọng>/<mã>.m4a` (AAC 48 kbps, mono — phát được trên mọi trình duyệt kể cả Safari/iOS).
  Không có ffmpeg thì ghi `.wav` (nặng hơn nhiều).
- Tên file = băm của câu + cấu hình giọng + `AUDIO_FORMAT_VERSION`. Đổi giọng hay tham số thì tên file đổi, máy người chơi
  tải bản mới. **Đổi cách nén / chất lượng thì tăng `AUDIO_FORMAT_VERSION`** trong `generate.py`.
- **Chữ đọc thay `say`** (spec `alphabet` AB-Q15, design §9.3): giọng máy hay đọc sai một chữ cái đứng riêng (A, I, Z).
  Ghi `say` theo giọng vào chữ đó trong `packages/content/data/alphabet/en.json`, vd. `"say": { "uk": "zed", "us": "zee" }`;
  `pnpm speech-list` chép `say` vào đoạn tên chữ, `generate.py` đưa `say[accent]` của giọng đang tạo cho bộ đọc (giọng không
  ghi `accent` hoặc thiếu `say` của accent đó thì đọc `text`). Khoá trong manifest vẫn là `lang|text`, phụ đề vẫn là chữ hoa.
  Tên file có thêm chữ đọc thay khi khác `text`, nên ghi / sửa `say` rồi chạy lại `generate.py` là tạo file mới (file cũ
  thành thừa, dọn trước khi `release-audio.mjs pack`); đoạn không có `say` giữ tên cũ.
- Duyệt tên chữ (AB-Q15, việc 6.3 của spec `alphabet`): `python generate.py --lang en` (giọng UK, và US khi bật
  `en-kokoro-heart`), nghe 26 tên chữ × giọng + 26 từ ví dụ, ghi `say` cho chữ đọc sai, chạy lại.
- File đã có (mọi định dạng) thì bỏ qua; ghi qua `*.part.m4a` rồi đổi tên, nên ffmpeg lỗi không để lại file hỏng.

## 4. Chơi không cần mạng

- Âm thanh **không** nằm trong precache của Workbox (precache không trả lời được yêu cầu Range mà Safari dùng cho `<audio>`).
- Service worker phục vụ `audio/*.m4a|ogg|mp3|wav` bằng CacheFirst có `rangeRequests` (cache `tomo-audio-v1`,
  `apps/game/vite.config.ts`).
- Khi có mạng, `warmAudioCache` (`src/audio/offlineCache.ts`) tải sẵn mọi file trong manifest vào cache đó và xoá file
  không còn trong manifest. Manifest có file thì trước khi tải nó xin trình duyệt lưu lâu dài (`navigator.storage.persist()`,
  một lần, đã được thì thôi; trình duyệt từ chối vẫn chơi bình thường) để âm thanh tầng đầu (ước 170–250 MB, spec
  `content-sources` CS-Q20) không bị xoá khi máy thiếu chỗ.
- `pnpm speech-list` lấy đoạn của **mọi vùng**, kể cả vùng `draft` chưa duyệt. Tạo âm thanh cho tầng mới nên chờ chủ sản
  phẩm duyệt (spec `content-sources` việc 13), để không tạo file cho câu sẽ còn sửa. Ngày 2026-12-02 (đợt 2, sau khi soạn nháp
  IT trẻ em đủ tầng + 2 vùng en + 2 vùng ja): 1.790 đoạn; chưa chạy `tools/tts` (ổ máy nhóm đầy), dung lượng thật theo giọng
  chưa đo.
- Thêm định dạng mới vào `CLIP_EXTS` thì thêm vào `urlPattern`; test `test_every_clip_format_is_cached_for_offline` canh việc này.

**Trong app Android** (spec `mvp-android`, CC-7, CC-9, CC-10):

- App mang sẵn âm thanh của **giọng mặc định** mỗi ngôn ngữ (giọng đứng đầu ngôn ngữ đó trong `tools/tts/voices.json`).
  Lúc build bản app, `vite.config.ts` (plugin `bundleAudio` + `pickBundledVoices` ở `src/audio/bundle.ts`) xoá thư mục giọng
  khác khỏi `dist/audio/` và ghi `bundled: true` vào manifest. Không có service worker, không `warmAudioCache`.
- Giọng tải thêm: file nằm trong Cache Storage `tomo-audio-v1` của WebView, phát bằng URL `blob:` (`src/audio/clipSource.ts`);
  chưa tải thì coi như không có file. Màn tải gói giọng thuộc spec riêng (CC-9).
- WebView Android không có giọng của máy (`speechSynthesis`): đoạn không có file sẽ im lặng. Test
  `src/audio/bundle.test.ts` báo đỏ khi manifest thật có giọng mà một câu cố định / thẻ bài thiếu file trong giọng mặc định.
- File âm thanh mang sẵn nằm trong **asset pack `audio_bundled`** (Play Asset Delivery, giao lúc cài, spec
  `play-asset-delivery`), không nằm trong module base. `build:app` chạy `scripts/split-audio-pack.mjs` sau `vite build`: chuyển
  file âm thanh từ `dist/audio/` sang `android/audio_bundled/src/main/assets/public/audio/`, `manifest.json` ở lại base.
  Google Play gộp pack vào cùng thư mục assets, nên URL vẫn là `audio/<giọng>/<file>`; game không đổi code. Script báo lỗi
  khi manifest hỏng, có file lạ, hoặc manifest liệt kê file của giọng mặc định mà không có file.
- Dung lượng kiểm bằng `pnpm --filter @study/game app:size <file.aab>` theo từng module: base ≤ 150 MB, mỗi pack ≤ 1,5 GB,
  tổng giao lúc cài ≤ 4 GB; base còn file âm thanh là lỗi ([mobile-app.md](mobile-app.md) mục 9).
- CI của PR dùng **bộ âm thanh giả** `apps/game/scripts/fixtures/audio/` (3 file beep 0,4 s, một file mỗi giọng mặc định, manifest
  khớp câu thật) để kiểm pack có âm thanh mà không cần chạy `tools/tts`. Không dùng cho bản phát hành.
- **Bộ âm thanh cho bản phát hành** (spec `play-asset-delivery` việc 5, PAD-Q8): âm thanh không commit vào git, CI phát hành
  tải một tệp `.tar.gz` đính kèm GitHub Release. `apps/game/audio-release.json` ghi `tag`, `asset`, `sha256`; đổi bộ là một
  commit, biết bản AAB nào dùng bộ nào. Trên máy nhóm, sau khi chạy `tools/tts` (manifest + file trong
  `apps/game/public/audio/`):

  ```bash
  cd apps/game
  node scripts/release-audio.mjs pack audio-20261215      # kiểm manifest đủ file, nén tomo-audio-20261215.tar.gz, ghi audio-release.json
  gh release create audio-20261215 tomo-audio-20261215.tar.gz --title "Âm thanh audio-20261215" --notes "Bộ âm thanh cho AAB phát hành"
  git add audio-release.json   # commit trên nhánh feat/…, mở PR như thường
  ```

  Tag dạng `audio-<yyyymmdd>[-hậu tố]`; tệp nén không commit (`.gitignore`). `pack` chỉ nén `manifest.json` và đúng các
  file manifest ghi; thư mục có file thừa (đoạn cũ, `Thumbs.db`) hay symlink thì `pack` dừng, dọn rồi chạy lại. Trên Windows
  script gọi `tar.exe` của System32 (chạy được cả trong Git Bash). Workflow phát hành: `release-audio.mjs info` →
  `gh release download` → `verify` (SHA-256) → giải vào `public/audio/` → `check` (manifest có giọng, có đoạn, đủ file, không
  file thừa, không symlink) → `build:app` với `TOMO_REQUIRE_AUDIO=1` (`split-audio-pack` báo lỗi khi manifest sau plugin
  `bundleAudio` không có giọng mang sẵn hoặc có giọng mang sẵn không có đoạn). Giới hạn một tài sản Release: 2 GiB.

## 5. Ghi công

Màn Cài đặt → "Ghi công giọng đọc" liệt kê `credit` của mọi giọng có trong manifest. Thêm cùng dòng đó vào mô tả trên
Google Play / App Store và trang giới thiệu bản web.

## 6. Âm thanh hiệu ứng (spec `ui-redesign` Yêu cầu 4, UI-10)

- Tiếng ngắn không lời: đúng, sai, mỗi ngôi sao ở màn kết quả, và tiếng "xong" khi đủ 3 sao. Không có sao thì im lặng (không
  phạt). Cùng một bộ cho mọi nhóm tuổi (spec không phân theo tuổi); âm lượng thấp hơn giọng đọc (`SFX_GAIN` 0,5), nhân thêm
  `DUCK_GAIN` 0,4 khi Tomo đang nói (`speaker.speaking`). Tắt bằng "Tiếng đúng, sai và sao" trong Cài đặt
  (`settings.soundEffects`, mặc định bật).
- Code: `apps/game/src/audio/sfx.ts` (`SfxPlayer`, `playSfx`). Phát bằng Web Audio: tải + giải mã một lần, phát chồng được, độ
  trễ thấp; hết tiếng 5 giây thì tạm dừng `AudioContext` cho đỡ tốn pin (`IDLE_SUSPEND_MS`). Chỉ phát khi `AudioContext` chạy
  thật: Safari / iOS không cho chạy lại ngoài lượt chạm, tiếng không xếp hàng để phát dồn ở lần chạm sau. Thử `.ogg` trước (máy phát được Ogg Vorbis), không giải mã
  được thì `.m4a` (Safari / iOS). Đã gắn ở `useFeedback` (`games/feedback.ts`, các trò có ô đáp án), câu đúng của Xếp Câu
  (`SentenceView.vue`) và `ResultPanel.vue`.
- **Giới hạn đã biết:** trên iPhone, Web Audio im khi bật công tắc im lặng (giọng đọc `<audio>` vẫn kêu). Lúc Tomo đang nói,
  tiếng "đúng" chỉ còn khoảng 0,08 mức tối đa: cần nghe thử trên loa điện thoại (`DUCK_GAIN`).
- **Offline:** `public/sfx/*.{ogg,m4a}` nằm trong **precache** (`globPatterns` ở `vite.config.ts`). Khác giọng đọc: Web Audio
  tải cả file bằng `fetch` thường, không yêu cầu Range, nên precache trả lời được trên Safari.
- **App Android:** file ở `dist/sfx/`, nằm trong module base (52 KB). Không đặt trong `public/audio/`: thư mục đó chỉ dành cho
  giọng đọc (manifest, `bundleAudio`), `split-audio-pack` coi file khác là file lạ và dừng build; `app:size` chỉ báo lỗi âm
  thanh trong `base/assets/public/audio/`.

| Tên | File | Thời lượng | `gain` | Cỡ `.ogg` / `.m4a` |
|---|---|---|---|---|
| `correct` | `confirmation_001` | 0,29 s | 0,4 | 8 968 / 4 895 B |
| `wrong` | `bong_001` | 0,12 s | 0,65 | 4 848 / 2 687 B |
| `star` | `glass_001` | 0,28 s | 1 | 6 103 / 4 609 B |
| `complete` | `confirmation_004` | 0,49 s | 0,4 | 12 391 / 7 246 B |

Tổng 51 747 byte (~51 KB).

**Nguồn và giấy phép:** bộ "Interface Sounds" 1.0 của Kenney (www.kenney.nl), **CC0 1.0**
(https://creativecommons.org/publicdomain/zero/1.0/; `License.txt` trong gói: "free to use in personal, educational and
commercial projects", ghi công không bắt buộc). Tải ngày 2026-12-10 từ https://opengameart.org/content/interface-sounds
(`kenney_interfaceSounds.zip`, 834 536 byte, SHA-256 `f2193d072726d6758a5f7871b2dcc54dcce0d5c35c6f0a62f92549b327c81232`).
File `.ogg` giữ nguyên byte của gói; `.m4a` chuyển từ `.ogg` bằng ffmpeg (`-ac 1 -c:a aac -b:a 96k -movflags +faststart
-map_metadata -1`). Bản gốc to không đều (RMS từ -11 tới -20 dB, đo bằng ffmpeg `astats`), nên `gain` trong `SFX` đưa về cùng
độ to thay vì sửa file. Ghi công hiện ở màn Nguồn dữ liệu (`SFX_CREDIT`, nối thêm trong `CreditsView.vue` vì `credits.json` do
`content-sources` sinh).

**Thêm tiếng:** chỉ lấy nguồn CC0 (hoặc giấy phép đã ghi công được trong màn Nguồn dữ liệu), ngắn (< 0,5 s), không chói;
chép cả `.ogg` và `.m4a` vào `public/sfx/`, thêm vào `SFX`, ghi bảng trên.

**Chưa làm:** tiếng chạm nút (nút dùng chung `UiButton.vue` đã có từ việc 3, còn chờ chọn file CC0), tiếng trong trò Phaser (Hứng Sao, Mưa Chữ, Mê Cung), Vẽ Kana, Tô
Chữ; nhạc nền chỉ ở bản đồ (UI-10). Việc bản đồ 7 (2026-12-11) chưa gắn nhạc nền: cần chủ sản phẩm chọn một bản nhạc CC0
(chưa tải file nào), xem DoD `docs/dod/ui-map_2026-12-11.md`.
