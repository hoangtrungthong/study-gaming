# Tài liệu thiết kế — Bảng chữ cái tiếng Anh và nhóm tuổi Hạt (alphabet)

> Viết ngày 2026-12-10 trên main `ce79908`. AB-1…AB-5 đã chốt. AB-Q1…AB-Q15 chốt cùng ngày, mọi câu chọn (a):
> mọi chỗ ghi "AB-Qn (a)" dưới đây là quyết định.

## 1. Tổng quan các lớp

```
packages/content/
  src/types.ts            AgeGroup + 'hat'; GameKind + 'trace' | 'find' | 'picture'; Level.letters; TraceChar…
  src/ages.ts (mới)       AGE_GROUPS (một danh sách duy nhất), isLittle(age)              — §2
  src/alphabet.ts (mới)   alphabet (đọc data/alphabet/en.json), alphabetLevels, letterById, loadLetterStrokes (lazy)
  src/letterStrokes.ts    buildLetterList / formatLetterFile (dùng lại tokenizer, pathToPolyline của kanjivg.ts) — §6
  src/validate.ts         validateAlphabet, validateLetterStrokes; validateRegions không đổi             — §4.5
  src/speech.ts           letterSegments, gameNamesVi + 3 trò, collectSpeech gom chữ cái                    — §9
  src/phrases.ts          câu mới của Tomo
  src/progress/types.ts   PROGRESS_SCHEMA = 3, schemaOf(doc)                                                  — §3
  src/progress/migrate.ts đọc gói 1, 2, 3; readProfile nhận 'hat'
  src/progress/alphabet.ts (mới) alphabetStates(doc), nextAlphabetLevel(doc)                                 — §5
  data/alphabet/en.json   26 chữ + danh sách màn chữ cái                                                       — §4
  art/letters/*.svg       nét chữ tự vẽ (52 file)                                                                — §6
  data/letter-strokes.json sinh bởi `pnpm letter-strokes`
  data/released-level-ids.json  nối mã màn chữ cái vào cuối

apps/game/src/
  games/trace/            TraceGame.ts (luật tô chung, tách từ KanaTrace), TraceBoard.vue (khung SVG tách từ KanaView),
                          TraceView.vue (Tô Chữ)                                                             — §7.1
  games/find/             FindGame.ts + FindView.vue (Tìm Chữ)                                                  — §7.2
  games/picture/          PictureGame.ts + PictureView.vue (Chữ và Hình)                                        — §7.3
  games/kana/             KanaTrace / KanaView dùng TraceGame + TraceBoard (hành vi không đổi)
  games/ageConfig.ts      thêm khoá hat ở mọi bảng; TRACE_CONFIG, FIND_CONFIG, PICTURE_CONFIG
  views/AlphabetHomeView.vue (mới)  góc chữ cái của Hạt (AB-Q1)                                             — §8
  App.vue, native/backButton.ts      màn 'abc'
  components/ageOptions.ts           nhóm Hạt đứng đầu
  ads/rules.ts, views/AccountView.vue, progress/playTime.ts, settings.ts …  dùng isLittle (§2.2)

apps/server/   không đổi code; chạy bản @study/content mới trước app; thêm test API (§3.4)
tools/tts/     generate.py đọc trường `say` (chữ đọc thay) nếu có (§9.3)
```

Nguyên tắc như các spec trước: luật ở class / hàm TS thuần có unit test (`RainGame`, `KanaTrace`), Vue chỉ vẽ và gọi
hành động; luật dùng chung với máy chủ ở `packages/content/src/progress/` (mvp-progress CC-21). Không thêm thư viện.

## 2. Nhóm tuổi `hat`

### 2.1. Kiểu và một danh sách duy nhất

```ts
// packages/content/src/types.ts:7
export type AgeGroup = 'hat' | 'mam' | 'choi' | 'cay';

// packages/content/src/ages.ts (mới)
/** Mọi nhóm tuổi, nhỏ tới lớn. Nơi duy nhất liệt kê nhóm (thay hai bản viết tay ở settings.ts:21, migrate.ts:23). */
export const AGE_GROUPS: readonly AgeGroup[] = ['hat', 'mam', 'choi', 'cay'];
/** Trẻ nhỏ: đọc tên nút trước khi chuyển, không quảng cáo, cổng phụ huynh khi hết giờ (Yêu cầu 1.3). */
export function isLittle(age: AgeGroup | null | undefined): boolean {
  return age === 'hat' || age === 'mam';
}
```

Mã `hat` (tiếng Việt không dấu) theo đúng cách đặt `mam` / `choi` / `cay` đã có trong dữ liệu; đây là giá trị lưu trong
gói, không phải tên file, nên không trái `AGENTS.md` mục 6.

### 2.2. Mọi chỗ dùng nhóm tuổi và cách đổi

| Chỗ | Hiện tại | Đổi |
|---|---|---|
| `components/ageOptions.ts:12-16` | 3 nhóm | Thêm `{ id: 'hat', icon: '🌰', name: 'Hạt', hint: 'khoảng 3–4 tuổi', phrase: phrases.profileAgeHat }` đứng đầu |
| `phrases.ts:81-83` | 3 câu tên nhóm | Thêm `profileAgeHat: 'Hạt, khoảng 3 đến 4 tuổi.'` |
| `settings.ts:19, 21, 52` | `DEFAULT_RATE`, `AGE_GROUPS` riêng | `DEFAULT_RATE.hat` theo AB-Q14 (0,8); dùng `AGE_GROUPS` của `@study/content` |
| `progress/migrate.ts:23, 131-138` | `AGE_GROUPS` riêng | Dùng `AGE_GROUPS` chung: `readProfile` nhận `'hat'` (§3) |
| `games/ageConfig.ts:23-131` (9 bảng), `write/WriteGame.ts:17` | Khoá mam/choi/cay | Khoá `hat` = giá trị của `mam` (Hạt không chơi các trò này; giữ cho đủ kiểu). Thêm `TRACE_CONFIG`, `FIND_CONFIG`, `PICTURE_CONFIG` (§7) |
| `progress/review.ts:8-10, 123` | Mầm 1 phần | `hat` như `mam`; `isLittle` thay `!== 'mam'`. Hạt không vào lượt ôn (§8.2) |
| `progress/playTime.ts:11, 19-23` | Mầm 20 phút → cổng | `PLAY_LIMIT_MINUTES.hat` theo AB-Q10 (15); `isLittle(age) ? 'gate' : 'remind'` |
| `ads/rules.ts:122` | `ageGroup === 'mam'` → từ chối | `isLittle(ctx.ageGroup)` → `deny('age')` |
| `ads/rules.ts:39-41, 49-51`, `ads/adService.ts:131` | Danh sách dương / "khác Cây" | Không đổi (Hạt tự bị loại, cờ trẻ em); thêm test cho Hạt |
| `views/AccountView.vue:34-37` | `mam || choi` → cổng | `active?.ageGroup !== 'cay'` (Hạt bị bỏ sót nếu không sửa) |
| `billing/BuyAdFree.vue:22` | `!== 'cay'` → cổng | Không đổi; test Hạt |
| `views/ProfileFormView.vue:58, 101` | Mầm đọc tên nút / hình | `isLittle(age.value)` |
| `views/ProfileFormView.vue:76-96` | Cổng khi chọn Cây | Không đổi: chọn Hạt không cần cổng (Yêu cầu 1.2) |
| `views/SettingsView.vue:60-75` | Đổi nhóm qua cổng | Không đổi; danh sách lấy từ `ageOptions` nên có Hạt |
| `views/HomeView.vue:54`, `ProfilePickerView.vue:37, 57`, `AccountView.vue:68`, `MissionCard.vue:98, 150`, `IslandView.vue:47` | `=== 'mam'` | `isLittle(...)` (Hạt không thấy Home / Island / Mission, nhưng giữ đúng nếu có đường vào) |
| `games/rain/RainView.vue:42, 50, 86`, `star/StarView.vue:52` | Mầm chữ to, bàn phím ảo | `isLittle` |
| `progress/record.ts:163` | Quà Đèn Pin cho Mầm | Hạt theo AB-Q5 (a) (không kho Đèn Pin → giữ `=== 'mam'`) |
| `progress/ageAnswer.ts` | Hồ sơ chưa trả lời tuổi coi như Mầm | Không đổi |
| `e2e/ads.spec.ts:24`, `e2e/ads-off.spec.ts:10, 23`, `e2e/helpers.ts:83-87` | 3 nhóm | Thêm `hat` (`PAIRS.hat` không dùng), vòng lặp quảng cáo tắt chạy cả Hạt |

Test chặn bỏ sót: một test trong `apps/game` duyệt `AGE_GROUPS` và gọi `decide`, `playLimit`, `treatmentFor`, cổng của
`AccountView` / `BuyAdFree` cho từng nhóm, so với bảng mong đợi (Hạt = Mầm ở mọi cột "trẻ nhỏ").

## 3. Gói tiến độ, phiên bản, máy chủ

### 3.1. Vì sao phải đổi `schema`

`readProfile` (`migrate.ts:131-138`) trả `undefined` với nhóm tuổi lạ → `migrateProgress` trả `'invalid'`
(`migrate.ts:153`). Nên một app / máy chủ chưa cập nhật gặp gói Hạt sẽ:

- máy chủ cũ: bỏ gói, log "Gói không đọc được" (`sync.service.ts:67-68`) — hồ sơ Hạt không lên máy chủ, không báo gì;
- app cũ nhận từ máy chủ: bỏ im lặng (`store.ts:978-981`);
- app cũ đọc từ SQLite (chỉ khi hạ bản): chuyển vào bảng hỏng (`store.ts:350-352`).

Gói `schema` lớn hơn bản đang chạy thì là `'newer'` (`migrate.ts:150`): app báo "Cập nhật game để đồng bộ", giữ nguyên
gói, không ghi đè (mvp-progress Yêu cầu 9.5). Vì vậy gói Hạt cần `schema` mới.

### 3.2. Theo AB-Q12 (a): `schema` theo nội dung

```ts
// progress/types.ts
export const PROGRESS_SCHEMA = 3; // bản cao nhất app này đọc được
/** Phiên bản ghi ra của một gói: 3 khi hồ sơ là Hạt (máy cũ phải thấy 'newer'), còn lại 2 như trước. */
export function schemaOf(doc: { profile: { ageGroup: AgeGroup } }): 2 | 3;
```

- `migrateProgress` đọc `schema` 1, 2, 3; gói 3 có cùng trường với gói 2 (không thêm trường). Kết quả mang
  `schemaOf(doc)`.
- `emptyProgress` và mọi chỗ trả gói mới (`recordLevel`, `mergeProgress`, đổi nhóm tuổi) gán `schema: schemaOf(doc)`.
  Đổi Hạt → Mầm thì gói về 2, máy cũ lại đọc được.
- `mergeProgress`: `profile` gộp theo "sửa sau cùng" như cũ (`merge.ts`), `schema` tính lại sau khi gộp, nên vẫn giao
  hoán, kết hợp, chạy lại không đổi.
- Kiểu `ProgressDoc.schema` thành `2 | 3`. `repo.readNewer` (`repo.ts:282-286`) ép `schema: PROGRESS_SCHEMA` vẫn đúng.
- Phương án (b): `schemaOf` luôn trả 3. Phương án (c): bỏ `schemaOf`, chỉ nhận `'hat'` ở `readProfile`.

### 3.3. Gói tiến độ của Hạt chứa gì

Như mọi hồ sơ: `levels` (sao màn chữ cái, theo AB-Q5), `activeDays` (ngày học, luôn ghi ở `record.ts:161`), `byDevice`
(bộ đếm, phút chơi). Id kết quả của trò chữ cái là `en-letter-<chữ thường>` (§4.3): không phải `LearnItem` nên
`isLearnItemId` (`srs.ts:22-24`) loại, không tạo thẻ ôn (SR-Q6). Không có trường mới, không có dữ liệu cá nhân mới.

### 3.4. Máy chủ

- Không có bảng, cột, DTO nào chứa nhóm tuổi (`apps/server/src/db/schema.ts:103-119`; `sync.service.ts:39-44` chỉ kiểm
  vỏ). Không cần migration.
- Bản `@study/content` mới phải lên máy chủ **trước** app (ràng buộc 8 của requirements): nếu không, gói `schema: 3` bị
  máy chủ cũ coi là `'newer'` và không lưu.
- Cột `progress_docs.schema` nhận 2 hoặc 3 (`sync.service.ts:116, 132`); trần `SYNC_MAX_DOC_BYTES`, `SYNC_MAX_SRS_CARDS`
  không đổi.
- Test API mới trong `apps/server/test/sync.e2e.test.ts`: gửi gói Hạt → lưu, trả về `schema: 3`; gộp gói Hạt với gói
  cùng hồ sơ đã đổi sang Mầm (sửa sau) → `schema: 2`; gói `schema: 4` → `'newer'`, không lưu.

## 4. Dữ liệu chữ cái

### 4.1. File `packages/content/data/alphabet/en.json`

Chữ cái là nội dung riêng (không phải `LearnItem` của bộ từ): đặt vào `en.json` thì `build-tiers` có thể lấy từ ví dụ
làm từ mới của vùng sau, luật "mỗi từ mới một lần" (`validate.ts:255-258`) và emoji không trùng của bộ từ sẽ vướng.

```json
{
  "status": "draft",
  "regionId": "en-r1",
  "letters": [
    {
      "upper": "A",
      "lower": "a",
      "word": { "term": "apple", "emoji": "🍎", "meaningVi": "quả táo" },
      "say": { "uk": "ay" }
    }
  ],
  "levels": [
    { "id": "en-r1-abc1", "game": "trace", "letters": ["A", "B"] },
    { "id": "en-r1-abc2", "game": "find", "letters": ["A", "B"] },
    { "id": "en-r1-abc3", "game": "picture", "letters": ["A", "B"] }
  ]
}
```

```ts
export interface AlphabetLetter {
  upper: string; // 'A'…'Z'
  lower: string;
  word: { term: string; emoji: string; meaningVi: string };
  /** Chữ đưa cho máy đọc khi đọc tên chữ sai (AB-Q15); thiếu = đọc `upper`. Theo giọng UK / US. */
  say?: Partial<Record<EnglishAccent, string>>;
  /** Âm đơn lẻ (AB-4): để trống tới khi có giọng thu thật; có thì chen giữa tên chữ và từ ví dụ (§9.2). */
  phoneme?: string;
}
export interface AlphabetFile { status?: RegionStatus; regionId: string; letters: AlphabetLetter[]; levels: Level[] }
```

- `Level.letters?: string[]` (chữ hoa) thêm vào `types.ts:116-132`; `GameKind` thêm `'trace' | 'find' | 'picture'`
  (`types.ts:98`, hằng `ALPHABET_GAMES`). Lượt Tìm Chữ chữ thường (AB-Q4) là màn `find` có `letterCase: 'lower'`
  (thiếu = chữ hoa; `validateAlphabet` chỉ cho ở màn `find`). Tên thư mục trò theo `GameKind` (`docs/ai/40-conventions.md` mục 1).
- Số chữ mỗi màn, thứ tự chữ, lượt chữ thường: theo AB-Q2, AB-Q3, AB-Q4 (a) (13 nhóm × 3 màn = 39 màn, A → Z, thêm
  13 màn Tìm Chữ chữ thường nếu AB-Q4 (a)).
- Từ ví dụ: theo AB-Q8 (bảng ở requirements).

### 4.2. Mã màn

`en-r1-abc<n>` (n = 1, 2, 3…), không trùng dạng `en-r1-l<n>` của màn từ, nên không đụng mã đã phát hành. Mã màn chữ cái
được **nối vào cuối** `released-level-ids.json` khi chủ sản phẩm duyệt (đổi `status` sang `reviewed`), đúng quy trình
vùng `draft`.

### 4.3. Id trong kết quả

`LevelResult.firstTry` / `wrong` (`games/result.ts:4-16`) ghi `en-letter-a` … `en-letter-z` (một id cho cả hoa và
thường). Bộ đếm `ItemCounter` vẫn tăng (`record.ts` `countItems`) để Góc phụ huynh sau này biết chữ hay sai.

### 4.4. Nạp

`alphabet.ts` import tĩnh `data/alphabet/en.json` (nhỏ, cần cho bản đồ / góc chữ cái); `loadLetterStrokes()` import động
`data/letter-strokes.json` như `loadKanaStrokes` (`kana.ts:13-16`) để trang chủ không tải nét.

### 4.5. Kiểm (`validate.ts`)

`validateAlphabet(file, regionLevelIds)` (`regionLevelIds`: id màn của các vùng, để bắt trùng):

- `status` là `draft` / `reviewed` (thiếu = `reviewed`); đủ 26 chữ A–Z, không trùng, `lower === upper.toLowerCase()`;
- `word.term` bắt đầu bằng chữ đó, trừ ngoại lệ khai báo (`X → fox` chỉ cần chứa `x`, AB-Q8); emoji không trùng;
  `meaningVi` không rỗng;
- mọi màn: id dạng `${regionId}-abc<số>` không trùng với nhau và với màn của vùng; `game` ∈ 3 trò chữ cái; `letterCase`
  chỉ `lower` ở màn `find`; `letters` không rỗng, không trùng, có trong `letters`; Tìm Chữ / Chữ và Hình cần ít nhất
  2 chữ đã học tính tới màn đó (chữ lạ không tính) để có lựa chọn (AB-Q2).

Dữ liệu nét kiểm riêng ở `validateLetterStrokes` (§6.3, việc 3) vì file nét chưa có ở việc 1.

`validateRegions` / `validateRegionShape` / `gameOrderErrors` **không đổi**: màn chữ cái không nằm trong `region.levels`
(§5). `gameAllowed` (`regions.ts:140-145`): 3 trò chữ cái chỉ cho `en`; `validateRegions` thêm lỗi nếu một màn của vùng
dùng trò chữ cái (chỉ được ở file chữ cái).

## 5. Chỗ đặt và mở khoá (AB-5)

### 5.1. Phân tích: chèn thẳng vào `region.levels` của `en-r1`

| Chỗ | Ảnh hưởng nếu chèn N màn trước `en-r1-l1` |
|---|---|
| `unlock.ts:51-56` | `en-r1-l1` mở chỉ khi màn trước nó (màn chữ cái cuối) xong → **khoá lại** `en-r1-l1` với người đã mở mà chưa xong (mọi hồ sơ chưa chơi đảo tiếng Anh, mọi hồ sơ Chồi / Cây). Trái AB-5 |
| `unlock.ts:58` | Vùng `en-r1` đã `done` thành `open` (màn chữ cái chưa xong) |
| `unlock.ts:70-80` | Cổng sang `en-r2` **không đổi**: mã mới nối cuối `released` có thứ tự sau `en-r2-l1`, nên `gatePassed` vẫn lấy `en-r1-l6` |
| `unlock.ts:138-145` | "Chơi tiếp" của người đã xong `l1…l3` trỏ về màn chữ cái đầu |
| `validate.ts:245-247, 284-297` | Vỡ luật đúng 6 màn / không trùng trò / màn đầu vùng khác trò vùng trước |
| `mission.ts:48-49, 74` | Nhiệm vụ của Chồi / Cây có màn chữ cái |
| `regions.ts:211-243` | Chơi tự do, lối vào tạm gộp nội dung màn chữ cái |
| `HomeView.vue:30-39` | Tổng sao đảo tăng, phần trăm của mọi người tụt |
| `MissionCard.vue:78`, `IslandView.vue:295` | Số "Màn n" của 6 màn từ dời đi |

Có thể sửa từng chỗ (vd. chuỗi mở trong vùng cũng theo thứ tự phát hành như `gatePassed`), nhưng chạm hơn 10 chỗ đang
ổn.

### 5.2. Đề xuất: nhóm màn chữ cái riêng, hiện ở đầu `en-r1`

- Màn chữ cái nằm ở `data/alphabet/en.json` (§4), **không** vào `region.levels`. Mọi hàm của §5.1 giữ nguyên, nên mã,
  sao, trạng thái của 6 màn từ và cổng `en-r2` không đổi với mọi gói (Yêu cầu 7.2) — test bằng các gói mẫu hiện có của
  `unlock.test.ts` chạy lại không đổi kết quả.
- `progress/alphabet.ts` (mới, hàm thuần):

  ```ts
  /** Màn đầu mở; màn i mở khi màn i − 1 xong; màn có trong doc.levels là done. File `draft`: bỏ (trừ xem trước). */
  export function alphabetStates(doc: ProgressDoc, file?: AlphabetFile): LevelStateInfo[];
  /** Màn mở đầu tiên chưa xong; xong hết thì null (Hạt: nút "Chơi" theo AB-Q6). */
  export function nextAlphabetLevel(doc: ProgressDoc, file?: AlphabetFile): string | null;
  ```

  `LevelStateInfo.regionId = 'en-r1'`, `tier = 'A1'` để màn bản đồ vẽ chung kiểu.
- `findPlayableLevel` (`regions.ts:164-170`) tìm thêm trong màn chữ cái (bỏ khi file `draft`, trừ xem trước).
- `isStarLevel` (`record.ts`) không đổi: `en-r1-abc…` ghi sao như màn thường (AB-Q5 (a)).
- `released.test.ts`: danh sách mã = màn vùng đã duyệt **+ màn chữ cái khi file `reviewed`**; vẫn kiểm không mất mã.
- Hạt: góc chữ cái dùng `alphabetStates` / `nextAlphabetLevel`, không gọi `levelStates`.
- Nhóm khác theo AB-Q9 (a): bản đồ của Mầm vẽ nhóm "ABC" trước màn `en-r1-l1`; "Chơi tiếp" của Mầm = màn chữ
  cái tiếp theo nếu chưa có màn từ nào của đảo tiếng Anh trong `doc.levels`, không thì `nextLevelId` như cũ; tổng sao
  đảo của Mầm cộng màn chữ cái. Chồi / Cây không thấy. Hàm `islandNext(doc, subject, age)` trong `progress/alphabet.ts`
  gói luật này để test thuần.

## 6. Nét chữ (Tô Chữ)

### 6.1. Soạn

- Người dự án vẽ tay 52 file SVG trong `packages/content/art/letters/`, tên theo mã Unicode như KanjiVG (`00041.svg` =
  A, `00061.svg` = a), khung `0 0 109 109` (cùng khung `BOX` của `strokeMatch.ts:5`), **mỗi nét một `<path>` theo thứ tự
  tô**, chỉ lệnh M / L / C / S (bộ đọc của `kanjivg.ts:13-50` hiểu). Hình chữ, thứ tự nét theo AB-Q11 (a) (khớp
  hình Andika, vẽ lại bằng tay, không chép đường viền phông).
- Bản quyền thuộc dự án (AB-3 "tự soạn"); không cần ghi công, `credits.json` không đổi.
- Hướng dẫn soạn + bảng thứ tự nét ghi ở `docs/content-authoring.md` mục mới.

### 6.2. Sinh dữ liệu

`pnpm letter-strokes` (script `packages/content/scripts/build-letter-strokes.ts`, theo mẫu `build-kana-strokes.ts`):
đọc SVG → `strokePaths` + `pathToPolyline` + `roundStroke` (`kanjivg.ts:50-120`, tách phần chung thành hàm không gắn tên
KanjiVG) → `validateLetterStrokes` → `data/letter-strokes.json` `{ "letters": TraceChar[] }`.

```ts
/** Một hình để tô: chữ kana, chữ hoa hoặc chữ thường. KanaStrokes = TraceChar + romaji. */
export interface TraceChar { char: string; strokes: [number, number][][] }
```

### 6.3. Nét chấm (`i`, `j`)

`strokeMatch` coi chạm một chấm là chưa vẽ (`strokeMatch.ts:44-45`). Thêm: nét chuẩn có độ dài < `DOT_MAX` (đề xuất 6
đơn vị khung) là **nét chấm**: nhận một lần chạm hoặc nét ngắn mà mọi điểm cách tâm chấm ≤ `DOT_ZONE` (10, cố định,
nhỏ hơn khoảng cách 15,5 từ chấm tới đầu thân i / j để tô lại đầu thân không được tính là chấm). Nét khép kín (O, o) vẽ
ngược chiều báo "hướng" (so với nét chuẩn đảo chiều). Test: chạm đúng /
lệch chấm; mọi nét kana hiện có dài hơn `DOT_MAX` (kana không đổi hành vi). `validateLetterStrokes` chỉ cho nét chấm ở
`i`, `j`.

## 7. Ba trò

### 7.1. Tô Chữ (`trace`)

- `games/trace/TraceGame.ts`: luật tô hiện ở `KanaTrace.ts:8-71` chuyển sang class chung nhận `TraceChar[]`
  (`KanaTrace` thành lớp mỏng hoặc bí danh, test cũ giữ nguyên và vẫn xanh).
- `games/trace/TraceBoard.vue`: phần khung SVG, Pointer Events, chấm xanh, mũi tên, nét mẫu tách từ `KanaView.vue`
  (`KanaView.vue:146-168` xử lý con trỏ, `:247-308` khung SVG, nút ẩn "Tô giúp nét" `:310-312`); `KanaView` dùng lại,
  E2E Vẽ Kana vẫn xanh.
- `TraceView.vue`: mỗi chữ của màn tạo hai hình `upper`, `lower` (AB-3); xong một chữ thì hiện emoji từ ví dụ và đọc
  `letterSegments` (§9.2). Không hiện romaji, chữ hiện bằng phông Andika (UI-5) với `lang="en"`.
- `TRACE_CONFIG: Record<AgeGroup, { tolerance; arrowsAlways }>`: Hạt `{ tolerance: 0.25, arrowsAlways: true }` (đề xuất,
  chỉnh khi thử với trẻ; Mầm Vẽ Kana đang 0,2 ở `ageConfig.ts:122`).
- Sai: Tomo nhắc (`phrases.traceWrong`), vẽ lại nét đó; sai 2 lần một nét thì nét mẫu nháy (AB-Q5 (a): không Đèn Pin).
- Kết quả: `firstTry` / `wrong` theo `en-letter-<x>`; sao `starsByMistakes` (`result.ts:22-24`).

### 7.2. Tìm Chữ (`find`)

Tìm Chữ và Chữ và Hình dùng chung luật `find/LetterChoiceGame.ts` (thay hai file `FindGame.ts` / `PictureGame.ts`) và màn
`find/LetterChoiceView.vue` theo `mode`; `FIND_CONFIG` / `PICTURE_CONFIG` (`ageConfig.ts`) đặt `maxOptions`, `timesEach`.
Đúng thì đọc "B … ball" rồi tự sang lượt sau (chờ đọc xong và ít nhất `FEEDBACK_MS`), không có nút "Tiếp".

`FindGame.ts` (thuần, nhận `Rng` như `RainGame`):

- mỗi lượt hỏi một chữ của màn; mỗi chữ hỏi 2 lần (tổng ≈ 4–6 lượt, 1–2 phút); lựa chọn = chữ đúng + chữ nhiễu lấy từ
  chữ của màn và chữ đã học trước (theo `alphabet.levels` trước màn này), số lựa chọn theo AB-Q2;
- `answer(letter)`: đúng → lượt sau; sai → giữ lượt, đếm sai; sai lần 2 → `reveal` (chữ đúng sáng);
- chữ hoa / thường theo AB-Q4; không đồng hồ;
- `FindView.vue`: ô chữ ≥ 80 px, ✓ / ✗ + nảy (UI-1), nút "Nghe lại" đọc lại lời mời.

### 7.3. Chữ và Hình (`picture`)

`PictureGame.ts`: mỗi lượt một chữ to và 2–3 hình (hình đúng = `word.emoji` của chữ, hình nhiễu = từ ví dụ của chữ khác
đã học); chạm hình đúng. Lời mời: "A is for apple" (`letterIntroSegments`, §9.2). Cùng luật sai / reveal như Tìm Chữ.
Ghép kiểu chạm (không kéo) vì trẻ 3–4 tuổi kéo khó; trò chỉ dùng chạm theo AB-3.

### 7.4. Đăng ký trò

- `registry.ts:22-86`: thêm 3 dòng `GameInfo` (Tô Chữ ✍️, Tìm Chữ 🔍, Chữ và Hình 🖼️; icon tạm tới khi có icon hoạ sĩ,
  UI-2).
- `gameNamesVi` (`speech.ts:102-112`) thêm 3 tên (kiểu `Record<GameKind>` bắt buộc; test giữ khớp registry).
- `gamesFor(subject)` (`registry.ts:93-95`) dùng cho Chơi tự do: **bỏ 3 trò chữ cái** (chúng chỉ chơi qua màn chữ cái).
- `review.ts` `RECOGNIZE_GAMES` / `RECALL_GAMES`, `ITEM_GAMES` (`regions.ts:173`) không thêm trò chữ cái.
- `tools/content-sources/src/reviewSheet.ts:76` dùng `gameNamesVi`: tự có tên mới.

## 8. Màn của Hạt và điều hướng

### 8.1. Màn `abc`

- `AppScreen` (`native/backButton.ts:2-3`) thêm `'abc'`; `AD_SCREEN.abc = 'home'` (`App.vue:400-412`; quảng cáo vẫn bị
  từ chối vì tuổi).
- `firstScreen` (`App.vue:195-201`): hồ sơ Hạt → `'abc'` thay `'home'` (cảnh mở đầu giữ như hiện nay: `introSeen ===
  false` thì `'intro'` trước). Mọi chỗ "về trang chủ" / "về đảo" (`exitGame`, kết thúc lượt, đổi hồ sơ, Back) đi qua một
  hàm `homeScreen()` trả `'abc'` cho Hạt. Bản làm (việc 5): một watcher `[screen, hatCorner]` (`flush: 'sync'`) trong
  `App.vue` đổi `'home'` / `'island'` thành `'abc'` cho Hạt và `'abc'` thành `'home'` cho nhóm khác, nên lệnh gán `screen`
  thêm sau này cũng đi qua. `hatCorner` chỉ bật khi file chữ cái đã hiện (`alphabetHost`), trước đó Hạt dùng trang chủ thường.
  Cài đặt của Hạt và màn Tài khoản mở từ dải báo đồng bộ (hồ sơ trẻ nhỏ đã đăng nhập) qua cổng phụ huynh (`parentGateNext`).
- `views/AlphabetHomeView.vue` theo AB-Q1 (a): Tomo, nút "Chơi" lớn → `playLevel(nextAlphabetLevel(doc))`, dải
  26 chữ (chữ của màn đã xong sáng; chạm đọc `letterSegments`), nút đổi hồ sơ, nút Cài đặt. Mọi nút `isLittle` → đọc tên
  trước khi chuyển (`readLabel`, như `HomeView.vue:53-63`).
- Bảng kết quả (`ResultPanel.vue`): "Màn tiếp" → màn chữ cái tiếp theo; "Về" → `'abc'`. Không lời mời thưởng (quảng cáo
  bị từ chối với Hạt, `RewardOffer` không hiện).

### 8.2. Hạt không thấy

Trang chủ `HomeView` (đảo, `MissionCard`, `StreakBadge`), `IslandView` (bản đồ, tầng, Chơi tự do, `ReviewButton`), lượt
ôn, lời mời quảng cáo có thưởng, nút "Bỏ quảng cáo" ngoài khu phụ huynh. Nhiệm vụ / chuỗi ngày / Đèn Pin theo AB-Q5 (đề
xuất: không hiện; ngày học vẫn ghi). Đường vào màn khác (lối tắt, mã màn cũ) với hồ sơ Hạt quay về `'abc'`.

### 8.3. Cài đặt

Theo UI-8 (`ui-redesign` việc 6, xong 2026-12-11): lớp bé (âm thanh, giọng UK / US) mở thẳng, phần còn lại sau nút giữ 2
giây và cổng phụ huynh (`SettingsView.vue`, `ParentHoldButton.vue`). Trước đó theo AB-Q13 (a), hồ sơ Hạt mở Cài đặt qua
`ParentGate` cho cả màn.

### 8.4. Giờ chơi

`playTime` đếm khi màn `game` (`App.vue`, như mọi trò). Giới hạn theo AB-Q10 (15 phút, cổng phụ huynh). Ba trò
không có đồng hồ trong trò.

## 9. Giọng đọc

### 9.1. Câu mới trong `phrases.ts`

`profileAgeHat`, `abcPlay` ("Chơi nào!"), `traceIntro`, `traceWrong`, `traceLower` ("Giờ tô chữ thường nhé."),
`findIntro` (phần tiếng Việt của "Tìm chữ … nào"), `pictureIntro`, `abcAllDone` (AB-Q6), lời khen dùng lại
`phrases.correct`…; nút đọc tên (`buttonPlay`, `buttonSwitchProfile`, `buttonSettings` đã có). Ngôn ngữ theo AB-Q7 (đề
xuất (a): câu tiếng Anh ngắn "Find", "is for" là đoạn `en`; tiếng Việt là `translationSegment`).

### 9.2. Đọc một chữ (AB-4)

```ts
/** "B … ball": tên chữ (giọng tiếng Anh) rồi từ ví dụ, kèm nghĩa tiếng Việt (dòng dịch). Có `phoneme` thì chen giữa. */
export function letterSegments(letter: AlphabetLetter): SpeechSegment[];
/** "A is for apple": chữ, "is for", từ ví dụ — ba đoạn tạo sẵn ghép lại (như Duolingo ABC ghép nhiều đoạn). */
export function letterIntroSegments(letter: AlphabetLetter): SpeechSegment[];
```

Đoạn tên chữ dùng `text` = chữ hoa (`en|B`), khác đoạn chữ thường `en|b` đã có cho Đèn Pin (`speech.ts:69-75`). Z theo
giọng đang chọn: giọng UK đọc "zed", US "zee"; nếu giọng máy đọc sai thì `say` (§9.3). Ngừng giữa hai đoạn dùng khoảng
nghỉ sẵn có giữa các đoạn của `speaker.say`.

### 9.3. Chữ đọc thay (`say`)

- `SpeechSegment` thêm `say?: SpokenAs` (`{ uk?, us? }`, chữ đưa cho công cụ tạo âm thanh theo giọng; bản làm việc 6.2 dùng
  kiểu theo giọng như `AlphabetLetter.say` thay cho một chuỗi); khoá vẫn là `lang|text`, phụ đề vẫn là `text`. Tên file tạo
  sẵn thêm chữ đọc thay khi nó khác `text`, nên sửa `say` thì `generate.py` tạo lại file đó.
- `export-speech-list` ghi `say` theo giọng (UK / US) vào `tools/tts/speech-list.json`; `generate.py` dùng `say` nếu có,
  không thì `text` (test `test_generate.py`).
- Theo AB-Q15 (a): chủ sản phẩm nghe 26 tên chữ × 2 giọng + 26 từ ví dụ, ghi `say` cho chữ sai.

### 9.4. Danh sách âm thanh

`collectSpeech` (`speech.ts:151-185`) thêm `extra.alphabet`: tên chữ, `say`, từ ví dụ, nghĩa, "is for", tên 3 trò (qua
`gameNamesVi`), câu mới. Test: mọi chữ A–Z và mọi từ ví dụ có trong danh sách, không trùng khoá.

## 10. Quảng cáo, mua, cổng phụ huynh, dữ liệu trẻ em

- `decide` từ chối Hạt ở mọi vị trí (`isLittle`, §2.2); `pnpm ads:check` không đổi. `docs/ads.md` mục 4 thêm Hạt vào
  dòng "Mầm, hoặc chưa có hồ sơ".
- Cổng phụ huynh trước: đăng nhập (`AccountView.vue`, sửa lỗ hổng §2.2), mua (`BuyAdFree.vue:22`), đổi nhóm tuổi, link
  ra ngoài (mvp-android CC-22), hết giờ (§8.4).
- Google Play: app đã khai báo nhóm "5 tuổi trở xuống" (`docs/game-design.md:571`), không đổi khai báo; ghi chú vào
  `docs/mobile-app.md` khi cập nhật trang cửa hàng.
- Không dữ liệu cá nhân mới; nhóm tuổi vẫn là mã.

## 11. Không cần mạng

- `data/alphabet/en.json` vào bundle chính, `data/letter-strokes.json` vào chunk lazy: cả hai là JS / JSON trong `dist`,
  đã nằm trong `globPatterns` (`apps/game/vite.config.ts:113`). Không loại file mới.
- Âm thanh mới theo đường hiện có: web `runtimeCaching` + tải sẵn (`vite.config.ts:116-119`), Android asset pack
  `audio_bundled` (spec `play-asset-delivery`) qua `scripts/release-audio.mjs`.
- Emoji từ ví dụ theo bộ Twemoji đóng gói của UI-15 khi có.
- E2E `offline.spec.ts`: hồ sơ Hạt tắt mạng vẫn chơi đủ ba trò.

## 12. Test

| Lớp | File | Kiểm |
|---|---|---|
| Nhóm tuổi | `packages/content/src/ages.test.ts`, `apps/game/src/littleAges.test.ts` | `AGE_GROUPS`, `isLittle`; bảng mọi luật theo nhóm (§2.2), Hạt = Mầm ở cột trẻ nhỏ |
| Gói | `progress/migrate.test.ts`, `merge.test.ts`, `record.test.ts` | Đọc gói 1 / 2 / 3; `'hat'` hợp lệ; `schemaOf` (theo AB-Q12); đổi Hạt ↔ Mầm đổi `schema`; gộp giao hoán / kết hợp / chạy lại; gói 4 → `'newer'`; id `en-letter-*` không tạo thẻ ôn |
| Máy chủ | `apps/server/test/sync.e2e.test.ts` | §3.4 |
| Dữ liệu | `alphabet.test.ts`, `validate-alphabet.test.ts`, `released.test.ts` | §4.5; mã chữ cái chỉ thêm cuối; file `draft` không phát hành |
| Mở khoá | `progress/alphabet.test.ts`, `unlock.test.ts` | Chuỗi mở màn chữ cái; `islandNext` theo AB-Q9; mọi test `unlock` cũ không đổi |
| Nét | `letterStrokes.test.ts`, `strokeMatch.test.ts` | SVG → điểm; nét chấm; mọi nét kana dài hơn `DOT_MAX` |
| Luật trò | `TraceGame.test.ts`, `FindGame.test.ts`, `PictureGame.test.ts`, `KanaTrace.test.ts` (giữ) | Lượt, sai, reveal, sao, id kết quả |
| Màn | `TraceView.test.ts`, `FindView.test.ts`, `PictureView.test.ts`, `AlphabetHomeView.test.ts`, `KanaView.test.ts` (giữ) | Lời đọc theo thứ tự (`invocationCallOrder`), `finish`, đọc tên nút |
| Giọng | `speech-alphabet.test.ts`, `tools/tts/test_generate.py` | §9.4; `say` |
| E2E | `apps/game/e2e/alphabet.spec.ts` (+ `offline.spec.ts`, `ads-off.spec.ts`, `progress.spec.ts`) | Khổ máy tính + điện thoại: tạo hồ sơ Hạt → góc chữ cái → ba trò (tô bằng nút ẩn "Tô giúp nét" như `kana-auto-stroke`, thêm một nét bằng `page.mouse`) → sao → màn tiếp; không có phần tử quảng cáo; Mầm có tiến độ `en-r1` cũ không mất sao, `en-r1-l1` vẫn mở; tắt mạng; ảnh `shot()` |

Mọi file code bị đổi đạt 100% dòng (`pnpm -r test:coverage` → `pnpm coverage:changed`). Phần vẽ SVG không test được bằng
unit thì `/* v8 ignore … -- lý do */` và có E2E phủ.

## 13. Tài liệu cần sửa (cùng commit với code)

- `AGENTS.md` mục 2.4: "Bốn nhóm Hạt (3–4) / Mầm (5–8) / Chồi / Cây"; Hạt không bản đồ, không quảng cáo.
- `docs/game-design.md`: mục 4 thêm cột Hạt; mục 5.4 thêm ba trò chữ cái; mục 7.1 ghi màn chữ cái ở đầu vùng 1; mục 12.1
  thêm dòng spec `alphabet` (AB-1…AB-5 + câu trả lời AB-Q); mục 12.2 các AB-Q còn chờ.
- `.kiro/specs/ui-redesign/requirements.md`: ghi chú UI-11 đã được AB-2 sửa.
- `docs/ads.md` mục 4; `docs/content-authoring.md` mục mới "Chữ cái (Tô Chữ, Tìm Chữ, Chữ và Hình)" (file, trường, soạn
  SVG, `pnpm letter-strokes`, duyệt); `AGENTS.md` mục 4 thêm lệnh `pnpm letter-strokes`.
- `docs/feature-checklist.md`: dòng nhóm tuổi, dòng ba trò mới; `docs/ai/00-overview.md`, `docs/ai/40-conventions.md`
  bảng "file để copy" (TraceBoard cho trò tô).
- `.kiro/specs/mvp-accounts/design.md`: máy chủ nhận `schema` 3.

## 14. Rủi ro

- Giọng máy đọc chữ đứng riêng sai (A, I, Z): giảm bằng `say` + nghe duyệt (AB-Q15).
- Tô bằng ngón tay của trẻ 3 tuổi lệch nhiều: ngưỡng `TRACE_CONFIG.hat` chỉnh sau khi thử; không phạt (vẽ lại không giới
  hạn).
- `ui-redesign` đổi cùng file (`HomeView`, `App.vue`, `ageConfig`, `SettingsView`): rebase theo thứ tự AB-Q13.
