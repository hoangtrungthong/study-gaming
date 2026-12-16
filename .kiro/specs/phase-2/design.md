# Tài liệu thiết kế — Giai đoạn 2 "Mở rộng" (phase-2)

> Viết ngày 2026-12-10 trên `main` `88002c6` (đã có merge `alphabet` PR #41). P2-Q1…P2-Q40 đã chốt (`requirements.md`):
> P2-Q9 là (b), còn lại (a). Chỗ dựa vào quyết định nào thì ghi "(P2-Qn)". Chỗ requirements để ngỏ cách làm kỹ thuật thì ghi
> **đề xuất** và liệt kê ở mục 12 "Cần chủ sản phẩm xác nhận". Không có quyết định sản phẩm mới trong tài liệu này.

Requirements được viết trên nhánh `feat/alphabet-corner` chưa merge. Mọi `file:dòng` dưới đây đã kiểm lại trên `main` hiện tại.

## 1. Tổng quan các lớp

```
packages/content/
  src/types.ts             GameKind + 'typing' + 12 trò P2-B + 'boss'; LearnItem.topic; kiểu nội dung mới       — §3, §4
  src/typing.ts (mới)      TYPING_LESSONS, FINGER_OF, typingWords(), qwertyDone()                                    — §2
  src/regions.ts           gameAllowed cho trò mới; isCornerGame (chữ cái + gõ)                                      — §2.6, §4
  src/validate.ts          REGION_SHAPE nhận màn 7 là trùm; gameOrderErrors bỏ lỗi "không có màn trùm";
                           kiểm topic, truyện, đơn bánh, bảng ghép kanji, đoạn code                                  — §4, §5
  src/progress/types.ts    PROGRESS_SCHEMA = 4: typingBest, decor (đề xuất: một lần nâng gói cho cả giai đoạn)       — §3
  src/progress/unlock.ts   màn trùm không là cổng, không tính vào "vùng xong"                                         — §5.3
  src/progress/report.ts   parentReport() (mới)                                                                       — §8.2
  src/progress/decor.ts    ownedDecor(), placeDecor() (mới)                                                           — §7
  data/decor.json, data/stories/en.json, data/bakery/ja.json, data/kanji-parts/ja.json, data/dialogues/<môn>.json …

apps/game/src/
  components/QwertyKeyboard.vue (mới)   bàn phím QWERTY dùng chung (Luyện gõ, Mưa Chữ / Viết Lại Từ của Mầm)          — §2.3
  games/typing/            TypingGame.ts + TypingView.vue                                                             — §2
  games/<trò>/             12 trò P2-B, mỗi trò <Trò>Game.ts + <Trò>View.vue                                          — §4
  games/boss/              BossGame.ts + BossView.vue (chạy các đợt trò của vùng)                                     — §5
  views/TypingHomeView.vue, views/TomoHouseView.vue, views/ParentCornerView.vue (mới)                                 — §2, §7, §8
  progress/playTime.ts     giới hạn theo cài đặt của hồ sơ                                                            — §8.3
  billing/appStore.ts (mới), account/appleNative.ts (mới)                                                             — §9
  ios/ (mới, Capacitor)                                                                                               — §9

apps/server/   migration: thêm 'app_store' (mua), 'apple' (đăng nhập); POST /billing/apple/verify,
               POST /billing/apple/notifications, POST /auth/apple                                                    — §9
tools/content-sources/  review-sheet lọc theo vùng; build-tiers xoay trò mới cho vùng chưa duyệt; gắn topic          — §6
```

Nguyên tắc như các spec trước: luật ở class / hàm TS thuần có unit test (mẫu `RainGame`), Vue chỉ vẽ và gọi hành động; luật
dùng chung với máy chủ ở `packages/content/src/progress/`. Không thêm thư viện, trừ hai thư viện đã nêu ở P2-Q36, P2-Q37 (xem
mục 12, điểm X-1).

### 1.1. Phụ thuộc vào việc đang làm ở nhánh khác

| Việc đang làm | Đụng tới | Nhóm phải chờ |
|---|---|---|
| `alphabet` việc 6–8 (giọng đọc chữ cái, E2E, tài liệu) | `phrases.ts`, `collectSpeech`, âm thanh tên chữ (`letterNameSegment`, `alphabet.ts:38`) | P2-A cần âm thanh tên chữ (P2-Q6): phần luật làm trước, phần đọc chờ alphabet 6.2–6.3 |
| `ui-redesign` việc 2–3 (token, thành phần dùng chung) | mọi `.vue` mới | Màn mới dùng token / nút chung khi đã merge; làm trước thì dùng biến CSS hiện có rồi đổi khi rebase |
| `ui-redesign` việc 6 (Cài đặt hai lớp, cổng giữ 2 giây, chuỗi ngày Mầm) | `SettingsView.vue`, `ParentGate.vue` | P2-E (lối vào Góc phụ huynh, P2-Q29) |
| `ui-redesign` việc 7 (bản đồ đường đi) | `IslandView.vue` | Nút màn trùm trên bản đồ (§5.4) |
| `ui-redesign` việc 8 (quảng cáo UI-12) | `ads/rules.ts`, `ResultPanel` | Lời mời "nhân đôi đồ" (§7.3) |
| `play-asset-delivery` việc 1 (phần chạy) và 6 | AAB, `app:size` | Đo dung lượng sau vùng mới (P2-C, Yêu cầu 7.3) |

## 2. P2-A — Luyện gõ bàn phím

### 2.1. Chỗ đặt và điều hướng (P2-Q1)

- Màn mới `'typing'` trong `AppScreen` (`native/backButton.ts:2`), như `'abc'`. Nút "Luyện Gõ ⌨️" trên `HomeView.vue` (cạnh ba
  đảo, phát `emit('typing')`). Hạt không thấy: Hạt dùng góc chữ cái làm trang chủ (`App.vue:134-137`), và nút ẩn khi
  `settings.ageGroup === 'hat'` (AB-2).
- `views/TypingHomeView.vue`: Tomo, dải bài theo thứ tự (bài xong có sao, bài kế tiếp mở, bài sau khoá), nút "Chơi" vào bài kế
  tiếp; Cây thêm nút "Thử thách tốc độ" (§2.5). Đọc tên nút cho trẻ nhỏ (`readLabel`, như `HomeView.vue:65`).
- Vào bài: `App.vue` gọi `start('en', level, 'level')` (`App.vue:326`) với `Level` dựng từ bài (§2.2), nên dùng lại màn `'game'`,
  cổng hết giờ (`playLocked`), đếm phút chơi, `ResultPanel`. "Màn tiếp" / "Về" của bài đưa về `'typing'`.
- `AD_SCREEN.typing = 'island-map'` (`App.vue:464`): **đề xuất**, để luật quảng cáo của góc giống bản đồ (Cây có banner, trẻ nhỏ
  không có). Trong bài là `'playing'` như mọi trò (không quảng cáo).
- Nút quay lại Android: `'typing'` → `'home'` (thêm vào `backAction`, `native/backButton.ts:39`).

### 2.2. Bài (P2-Q4, P2-Q7)

`packages/content/src/typing.ts` (dữ liệu trong code, không cần duyệt riêng vì chỉ là thứ tự phím; từ lấy từ `en.json` đã duyệt):

```ts
export interface TypingLesson {
  id: `typing-l${number}`;
  /** Phím mới của bài (chữ thường). */
  newKeys: string[];
  /** 'keys': gõ từng chữ; 'words': gõ từ chỉ gồm phím đã học. */
  kind: 'keys' | 'words';
}
export const TYPING_LESSONS: readonly TypingLesson[];
/** Ngón phụ trách mỗi phím (P2-Q5): 'L5'…'L2' trái út → trỏ, 'R2'…'R5' phải trỏ → út. */
export const FINGER_OF: Readonly<Record<string, Finger>>;
export function keysUpTo(lessonId: string): string[];
/** Từ cho bài 'words': từ trong vùng đã duyệt của `en`, mọi chữ thuộc `keys`, dài 2–6 chữ; ưu tiên từ người chơi đã gặp. */
export function typingWords(keys: readonly string[], deck: Deck, seen: ReadonlySet<string>, rng: Rng): LearnItem[];
/** Đã xong chặng QWERTY (P2-Q9): bài từ của hàng dưới có sao. */
export function qwertyDone(doc: Pick<ProgressDoc, 'levels'>): boolean;
```

Thứ tự **đề xuất** (18 bài, mỗi bài 2 phím mới, P2-Q4 (a)):

| Bài | Phím mới | Loại |
|---|---|---|
| 1–4 | F J · D K · S L · A G | keys |
| 5 | H | keys (ôn cả hàng cơ sở) |
| 6 | — | words: hàng cơ sở (`sad`, `dad`, `glass`, `flag`… — `en.json` hiện có 13 từ chỉ gồm A S D F G H J K L) |
| 7–11 | E I · R U · T Y · W O · Q P | keys |
| 12 | — | words: hàng cơ sở + hàng trên (`en.json` có 385 từ) |
| 13–16 | V M · B N · C X · Z | keys |
| 17 | — | words: ba hàng chữ (hết chặng QWERTY) |
| 18 | — | words: tổng hợp, từ dài hơn |

- Mã bài `typing-l<n>` nằm trong `doc.levels` như màn thường (`isStarLevel`, `record.ts:35`), nên sao, ngày học, phút chơi tự có
  (Yêu cầu 1.5). Không vào `released-level-ids.json` (không thuộc vùng, không làm cổng); **đề xuất** thêm mã vào một danh sách
  riêng `TYPING_LESSONS` và test "mã bài đã phát hành không đổi, chỉ thêm cuối" như `released.test.ts`.
- `LevelResult.firstTry` / `wrong` để rỗng: phím không phải `LearnItem`, và từ của bài gõ không được tạo thẻ ôn (Yêu cầu 1.5;
  `isLearnItemId` sẽ nhận id từ `en-*` nếu ghi vào).
- Mỗi bài 1–3 phút (Yêu cầu 1.3): bài `keys` 20 lượt gõ (Mầm 12), bài `words` 6 từ (Mầm 4). **Đề xuất**, chỉnh sau khi thử.
- `GameKind` thêm `'typing'`; `registry.ts` thêm một dòng; `gamesFor` (`registry.ts:118`) bỏ trò này như ba trò chữ cái
  (`isCornerGame` = `isAlphabetGame` hoặc `'typing'`); `validateRegions` báo lỗi khi màn vùng dùng `typing`.

### 2.3. Bàn phím QWERTY dùng chung (P2-Q2, P2-Q3, P2-Q5)

`components/QwertyKeyboard.vue` — chỉ vẽ, không chấm:

```ts
defineProps<{
  /** Phím đang sáng (bài gõ, Đèn Pin). Mưa Chữ / Viết Lại Từ không truyền: phím không sáng (P2-Q9). */
  highlight?: string | null;
  /** Tô màu ngón và hiện hình hai bàn tay (P2-Q5). */
  fingers?: boolean;
  /** Phím chỉ hiện, không bấm được (phím chưa học vẫn hiện để trẻ thấy vị trí). */
  disabled?: readonly string[];
}>();
defineEmits<{ press: [key: string]; backspace: [] }>();
```

- Ba hàng chữ Q…P / A…L / Z…M và phím ⌫ (chỉ hiện ở Mưa Chữ / Viết Lại Từ). Gờ dưới F và J.
- Cỡ: điện thoại dọc phím ≈ 36 × 48 px (10 phím một hàng ở 390 px), máy rộng ≥ 768 px phím 64 px. Đây là **ngoại lệ UI-7 cho
  riêng thành phần này** (P2-Q3), ghi trong comment và trong `docs/game-design.md` mục 4.
- Phím vật lý: lắng nghe `keydown` trên `window` khi thành phần đang hiện, đọc `event.code` (`KeyA`…`KeyZ`, `Backspace`), bỏ qua
  khi có Ctrl / Alt / Meta hoặc `event.repeat`. Không có ô `<input>` nào được focus, nên bộ gõ Telex / tiếng Nhật không soạn
  chữ (Yêu cầu 2.4). Hàm thuần `keyFromCode(code)` để test.
- `data-testid="qkey-<chữ>"`; `aria-label` là chữ hoa; phím sáng có `aria-current`.

### 2.4. Luật bài `TypingGame.ts`

Theo mẫu `RainGame.ts`: nhận `lesson`, `words`, `rng`, cấu hình tuổi; trả sự kiện.

- `target()`: chữ (hoặc chữ tiếp theo của từ) đang chờ. `press(key)` → `'ok' | 'wrong'`. Sai: không trừ gì, phím đúng nhấp nháy,
  Tomo đọc lại chữ (P2-Q8). `mistakes` đếm số **chữ sai lần đầu** (như `starsByMistakes`, `games/result.ts:22`).
- Sao: `starsByMistakes(mistakes, total, usedHint)`; Đèn Pin từ kho chung (`useHint`, `games/hints.ts:15`), tô sáng phím và ngón,
  tối đa 2 sao (`capForHint`, Yêu cầu 3.2).
- Lời đọc: lần đầu gặp phím mới `viSegment("Tìm phím")` + tên chữ tiếng Anh theo giọng UK / US (`letterNameSegment`,
  `alphabet.ts:38`, P2-Q6) + `viSegment("ngón trỏ trái")`; các lần sau chỉ tên chữ. Bài từ: `termSegment` của từ + dòng dịch.
  Nút "Nghe lại" ở `GameHud` (Yêu cầu 2.5). Câu mới vào `phrases.ts` để tạo sẵn âm thanh.
- Cấu hình `TYPING_CONFIG: Record<AgeGroup, …>` trong `ageConfig.ts` (khoá `hat` giữ cho đủ kiểu, Hạt không vào).

### 2.5. Tốc độ và kỷ lục (P2-Q8)

- Mầm: không đồng hồ. Chồi: công tắc "Đếm giờ" trên `TypingHomeView` (mặc định tắt); bật thì hiện thời gian và kỷ lục giờ của
  bài. Cách "lấy thêm sao" khi bật đồng hồ: xem mục 12, điểm A-3.
- Cây: "Thử thách tốc độ" 60 giây, từ của mọi phím đã học; đo **từ / phút** = (số chữ gõ đúng / 5) / phút và độ chính xác. Kỷ
  lục lưu trong gói (`typingBest`, §3), gộp lấy số cao hơn. Thử thách không ghi sao, mã `typing-speed` không vào `levels`.

### 2.6. Bàn phím của Mầm trong Mưa Chữ và Viết Lại Từ (P2-Q9 (b), P2-Q10 (a))

- Một hàm `littleKeyboard(doc, settings): 'letters' | 'qwerty'` ở `apps/game/src/games/keyboardMode.ts`: `'qwerty'` khi
  `isLittle(age)`, `qwertyDone(doc)` và phụ huynh không tắt (`settings.littleQwerty !== false`); còn lại `'letters'`.
- `RainView.vue:52` (`virtualKeyboard`) và `WriteView.vue:270` (`config.virtualKeyboard`) giữ ô nhập `readonly` như nay; chỉ đổi
  thành phần: `'letters'` → `VirtualKeyboard` (hiện có), `'qwerty'` → `QwertyKeyboard` không `highlight` (phím cần gõ không sáng).
  `press` / `backspace` dùng lại hàm hiện có (`RainView.vue:249-256`, `WriteView.vue:143-150`).
- Tiếng Nhật: QWERTY gõ romaji vào ô; `game.submit` và `romajiPreview` (`RainView.vue:79`) đã nhận romaji như Chồi / Cây, nên
  không đổi luật chấm (Yêu cầu 4.2).
- Khu vực chơi không bị che (10.6): QWERTY cao hơn bàn phím chữ; Mưa Chữ co vùng mưa theo chiều cao còn lại (`ResizeObserver` đã
  có trong `RainScene`). Kiểm bằng E2E khổ 390 × 844.
- Công tắc của phụ huynh `settings.littleQwerty` (mặc định bật): nằm ở lớp sau cổng của Cài đặt (UI-8). Trước khi ui-redesign
  việc 6 merge, đặt sau `ParentGate` trong `SettingsView.vue` như đổi nhóm tuổi (`SettingsView.vue:160`). **Đề xuất.**
- Chồi / Cây không đổi (Yêu cầu 4.3).

### 2.7. Đã làm, lệch so với thiết kế (2026-12-13, `main` `6064ec0`)

Việc 1–5 đã merge (PR #49, #50, #56, #58, #60, #67). Báo cáo từng phần ở `docs/dod/` (danh sách trong
`docs/dod/phase-2-typing_2026-12-13.md`). Phần dưới chỉ ghi chỗ code khác hoặc chi tiết hơn §2.1–§2.6.

**File.** Bài: `packages/content/src/typing.ts`. Bàn phím: `apps/game/src/components/QwertyKeyboard.vue`, `components/qwerty.ts`.
Luật: `games/typing/TypingGame.ts`, `TypingSpeed.ts`. Màn: `games/typing/TypingView.vue`, `TypingSpeedView.vue`,
`views/TypingHomeView.vue`. Bàn phím của Mầm: `games/keyboardMode.ts`. Số lượt: `TYPING_CONFIG` (`games/ageConfig.ts:178`).

**Bài (§2.2, A-1, A-2).**

- 18 bài đúng bảng §2.2. `TypingLesson` thêm `wordLength?`. Bài 18 lấy từ 5–8 chữ, các bài từ khác 2–6 (`WORD_LENGTH`).
- Thêm các hàm: `typingLesson`, `lessonWords`, `typingStates`, `nextTypingLesson`, `typingLessonAfter`, `learnedTypingKeys`.
  `typingWords` nhận thêm `options` (vùng, độ dài). Chỉ lấy chữ thường a–z, không trùng chữ.
- `qwertyDone` = `levels['typing-l17']` có mặt (`QWERTY_STAGE_LESSON`, `typing.ts:85`). Bài đầu mở sẵn. Bài sau mở khi bài
  ngay trước có sao.
- Bài 6 chưa có từ: vùng đã duyệt (`en-r1`, `en-r2`) không có từ nào chỉ gồm hàng cơ sở. Bài từ không có từ thì chơi như bài
  phím (`wordMode`, `TypingView.vue:108`).
- Số lượt theo A-2: 20 phím / 6 từ, Mầm 12 / 4. Khoá `hat` có giá trị cho đủ kiểu, Hạt không vào được.

**Bàn phím (§2.3).**

- Có thêm prop `backspace`: ⌫ chỉ hiện ở Mưa Chữ / Viết Lại Từ.
- `keyFromEvent` (`qwerty.ts:41`) bỏ phím khi có Ctrl / Alt / Meta, phím lặp, hoặc đang gõ vào một ô soạn chữ. Bàn phím cũng
  không nhận phím khi màn bị lớp khoá `inert` phủ.
- Phím 64 px chỉ khi màn rộng ≥ 768 px **và** cao ≥ 600 px. Màn rộng 320 px thì phím còn khoảng 25 px.

**Luật bài (§2.4).**

- `press()` trả `'ok' | 'wrong' | null` (`null` khi đã xong bài).
- Lần đầu gặp phím mới có cờ `firstMeet`. Sau đó phím mới và phím ôn xen nhau, không có ba lượt liền cùng một phím.
- Phím sáng:
  - bài phím: phím cần gõ luôn sáng, không có nút Đèn Pin;
  - bài từ: phím không sáng. Chỉ sáng khi dùng Đèn Pin, hoặc sau một lần gõ sai cho tới khi gõ đúng.
- Gõ sai: phím đúng nhấp nháy 900 ms, Tomo đọc "Tìm phím" + tên chữ.
- Phím chưa học không bấm được, nên không tính là sai.
- Sao theo `starsByMistakes` (`games/result.ts:22`): sai 1–2 lần được 2 sao.

**Màn và điều hướng (§2.1, A-5).**

- `GameHud` thêm prop `backLabel` ("← Luyện Gõ"), `ResultPanel` thêm `exitLabel` ("Về Luyện Gõ").
- Rời bài (nút, Back, màn mua, màn Tài khoản) về góc Luyện Gõ.
- Chạm bài khoá thì Tomo nói vì sao. Xong cả 18 bài thì "Chơi" mở bài 18.
- Hồ sơ đổi thành Hạt khi đang ở góc thì về trang chủ. `AD_SCREEN.typing = 'island-map'` (`App.vue:540`).

**Tốc độ (§2.5, A-3, P2-4).**

- Chồi: công tắc "Đếm giờ" (`typing-clock-switch`) và kỷ lục giờ của bài chỉ lưu trên máy (`DeviceStateV1.typingClock`,
  `setTypingClock` / `saveLessonTime` ở `progress/store.ts`). Lý do: gói 4 không có trường cho chúng.
- Đồng hồ (bài và thử thách) chạy từ phím đầu tiên.
- Cây: nút "Thử thách tốc độ" khoá tới khi có một bài xong (`App.vue:412`). Từ lấy theo `learnedTypingKeys`. Chưa có từ đã
  duyệt nào thì gõ từng chữ. Không tự đọc từng từ, có nút "Nghe lại".
- Từ / phút = (chữ đúng / 5) / phút, làm tròn, tối đa 200 (`TYPING_MAX_WPM`, `progress/types.ts:142`). Độ chính xác là phân
  số 0…1. Ô từ / phút hiện "–" trong 5 giây đầu.
- Đồng hồ dừng khi App giữ trò (`gamePaused`) hoặc app bị ẩn.
- Kỷ lục ghi bằng `recordTypingBest` (`progress/merge.ts:126`, cùng luật gộp). Không gõ đúng chữ nào thì không ghi. Kỷ lục
  ngoài khoảng (`validTypingBest`) coi như chưa có.
- Thử thách chạy ở chế độ `'free'`, mã `TYPING_SPEED_ID` không ghi sao. `ResultPanel` cho phép bỏ hàng sao.

**Bàn phím của Mầm (§2.6, A-4).**

- Làm đúng §2.6. Công tắc "QWERTY cho Mầm" nằm ở phần "Dành cho bố mẹ" của Cài đặt và hiện với mọi nhóm tuổi.
- `littleKeyboard` dùng `isLittle`, nên công tắc cũng áp dụng cho Hạt (Hạt không có Mưa Chữ / Viết Lại Từ).
- QWERTY chỉ có a–z và ⌫. Từ có `-` / `'` (`T-shirt`, `o'clock`) không gõ được. Vùng đã phát hành chưa có từ như vậy.

**Gói 4 (§3, P2-4).** Máy chủ có một thay đổi: gói app cũ (< 4) gửi lên thì giữ `playLimit`, `playExtra`, `littleQwerty`
theo dòng đang lưu (`keepNewSettings`). Cây chọn giới hạn 45 / 60 / 90 phút.

**Giọng đọc.** 20 câu `typing*` (`packages/content/src/phrases.ts`) và 8 tên ngón (`FINGER_NAMES_VI`) đã nằm trong
`pnpm speech-list`. Tới khi xong việc 6, các câu này dùng giọng của máy.

**Câu hỏi còn chờ chủ sản phẩm:** `docs/game-design.md` mục 12.2, số 8 và 9.

## 3. Gói tiến độ `schema: 4`

### 3.1. Vì sao phải nâng gói

- Thêm trường mới vào gói thì máy cũ phải thấy `'newer'` (`migrate.ts:150`) để không ghi đè (ràng buộc của alphabet; P2-Q28).
- Cài đặt nằm trong gói (`settings`, gộp "sửa sau cùng" cả khối, `merge.ts:106`). `parseSettings` của bản cũ **bỏ trường lạ**
  (`settings.ts:36`): bản cũ sửa tốc độ đọc là ghi đè cả khối, mất giới hạn giờ phụ huynh vừa đặt. Nên trường cài đặt mới
  (`playLimit`, `littleQwerty`) cũng cần gói mới.

### 3.2. Đề xuất: nâng một lần, ngay ở P2-A

P2-A là nhóm đầu tiên cần trường mới (`typingBest`). Nâng nhiều lần (P2-A, P2-E, P2-D) thì mỗi lần máy cũ lại bị chỉ đọc. **Đề
xuất**: một việc "Gói 4" làm ở đầu P2-A, khai báo luôn mọi trường của giai đoạn 2 (đều tuỳ chọn, thiếu = mặc định):

```ts
export const PROGRESS_SCHEMA = 4;
export interface ProgressDocV4<S> extends Omit<ProgressDocV3<S>, 'schema'> {
  schema: 4;
  /** Kỷ lục Thử thách tốc độ (P2-Q8). Gộp: lấy wpm cao hơn, bằng thì độ chính xác cao hơn. */
  typingBest?: { wpm: number; accuracy: number; at: Iso };
  /** Nhà của Tomo (§7). */
  decor?: DecorState;
}
// settings (kiểu ở apps/game): thêm playLimit?, playExtra?, littleQwerty? — §2.6, §8.3
```

- `schemaOf` (`progress/types.ts`) trả 4 cho mọi gói (P2-Q28 (a): mọi gói lên schema mới, kể cả Hạt).
- `migrateProgress` đọc 1…4; gói 2 / 3 lên 4 không thêm gì. `mergeProgress` thêm luật cho `typingBest`, `decor`; vẫn giao hoán,
  kết hợp, chạy lại không đổi.
- Máy chủ: không đổi code (chỉ kiểm vỏ, `sync.service.ts:41`); bản `@study/content` mới lên máy chủ **trước** app
  (`docs/deploy.md`). Test API: gói 4 lưu được; gói 5 → giữ nguyên, không ghi.
- Máy cũ: hồ sơ chỉ đọc, báo "Cập nhật game để đồng bộ" (đường `'newer'` có sẵn, `store.ts:340`).
- Nếu chủ sản phẩm muốn nâng riêng ở từng nhóm thì P2-E và P2-D mỗi nhóm tự thêm một bước `schema` (mục 12, điểm X-2).

## 4. P2-B — Khuôn trò mới

### 4.1. Khung chung cho mỗi trò (Yêu cầu 5)

- Thư mục `apps/game/src/games/<kind>/`: `<Trò>Game.ts` (luật, nhận `Rng`) + `<Trò>View.vue` (theo `ListenView.vue`: `GameHud`,
  `useFeedback`, `useHint`, phát `finish` với `LevelResult`).
- `GameKind` (`types.ts:103-104`), `gameNamesVi` (`speech.ts:102`), `registry.ts`, `gameAllowed` (`regions.ts:177`), cấu hình
  `Record<AgeGroup, …>` trong `ageConfig.ts` (nhóm không có trò thì ghi rõ trong comment và `gameAllowed` theo tuổi không cần:
  Hạt không vào bản đồ).
- `validateRegions` (`validate.ts:200`) thêm luật "màn có đủ nội dung" cho trò mới (bảng `need`, `validate.ts:241-245`).
- Bảng duyệt (`reviewSheet.ts:55`) có cột cho loại nội dung mới.
- Trò chưa có nội dung ở môn nào (I3, I6 ở tầng `kids`) không hiện ở Chơi tự do: `gamesFor` lọc thêm "có nội dung" (**đề xuất**).

### 4.2. Danh sách trò, theo thứ tự làm (P2-Q11, P2-Q12)

Mã `GameKind` là **đề xuất** (tiếng Anh, `AGENTS.md` mục 6).

| # | Trò | `GameKind` | Môn | Nội dung | Ghi chú luật |
|---|---|---|---|---|---|
| I2 | Đèn Nhị Phân | `binary` | it | Sinh số trong luật (không dữ liệu) | Mầm 3 bóng (0–7), Chồi 4–6, Cây 8. Đèn Pin bật sẵn bóng lớn nhất đúng |
| G7 | Đúng / Sai Siêu Tốc | `truefalse` | cả ba | Sinh từ `LearnItem` của màn: "từ = nghĩa" đúng hoặc ghép sai với nghĩa từ khác | Vuốt phải / trái (Pointer Events như `drag.ts`) + hai nút ✓ / ✗ cho bàn phím, trình đọc màn hình |
| G8 | Điền Chỗ Trống | `blank` | en, ja | Câu Xếp Câu có sẵn (`Sentence.chunks`), che một khối | Lựa chọn: khối đúng + khối của câu khác; Cây có `distractors` |
| E1 | Thư Viện Bay | `library` | en | `LearnItem.topic` (P2-Q13) | Sách bay ngang, chạm sách cùng nhóm; Mầm 1 nhóm, chậm |
| I5 | Dọn Kho Của Byte | `sort` | it | `LearnItem.topic` | Kéo thẻ vào 2–3 giỏ (`useDrag`) |
| J2 | Tiệm Bánh Ông Haru | `bakery` | ja | `data/bakery/ja.json` (P2-Q15) | Mầm 1 món số 1–3, Chồi 1 món 1–5, Cây 2 món 1–10; phụ đề 2 khách đầu |
| I4 | Phòng Lắp Máy | `assemble` | it | `data/assembly/it.json`: ô trên hình máy → id `LearnItem` linh kiện | Kéo linh kiện vào ô |
| G6 | Ai Nói Gì | `dialog` | cả ba | `data/dialogues/<môn>.json` | Nhân vật nói (âm thanh tạo sẵn), chọn câu đáp; Mầm chọn bằng hình |
| I6 | Gửi Thư Qua Mạng | `network` | it | Khuôn + file mẫu; nội dung chờ tầng IT sau (P2-Q17) | Kéo gói tin qua các nút |
| I3 | Săn Bọ | `bug` | it | Khuôn + file mẫu Python; nội dung chờ tầng IT sau (P2-Q17) | Chạm dòng lỗi, Tomo đọc giải thích |
| E3 | Truyện Nghe Chọn Nhánh | `story` | en | `data/stories/en.json` (P2-Q14) | Sai thì nhân vật hỏi lại, về chỗ rẽ |
| J3 | Ghép Bộ Kanji | `kanji` | ja | `data/kanji-parts/ja.json` (P2-Q16) | Ghép bộ, Tomo đọc âm Hán Việt |
| §5.6 | Màn trùm | `boss` | cả ba | Lấy từ vùng lúc chạy (§5) | Làm cuối |

E2 (Q-7), I7 (Q-13), I8 / I9 (Q-30) không làm (Yêu cầu 5.5).

### 4.3. Kiểu nội dung mới (`types.ts`)

```ts
/** Nhóm chủ đề cố định (P2-Q13). Danh sách mã ở TOPICS; content-check kiểm mã hợp lệ. */
LearnItem.topic?: Topic;
export interface BakeryFile { menu: string[] /* id LearnItem món ăn */; counters: string[] /* id LearnItem ひとつ…とお */ }
export interface StoryNode { id: string; text: string; textVi: string; choices?: { text: string; textVi: string; emoji?: string; next: string; correct: boolean }[] }
export interface Story { id: string; regionId: string; nodes: StoryNode[] }
export interface KanjiPart { kanji: string; parts: string[]; hanViet: string; meaningVi: string; itemId?: string }
export interface Dialogue { id: string; regionId: string; speaker: string; line: string; lineVi: string; choices: { text: string; textVi: string; emoji?: string; correct: boolean }[] }
export interface AssemblyBoard { id: string; slots: { itemId: string; x: number; y: number }[] }
export interface BugSnippet { id: string; lang: 'python'; lines: string[]; bugLine: number; explainVi: string }
export interface NetworkMap { id: string; nodes: { id: string; itemId: string }[]; path: string[] }
Level.story?: string; Level.dialogues?: string[]; Level.board?: string; Level.snippets?: string[]; Level.network?: string; Level.kanjiSet?: string[];
```

- Mã `TOPICS`: **đề xuất** dùng lại tên nhóm CEFR-J đã có trong `TOPIC_ORDER` (`tools/content-sources/src/buildTiers.ts:47`) ánh
  xạ về mã ngắn (`animal`, `food`, `color`, `family`, `body`, `clothes`, `place`…), thêm nhóm IT (`hardware`, `software`, `network`,
  `data`). Đầu vào có sẵn: `data/topics/en-A1.csv`, `ja-N5.csv` của content-sources.
- Kiểm (`validate.ts`): truyện chỉ dùng từ đã dạy tới vùng của nó (cùng cách `sentenceItems` của `validateRegionShape`), mọi
  `next` trỏ tới nút có thật, có ít nhất một đường tới kết; đơn bánh trỏ tới id có thật và có emoji; kanji thuộc 79 kanji N5,
  `parts` không rỗng, có `hanViet`; mỗi đoạn code có `bugLine` trong khoảng.
- Âm thanh: `collectSpeech` (`speech.ts:154`) gom câu truyện, lời thoại, câu khách đặt bánh (menu × số, ≈ 80 câu), giải thích lỗi.

### 4.4. Trò mới vào vùng (P2-Q23)

- `planGames` (`buildTiers.ts:325`) nhận thêm danh sách trò mới theo môn; chỉ đổi vùng **draft**, mỗi vùng tối đa 1 trò mới, thay
  một trò từ vựng ở màn dạy; giữ luật khác trò (`gameOrderErrors`) và Viết Lại Từ ở màn 5–6.
- Vùng đã duyệt không đổi trò, mã màn (test: chạy `build-tiers` lại trên dữ liệu thật thì vùng `reviewed` không đổi byte).

### 4.5. Đã làm, lệch so với thiết kế (2026-12-15, `main` `6bebc7f`)

Việc 11–14 đã merge (PR #59, #62, #63, #65, #66, #68, #70, #72, #73, #76, #77, #78, #79, #80, #88). Báo cáo từng phần ở
`docs/dod/` (danh sách trong `docs/dod/phase-2-games_2026-12-15.md`). Phần dưới chỉ ghi chỗ code khác hoặc chi tiết hơn
§4.1–§4.4. Số dòng `file:dòng` ở §4.1 là của lúc viết thiết kế, không còn đúng.

**Hiện trạng chung.** 12 trò đều có luật, màn, cấu hình tuổi (`*_CONFIG`, `apps/game/src/games/ageConfig.ts:205-355`) và có
trong `registry.ts`. **Chưa vùng nào có màn của trò mới**: `data/regions/*/*.json` chỉ có `match`, `rain`, `star`, `listen`,
`memory`, `write`, `sentence`, `kana`, `maze`. Ba trò từ vựng chơi được ở Chơi tự do (`truefalse` cả ba đảo, `library` en,
`sort` it) cùng `binary` (it). Tám trò còn lại (`blank`, `bakery`, `assemble`, `dialog`, `network`, `bug`, `story`, `kanji`)
không hiện ở đâu với người chơi, kể cả bản xem trước (B-4: không có màn nào nên `freePlayHasContent` trả `false`).

**Khung (§4.1, việc 11).**

- Bảng `need` thành `LEVEL_CONTENT` + `levelHasContent` (`packages/content/src/validate.ts:230-256`). Trò không có dòng thì cần
  `items`. Trò sinh nội dung trong luật (`binary`) hay lấy từ file riêng (`bakery`) có dòng `() => true`.
- B-4: `freePlayHasContent` (`packages/content/src/regions.ts:375`) cho `gamesFor` (`apps/game/src/games/registry.ts:230`).
  `GameKind` của mỗi trò thêm ở PR của trò đó, không khai báo trước.
- Bảng duyệt: loại nội dung mới thêm vào `REVIEW_KINDS` (`tools/content-sources/src/reviewSheet.ts:37`): `mạng`, `đoạn code`,
  `ghép kanji`, `hình máy`, `lời thoại`, `truyện`, `lựa chọn`, `tiệm bánh`. Mỗi loại nằm ở một bảng của `REVIEW_TABLES`.
- **Mọi file nội dung mới có `status`** (`draft` | `reviewed`, thiếu = `reviewed`), như vùng. File `draft` thì người chơi không
  thấy (trừ bản xem trước) và vùng đã duyệt không được dùng. Mọi file hiện có đều `draft`.

**Từng trò (§4.2).**

- **I2 `binary`:** chơi được ở Chơi tự do đảo IT dù không có màn nào, nhờ một nhánh riêng trong `freePlayLevel`
  (`regions.ts:365`). Vì có dòng trong `LEVEL_CONTENT`, `build-tiers` không xoay được trò này vào vùng (`newGamesFor`).
- **G7 `truefalse`:** trò từ vựng (`ITEM_GAMES`, `regions.ts:242`), Chơi tự do cả ba đảo; là trò duy nhất trong `NEW_GAMES`.
- **G8 `blank`:** chọn khối bằng chạm, không kéo (kịch bản G8 ghi "kéo"). Cần `sentences` nên không ở Chơi tự do và không vào
  `NEW_GAMES`.
- **E1 `library`, I5 `sort`:** trò từ vựng; chỉ chơi được khi từ đã mở thuộc ít nhất 2 nhóm (`LIBRARY_MIN_TOPICS`,
  `SORT_MIN_TOPICS`, `regions.ts:255`, `:263`). Thư Viện Bay bỏ nhóm `function` (`LIBRARY_SKIP`, `regions.ts:266`).
- **`topic` (§4.3, việc 13):** 23 mã `TOPICS` (`packages/content/src/types.ts:318`). Không có `body`, `clothes` như đề xuất (chưa
  có từ); thêm `nature`, `people`, `number`, `greeting`, `household`, `school`, `vehicle`, `play`, `time`, `action`, `describe`,
  `function` và IT `coding`, `safety`. 278 từ vùng 1–5 đã gắn (AI nháp).
- **J2 `bakery`:** `BakeryFile` thêm `status`. Thực đơn 6 món × 9 số đếm: bộ từ chưa có thẻ とお nên Cây tới 9, không tới 10.
  Màn Tiệm Bánh chỉ đặt ở vùng có số đếm (`validateBakeryLevels`).
- **I4 `assemble`:** `AssemblyBoard` thêm `titleVi`, `emoji` (`types.ts:388`); file là `{ status, boards }`. Ô có cỡ cố định
  (`ASSEMBLY_SLOT`), `validateAssembly` kiểm ô trong khung, không chồng nhau.
- **G6 `dialog`:** `Dialogue` thêm `reading` (tiếng Nhật có kanji), nhân vật trong `DIALOGUE_SPEAKERS`; file theo môn
  `{ status, subject, dialogues }`. Chưa có lời thoại IT. Lời nhân vật đọc bằng giọng chung của ngôn ngữ.
- **I6 `network`, I3 `bug`:** chỉ có file mẫu (`it-net-sample-*`, `it-bug-sample-*`), nội dung thật chờ tầng IT sau (P2-Q17).
  Săn Bọ giới hạn 10 dòng, 32 ký tự / dòng, giải thích 200 ký tự (`packages/content/src/bugs.ts:11-15`).
- **E3 `story`:** `Story` thêm `title`, `titleVi`; `StoryNode` thêm `askVi` (câu Tomo hỏi ở chỗ rẽ). Mỗi chỗ rẽ đúng 2 lựa
  chọn. Kiểm "chỉ dùng từ đã học" có danh sách từ tự do `STORY_FREE_WORDS` (`packages/content/src/stories.ts:27`, đề xuất).
- **J3 `kanji`:** file là `{ status, names, kanji }` (`KanjiPartsFile`, `types.ts:374`); mỗi chữ thêm `emoji`, `on`, `kun`,
  `explainVi`. 21 chữ, đều thuộc 79 kanji N5, nên hai ví dụ của P2-Q16 (林, 明) không có.

**Kiểm và phát hành.** Kiểm từng file chạy trong `pnpm --filter @study/content test` (git hook, CI), kể cả trên dữ liệu thật.
Lệnh `content-sources release` chặn lô dùng file `draft` của lời thoại, bảng ghép kanji, thực đơn, hình máy, đoạn code
(`tools/content-sources/src/release.ts:91-105`). Lệnh chưa kiểm bản đồ mạng và truyện; hai loại này chỉ bị test chặn.

**Trò mới vào vùng (§4.4, việc 14.8).** Làm đúng §4.4. `NEW_GAMES` chỉ có `truefalse` (`buildTiers.ts:45`). Trò cần nội dung
riêng chưa vào được. Chưa chạy lên dữ liệu thật: lô `r3…r5` đang duyệt. Nếu chạy thì 86 màn `draft` đổi sang `truefalse`
(`docs/dod/tiers-new-games_2026-12-13.md`).

**Màn trùm dùng trò mới.** Chỉ `truefalse` và `blank` làm được đợt (`WAVE_GAMES`, `apps/game/src/games/boss/BossGame.ts:20-29`).
Trò khác muốn làm đợt phải nhận prop `wave`.

**Giọng đọc.** Câu mới của mọi trò (`phrases.*`, tên trò, tên nhóm, câu khách, lời thoại, câu truyện, bảng ghép) đã nằm trong
`pnpm speech-list`. Chưa chạy `tools/tts`, nên các câu này dùng giọng của máy.

**Câu hỏi còn chờ chủ sản phẩm:** ghi ở báo cáo của từng trò, tóm tắt ở `docs/dod/phase-2-games_2026-12-15.md` mục "Còn lại".

## 5. Màn trùm (P2-Q18…P2-Q20)

### 5.1. Dữ liệu

- Màn thứ 7 `{ id: '<vùng>-l7', game: 'boss', kind: 'boss' }`, không có `items`: nội dung lấy từ 6 màn của vùng lúc chạy.
- `validateRegionShape` (`validate.ts:278`): vùng hợp lệ khi có 6 màn, hoặc 7 màn mà màn 7 là trùm. `game: 'boss'` bắt buộc đi
  với `kind: 'boss'` và ngược lại. `gameOrderErrors` (`validate.ts:312`): bỏ lỗi "đợt này không có màn trùm"
  (`validate.ts:328`), bỏ màn trùm khỏi luật lặp trò và "màn đầu khác màn cuối vùng trước" (CS-Q7).
- Mã màn trùm nối cuối `released-level-ids.json` khi vùng có trùm được phát hành.

### 5.2. Luật trận `BossGame.ts`

- `bossPlan(region, age, rng)`: Chồi / Cây 3 đợt (trò khác nhau lấy từ trò của vùng, bỏ `write`, `kana`, `maze`, trò chữ cái) + 1
  đợt Mưa Chữ với từ của vùng; Mầm 2 đợt + Mưa Chữ 1 hạt (P2-Q19). Hạt không có (không có bản đồ).
- Mỗi đợt là màn của trò đó với `Level` thu nhỏ (ít lượt hơn); `BossView.vue` gắn lần lượt các `view` của `registry`, nhận
  `finish` của từng đợt và cộng lỗi.
- Đèn Pin: tối đa 3 lần trong trận, trừ kho chung (ràng buộc 4); `BossGame.hintsLeft`. "Bóng Quên che bớt gợi ý": **đề xuất** ẩn
  emoji / hình ở các đợt có hình (Nghe Chọn chỉ chữ, Ghép Đôi chữ ↔ nghĩa) và Mưa Chữ chế độ "từ gốc".
- Thua (Mưa Chữ hết mạng): "Chơi lại" ngay, không mất gì, không ghi kết quả. Thắng: sao theo tổng lỗi, dùng Đèn Pin tối đa 2 sao.

### 5.3. Không đổi tiến độ đã có (Yêu cầu 6.2)

- `regionState` (`unlock.ts:45`): "vùng xong" chỉ tính màn không phải trùm (`unlock.ts:58`). Vùng đã xong vẫn `done` khi thêm l7.
- `gatePassed` (`unlock.ts:78`): bỏ màn trùm khỏi `before`, nên màn trùm không bao giờ là cổng (kể cả vùng mới phát hành cùng lô).
- `nextLevelId`: **đề xuất** bỏ qua màn trùm ("Chơi tiếp" đi vùng sau); màn trùm mời ở màn nhận đồ cuối vùng và có nút riêng
  trên bản đồ.
- Test: mọi test `unlock.test.ts` cũ chạy lại không đổi; gói mẫu có `en-r1` xong 6 màn vẫn `done`, `en-r2` vẫn mở.

### 5.4. Cảnh kết đảo (P2-Q20)

`views/IslandEndView.vue` (lớp phủ như `IntroView`, có nút Bỏ qua): phát sau lần đầu thắng màn trùm của vùng cuối trong phạm vi giai
đoạn 2 của đảo (vùng 5). Lưu "đã xem" bằng chính `levels[<vùng 5>-l7]` (không cần trường mới). Câu thoại vào `phrases.ts`.

Nơi phát (`App.vue`): `complete` tính `islandEndDue(levelId, gói trước khi ghi)` (trước khi chờ ghi, vì bảng kết quả màn trùm
hiện ngay). Cảnh phát khi rời màn trò, bằng mọi đường: "Về đảo" của bảng kết quả, nút Back, đóng màn Tài khoản / màn mua mở
từ màn trò, "Màn tiếp" (**đề xuất**: cảnh thay cho màn sau, không quảng cáo toàn màn hình trước cảnh, xong cảnh về đảo; chờ
chốt ở kịch bản 12.2 P2-E1 (f)). "Chơi lại" giữ cảnh chờ tới lúc rời trò (thắng lại thì không còn là lần đầu). Hộp nhắc
Safari đang chờ hiện sau cảnh. Lượt đó cũng cho đồ màn trùm (§7) thì cảnh trước, màn nhận đồ sau (**đề xuất**, P2-E1 (f)):
"Nhận đồ mới" và "Về đảo" đều mở cảnh (`openDecorReward` gọi `playPendingIslandEnd`), xong cảnh (`closeIslandEnd`) mới sang màn
nhận đồ. Thua không ghi gì nên lần thắng sau vẫn là lần đầu. Không mở được kho tiến độ (không có gói)
thì không phát.

### 5.5. Đã làm, lệch so với thiết kế (2026-12-16, `main` `ac03061`)

Việc 15.1, 15.2, 15.3 và 15.5 đã merge (PR #75, #81, #84, #82, #102). Báo cáo: `docs/dod/boss-validate_2026-12-13.md`,
`boss-unlock_2026-12-13.md`, `boss-game_2026-12-13.md`, `island-end_2026-12-13.md`.

- **Dữ liệu (§5.1, 15.1):** như §5.1. Màn trùm cũng không được có `letters` (`BOSS_FREE_FIELDS`, `validate.ts:264`); `kind` chỉ
  nhận `boss`. Màn trùm không bắt buộc: vùng 6 màn vẫn hợp lệ. **Chưa vùng nào có `-l7`** (15.4 chờ chủ sản phẩm chơi thử).
- **Mở khoá (§5.3, 15.2):** như §5.3, cộng thêm: `levelAfter` ("Màn tiếp" ở bảng kết quả) cũng bỏ qua trùm. `LevelStateInfo.boss`
  có sẵn cho nút trùm, nhưng bản đồ chưa dùng: chưa có nút trùm riêng (15.4).
- **Trận (§5.2, 15.3):**
  - Giới hạn Đèn Pin của trận là `hintLimit` (`apps/game/src/games/hints.ts:19`), không phải `BossGame.hintsLeft`.
  - Đợt lấy từ trò của vùng có trong `WAVE_GAMES` (`match`, `star`, `listen`, `memory`, `truefalse`, `sentence`, `blank`). Mỗi
    trò làm đợt nhận prop `wave` (`games/wave.ts`).
  - Bóng Quên che hình (B-2) ở mọi đợt có hình. Tắt tiếng Việt thì vẫn hiện hình. Mưa Chữ luôn chế độ từ gốc.
  - Thua: "Chơi lại" chỉ chơi lại đợt mưa, không về đợt 1. Đợt mưa không mời hồi chậu hoa bằng quảng cáo.
  - Số đợt / lượt / giây (`BOSS_CONFIG`, `ageConfig.ts:292`) là đề xuất.
- **Lời mời trùm (B-3):** màn nhận đồ cuối vùng mời trùm khi vùng có `-l7` chơi được mà chưa thắng (`decorBoss`,
  `apps/game/src/App.vue:751`, làm ở P2-D việc 19.2). Chưa có dữ liệu `-l7` nên lời mời chưa hiện.
- **Cảnh kết đảo (§5.4, 15.5):** luật `islandEndDue` (`packages/content/src/progress/islandEnd.ts:34`) và màn `IslandEndView.vue`
  đã có, đã nối vào lúc rời bảng kết quả màn trùm (PR #102, nơi phát ở §5.4).
- **Chưa làm:** 15.4 (dữ liệu `-l7`, nút trùm), 15.6 (E2E `boss.spec.ts`, ca mất mạng).

## 6. P2-C — Vùng mới (P2-Q21…P2-Q23)

- Vùng: `en-r3…r5`, `ja-r3…r5`, `it-r3…r5` (đã có trong `data/regions/<môn>/*.json`, `status: draft`; IT `kids` có 6 vùng thì
  duyệt được cả tầng, P2-Q22).
- Chỉ dữ liệu và công cụ, không đụng code game. Song song hoàn toàn với P2-A.
- `review-sheet` lọc theo vùng: `pnpm content-sources review-sheet en --regions 3-5` (**đề xuất** tên tham số). Sửa
  `buildReviewSheet` (`reviewSheet.ts:55`) nhận danh sách vùng.
- Phát hành lô: **đề xuất** lệnh `pnpm content-sources release <môn> <vùng…>`: đổi `status: 'reviewed'`, nối mã màn theo thứ tự
  vào cuối `released-level-ids.json`, chạy kiểm. Hiện việc này làm tay (`docs/content-authoring.md:316`).
- `docs/content-authoring.md:316` (D-3) sửa thành "duyệt theo lô" (P2-Q22).
- Âm thanh: `pnpm speech-list` → `tools/tts` cho vùng mới; chủ sản phẩm nghe duyệt; đo `app:size` (base ≤ 150 MB, pack) theo
  `play-asset-delivery`; iOS đo ở P2-F.
- Nên xong Q-31 trước khi duyệt lô.

## 7. P2-D — Nhà của Tomo (P2-Q24…P2-Q28)

### 7.1. Dữ liệu

```ts
// data/decor.json
interface DecorItem { id: string; regionId: string; source: 'region' | 'boss' | 'bonus'; emoji: string; nameVi: string; slot: SlotId; art?: string }
// gói 4
interface DecorState {
  /** Đồ thưởng nhân đôi đã nhận (P2-Q25): id đồ → lúc nhận. Gộp: hợp, giữ lúc sớm hơn. */
  bonus: Record<string, Iso>;
  /** Đồ đang bày ở mỗi ô. Gộp: "sửa sau cùng" cả khối như settings. */
  room: Record<SlotId, string> & EditStamp;
}
```

- Đồ **không lưu "đã có"** cho phần vùng / trùm: `ownedDecor(doc)` tính từ `levels` (vùng xong 6 màn → đồ `region`, có
  `levels[<vùng>-l7]` → đồ `boss`) cộng `decor.bonus`. Gộp gói không bao giờ mất đồ vì `levels` đã gộp theo max (Yêu cầu 8.3).
- Ô cố định 6–9 ô (`SLOTS`: tường trái, tường phải, sàn, bàn, cửa sổ, kệ, trần…) (P2-Q26).
- Hình: `emoji` (Twemoji đóng gói, UI-15) tới khi có `art` của hoạ sĩ (P2-Q27). Hình mới là SVG / PNG trong `public/`, đã nằm trong
  `globPatterns` (`vite.config.ts:113`) nên offline (Yêu cầu 8.4).
- Hạt không có Nhà (P2-Q24).

### 7.2. Màn

- `views/TomoHouseView.vue`, mở từ nút trên trang chủ (không phải Hạt). Phòng là một màn, chạm ô → dải đồ hợp ô → chạm đồ để bày.
  Vùng chạm theo UI-7 (Mầm 80 px). Đồ chưa có hiện bóng mờ và lời "Xong vùng … để nhận".
- Màn nhận đồ cuối vùng: sau `ResultPanel` của màn 6 khi vùng vừa xong lần đầu: hiện đồ mới, nút "Bày ngay", lời mời màn trùm
  (§5.3).

### 7.3. Quảng cáo nhân đôi

- Chỗ `doubleDecor` / `region-reward` đã có (`ads/rules.ts:28`). `createRewards` (`ads/rewards.ts:19`) thêm nhánh cộng
  `decor.bonus[<đồ bonus của vùng>]`. Người đã mua nhận ngay (CC-15). Luật tuổi theo `decide()`: Hạt / Mầm không quảng cáo.
- Đồ `bonus` của trẻ không có quảng cáo (Mầm): xem mục 12, điểm D-1.
- Đã làm (việc 19.3, 2026-12-15): `createRewards` nhận mã vùng qua `matchId` của lời mời (`target` của `grant`), lời mời ở
  `DecorRewardView` chỉ khi vùng vừa xong còn thiếu đồ thưởng. Điểm thiết kế chưa nói (lời, mời lại, trần riêng, bản không có
  quảng cáo có thưởng) làm theo đề xuất, chờ chốt ở `docs/game-design.md` 12.2, mục P2-D2.

## 8. P2-E — Góc phụ huynh (P2-Q29…P2-Q33)

### 8.1. Lối vào và màn

- Màn mới `'parent'` trong `AppScreen`, `AD_SCREEN.parent = 'parent'` (không quảng cáo, như `account`, `App.vue:464`).
- Nút "Góc phụ huynh" trong lớp sau cổng của Cài đặt hai lớp (UI-8, ui-redesign việc 6). Bốn thẻ: Báo cáo, Thời gian chơi, Hồ sơ,
  Bỏ quảng cáo (dùng lại `BuyAdFree.vue`).

### 8.2. Báo cáo (P2-Q30)

`packages/content/src/progress/report.ts`, hàm thuần, không gửi đi đâu:

```ts
export function parentReport(doc: ProgressDoc, today: DayKey, file = alphabet): ParentReport; // {
  minutes7: number[]; minutes30: number;            // từ byDevice.minutes (giữ 30 ngày, record.ts:22), cũ tới mới
  activeDays: number; streak: StreakState;          // ngày học trong 30 ngày; computeStreak (streak.ts)
  srs: SrsSummary;                                  // srsSummary, summary.ts:25
  starsBySubject: Record<Subject, number>;          // theo tiền tố mã màn "<môn>-"
  typingDone: number;                               // số bài typing-l* có sao
  typingBest?: TypingBest;                          // kỷ lục Thử thách tốc độ (Cây), nếu có
  letters?: { learned: number; suggestMam: boolean } // Hạt (AB-Q6), cùng điều kiện gợi ý ở Cài đặt
// }
```

Chuỗi ngày của Mầm hiện ở đây (UI-9). 10 từ hay sai hiện kèm emoji, nghĩa và nút nghe.

### 8.3. Giới hạn giờ (P2-Q31, P2-Q32)

- `Settings` (`settings.ts:5`) thêm `playLimit?: number | null` (thiếu = mặc định theo nhóm, `PLAY_LIMIT_MINUTES`,
  `playTime.ts:11`) và `playExtra?: 10 | 15 | 20` (thiếu = `EXTRA_MINUTES`, `playTime.ts:14`). `parseSettings` kiểm giá trị trong
  danh sách cho phép theo nhóm.
- `playLimit()` (`playTime.ts:20`) nhận giới hạn của hồ sơ. Hạt / Mầm: `gate`; Chồi: `remind`; Cây bật thì `remind`.
- Đổi nhóm tuổi thì giá trị không còn hợp nhóm mới bị bỏ (về mặc định).
- Không có khung giờ (P2-Q32).

### 8.4. Đổi hồ sơ (P2-Q33)

- Hàm thuần `switchNeedsGate(from, to)` = `isLittle(from) && !isLittle(to)` (`packages/content/src/ages.ts`; `from` là nhóm của hồ sơ đang chơi, chưa có thì không cổng).
- `ProfilePickerView.vue:39, 44`: trước `selectProfile` hỏi `ParentGate` khi hàm trả `true`.
- Tạo / xoá / đổi nhóm tuổi qua cổng như nay.

### 8.5. Phần chờ Q-5

Mọi thứ trên chỉ trên máy. Phần tài khoản trong Góc phụ huynh (đồng ý của phụ huynh khi tạo tài khoản) chờ Q-5; thẻ "Hồ sơ" chỉ
dẫn sang `AccountView` có sẵn.

## 9. P2-F — Bản iOS (P2-Q34…P2-Q39)

### 9.1. Dự án và build

- `@capacitor/ios` (P2-Q37), thư mục `apps/game/ios/` commit như `android/`. Lệnh mới `build:ios` = `vue-tsc` → `vite build --mode
  capacitor` → `cap sync ios` (không `split-audio-pack`: âm thanh giọng mặc định nằm trong app, P2-Q38). `build:app`
  (`package.json:9`) giữ cho Android.
- Mã app `com.trungthong.tomo` (`capacitor.config.ts:6`, P2-Q39). Khoá dọc trên iPhone, vùng an toàn, bàn phím, nút quay lại (cử
  chỉ vuốt) như Android (Yêu cầu 10.4).
- CI: workflow `ios.yml` trên máy macOS, ký bằng chứng chỉ trong GitHub Secrets, xuất `.ipa` làm artifact; tải lên TestFlight
  bằng tay (P2-Q37). Ghim action theo SHA (`docs/ai/40-conventions.md` mục 7).

### 9.2. Quảng cáo, danh mục (P2-Q34)

Không vào Kids Category; luật quảng cáo như Android; không ATT. Ứng dụng chưa có AdMob (`ads/providers/index.ts:5-7`), nên iOS
dùng `noop` như Android tới khi có provider. Đường lùi: build `ADS_ENABLED=false`.

### 9.3. Đăng nhập với Apple (P2-Q35)

- App: `account/appleNative.ts` dùng `@capgo/capacitor-social-login` (đã có, `account/googleNative.ts:1`) với `provider: 'apple'`
  (kiểm README lúc làm). Nút chỉ hiện trên iOS.
- Máy chủ: `POST /auth/apple` (theo `auth.controller.ts:58` `google`): kiểm `identityToken` bằng khoá công khai JWKS của Apple qua
  `node:crypto` (`createPublicKey({ format: 'jwk' })`, kiểm `iss`, `aud`, `exp`), không thêm thư viện. `auth_identities.provider`
  thêm `'apple'` (migration, `schema.ts:57`).
- **Đã làm phần máy chủ (2026-12-15):** `auth/apple.verifier.ts` (`AppleKeyStore` giữ JWKS 24 giờ, `kid` lạ tải lại tối đa
  mỗi phút, tải lỗi mà chưa có khoá → 503 `apple_login_unavailable`; `AppleIdTokenVerifier` kiểm RS256, `iss`, `aud` thuộc
  `APPLE_CLIENT_IDS`, `exp` / `iat` lệch ±60 giây, `email` + `email_verified`), `POST /auth/apple`
  `{ identityToken, client: 'web' | 'android', consent? }` trả như `/auth/google`; migration `0002_apple_sign_in`. Các điểm
  **đề xuất** chờ chốt: F-2…F-5 ở §12. Phần app (`account/appleNative.ts`) chờ máy Mac.

### 9.4. Mua bỏ quảng cáo qua App Store (P2-Q36)

- App: `billing/appStore.ts` theo `playStore.ts`: `register` với `Platform.APPLE_APPSTORE` (cạnh `playStore.ts:104`), `approved` →
  `POST /billing/apple/verify` → `finish()` khi máy chủ trả thành công; nút "Khôi phục giao dịch". Gắn tài khoản: `appAccountToken`
  (UUID) suy từ `purchaseAccountId` (**đề xuất**; kiểm cách `capacitor-plugin-cdv-purchase` truyền `applicationUsername` sang
  StoreKit 2 lúc làm).
- Máy chủ: `@apple/app-store-server-library` kiểm giao dịch ký; ghi `store_purchases` với `store = 'app_store'`, khoá chống trùng
  `originalTransactionId`; quyền nguồn `'app_store'`. Migration sửa check `entitlement_grants_source_check` (`schema.ts:266`).
  `POST /billing/apple/notifications` nhận App Store Server Notifications V2 (`REFUND`, `REVOKE`) → thu hồi như Voided Purchases.
  Test bằng `FakeAppStore` truyền qua `startApp(env, { appStore })` như `FakeGooglePlay`.
- `pnpm store:check` chạy cả bản iOS (không có chữ chuyển khoản, CC-17).

**Đã làm phần máy chủ (2026-12-15, việc 20.5).** Phần app (`apps/game/src/billing/appStore.ts`, thử plugin trên máy Mac) còn chờ.

- Thư viện `@apple/app-store-server-library` 3.1.0 (chủ sản phẩm đồng ý 2026-12-15, X-1). Lớp mỏng
  `billing/app-store.client.ts` quanh `SignedDataVerifier` (bật OCSP); chứng chỉ gốc Apple Root CA - G3 đóng trong repo
  (`apps/server/certs/apple/`, README ghi nguồn và dấu vân tay). Luồng ở `billing/app-store.service.ts`, theo Google Play.
- `POST /billing/apple/verify` `{ signedTransaction }` (= `jwsRepresentation` của StoreKit 2; plugin
  `capacitor-plugin-cdv-purchase` 13.20 dùng StoreKit 2 và chuyển `applicationUsername` dạng UUID thành `appAccountToken`, đã
  đọc mã nguồn plugin) → `{ status: 'granted' | 'owned_by_other', noAds, maskedEmail? }` như Google. Lỗi: 400
  `invalid_transaction` / `wrong_product` / `not_purchased` (lý do kiểm chữ ký chỉ ghi log), 429, 503 `app_store_unavailable`
  (OCSP lỗi mạng, lỗi lạ của thư viện).
- `POST /billing/apple/notifications` `{ signedPayload }` (thân tới 64 KB): `REFUND`, `REVOKE` → giao dịch `voided`, thu hồi
  nguồn `app_store` (lý do `apple_refund:<revocationReason>`); loại khác chỉ ghi `webhook_events`. Chữ ký sai 400, OCSP lỗi
  mạng 503 (Apple gửi lại), App Store tắt 404; 60 lần / phút / IP. Thông báo hoàn tiền chạy song song với lần xác minh đầu vẫn
  thu hồi (đọc lại dòng vừa tạo).
- F-1: `appAccountToken` = UUID phiên bản 8 từ 32 ký tự hex đầu của `purchaseAccountId` (HMAC cùng khoá
  `PURCHASE_ACCOUNT_HMAC_KEY`), máy chủ trả sẵn ở `GET /me/entitlements` (`appAccountToken`, `null` khi App Store tắt).
- Migration `0003_app_store`: check `store_purchases.store in ('google_play', 'app_store')`, khoá chống trùng đổi thành
  `(store, purchase_token)` (`purchase_token` = `originalTransactionId`), cột `environment`, check nguồn quyền thêm `'app_store'`.
  Truy vấn Google Play và báo cáo doanh thu Google lọc `store = 'google_play'`.
- Điểm làm theo đề xuất, chờ chủ sản phẩm: `game-design.md` mục 12.2 số 12 (P2-F1: sandbox trên máy chủ thật, loại thông báo,
  chia sẻ gia đình, doanh thu App Store, chữ "Google Play" trên iOS).

## 10. Không cần mạng

- Bài Luyện gõ, trò mới, màn trùm, Nhà của Tomo, Góc phụ huynh: code + JSON trong `dist`, đã precache (`vite.config.ts:113`).
- Âm thanh mới (câu Tomo, truyện, lời thoại, đơn bánh) theo đường hiện có (web `runtimeCaching`, Android pack `audio_bundled`, iOS
  đóng gói).
- E2E `offline.spec.ts` thêm: Luyện gõ một bài, màn trùm, Nhà của Tomo khi tắt mạng.

## 11. Test

| Lớp | File | Kiểm |
|---|---|---|
| Bài gõ | `typing.test.ts`, `TypingGame.test.ts` | Thứ tự bài, phím tích luỹ, `typingWords` chỉ phím đã học và từ vùng đã duyệt, `qwertyDone`, sai không trừ, sao, Đèn Pin ≤ 2 sao |
| Bàn phím | `QwertyKeyboard.test.ts`, `keyboardMode.test.ts` | `keyFromCode`, bỏ phím có Ctrl / lặp, `press` / `backspace`; `littleKeyboard` theo bảng nhóm × xong chặng × công tắc |
| Mưa Chữ / Viết Lại Từ | `RainView.test.ts`, `WriteView.test.ts` (thêm ca) | Mầm xong chặng thấy QWERTY, chưa xong thấy bàn phím chữ; tiếng Nhật gõ romaji trúng hạt |
| Gói 4 | `migrate.test.ts`, `merge.test.ts` | Đọc 1…4; gói 5 `'newer'`; gộp `typingBest`, `decor` giao hoán / kết hợp / chạy lại |
| Máy chủ | `sync.e2e.test.ts`, `billing-apple.e2e.test.ts`, `auth-apple.e2e.test.ts` | Gói 4; xác minh App Store, chống trùng, hoàn tiền thu hồi; token Apple sai / hết hạn bị từ chối; log không lộ token |
| Trò P2-B | `<Trò>Game.test.ts`, `<Trò>View.test.ts` | Luật với `seededRng`, lời đọc theo thứ tự (`invocationCallOrder`), `finish`, Đèn Pin |
| Nội dung | `validate-*.test.ts`, `content-check` | Lỗi từng loại nội dung mới bằng file mẫu nhỏ |
| Màn trùm | `BossGame.test.ts`, `unlock.test.ts`, `validate.test.ts` | Kế hoạch đợt theo tuổi, 3 Đèn Pin, thua chơi lại; vùng cũ không đổi trạng thái; trùm không là cổng |
| Nhà | `decor.test.ts`, `TomoHouseView.test.ts`, `rewards.test.ts` | Đồ suy từ `levels`; gộp không mất đồ; nhân đôi cộng `bonus` |
| Phụ huynh | `report.test.ts`, `playTime.test.ts`, `ProfilePickerView.test.ts` | Số liệu báo cáo; giới hạn theo hồ sơ; cổng khi đổi từ trẻ nhỏ sang nhóm lớn |
| E2E | `typing.spec.ts`, `boss.spec.ts`, `house.spec.ts`, `parent.spec.ts` (+ `offline`, `ads-off`, `progress`) | Khổ máy tính + điện thoại; gõ bằng `page.keyboard` và chạm phím trên màn; hồ sơ có tiến độ cũ không mất sao |

Mọi file code bị đổi đạt 100% dòng (`pnpm coverage:changed`). iOS trên máy thật: kiểm tay, ghi vào DoD.

## 12. Cần chủ sản phẩm xác nhận

Các điểm dưới là đề xuất kỹ thuật cho chỗ requirements để ngỏ. **Chủ sản phẩm chốt cả 15 điểm theo đề xuất (2026-12-11, requirements P2-3).** Cột "Chặn" là số việc trong `tasks.md`.

| Mã | Điểm | Đề xuất | Chặn |
|---|---|---|---|
| X-1 | Chốt P2-Q36 (a), P2-Q37 (a) có nghĩa là đồng ý thêm `@apple/app-store-server-library` và `@capacitor/ios` | Coi là đã đồng ý; vẫn hỏi lại trước khi `pnpm add` | việc 20.2, 20.5 |
| X-2 | Nâng gói `schema: 4` một lần ở đầu P2-A, khai báo luôn trường của P2-E, P2-D (§3.2) | Một lần | việc 1 |
| A-1 | Danh sách 18 bài và cặp phím (§2.2); "xong chặng QWERTY" = bài 17 có sao | Như bảng §2.2 | việc 2.1 |
| A-2 | Số lượt mỗi bài (20 phím / 6 từ; Mầm 12 / 4) | Như §2.2, chỉnh sau khi thử | — |
| A-3 | Chồi "đếm giờ tuỳ chọn (lấy thêm sao)": cách tính | Đồng hồ chỉ hiện giờ và kỷ lục giờ của bài, sao vẫn theo lỗi (không bớt sao khi tắt đồng hồ) | việc 4 |
| A-4 | Công tắc "QWERTY cho Mầm" của phụ huynh nằm sau cổng trong Cài đặt trước khi có Góc phụ huynh | Như §2.6 | — |
| A-5 | Quảng cáo ở màn góc Luyện Gõ theo luật bản đồ | `AD_SCREEN.typing = 'island-map'` | — |
| B-1 | Mã `GameKind` tiếng Anh của 12 trò (§4.2) và mã nhóm `topic` | Như §4.2, §4.3 | việc 11 |
| B-2 | "Bóng Quên che bớt gợi ý" ở màn trùm | Ẩn hình ở đợt có hình; Mưa Chữ chế độ từ gốc | việc 15 |
| B-3 | "Chơi tiếp" bỏ qua màn trùm; mời trùm ở màn nhận đồ và nút riêng trên bản đồ | Như §5.3 | việc 15 |
| B-4 | Trò chưa có nội dung (I3, I6) ẩn ở Chơi tự do | Ẩn | — |
| C-1 | Tham số `review-sheet --regions` và lệnh mới `content-sources release` | Như §6 | việc 10.2 (không đồng ý thì làm tay) |
| D-1 | Mỗi vùng 3 đồ (vùng, trùm, thưởng nhân đôi) → 45 đồ cho 15 vùng, nhiều hơn "khoảng 15 đồ" ở P2-Q27; Mầm không có quảng cáo thì nhận đồ thưởng thế nào | Mầm nhận đồ thưởng luôn khi xong vùng; hoạ sĩ vẽ 45 đồ (tạm Twemoji) | việc 19.1 |
| E-1 | Giới hạn giờ đặt trong `settings` của gói (đồng bộ mọi máy) | Như §8.3 | — |
| F-1 | `appAccountToken` suy từ `purchaseAccountId` | Như §9.4, kiểm plugin lúc làm | việc 20.5 |

**Chờ chốt** (thêm 2026-12-15 khi làm phần máy chủ việc 20.4; code đang theo **đề xuất**, `docs/game-design.md` 12.2 mục P2-F1):

| Mã | Điểm | Đề xuất | Chặn |
|---|---|---|---|
| F-2 | `aud` nhận những ID nào | Chỉ bundle ID app iOS (`APPLE_CLIENT_IDS`); web chưa có đăng nhập Apple | — |
| F-3 | Có kiểm `nonce` không | Chưa (như Google); nếu cần chống dùng lại token thì máy chủ cấp `nonce`, làm cùng phần app | phần app 20.4 |
| F-4 | Email ẩn của Apple (`privaterelay`) | Dùng như email thường (tài khoản riêng); khai tên miền gửi với Apple nếu muốn gửi OTP tới đó | — |
| F-5 | Token không có email | Từ chối 401, kể cả `sub` đã gắn; cùng email thật thì gắn tài khoản (CC-10); quản trị không dùng Apple | — |

## 13. Tài liệu cần sửa (cùng commit với code)

- `docs/game-design.md`: mục 4 (ngoại lệ UI-7 của QWERTY, bàn phím Mầm theo P2-Q9), mục 5 (trò mới, Luyện gõ, màn trùm), mục 9
  (Nhà của Tomo, Góc phụ huynh), mục 12.1 (dòng spec `phase-2`).
- `docs/content-authoring.md`: D-3 thành duyệt theo lô (`:316`), mục `topic`, truyện, đơn bánh, bảng ghép kanji, lời thoại.
- `docs/feature-checklist.md`, `docs/ai/00-overview.md`, `docs/ai/40-conventions.md` (file mẫu cho trò nhiều đợt, bàn phím QWERTY).
- `docs/mobile-app.md` (iOS), `docs/deploy.md` (máy chủ trước app cho gói 4; biến môi trường Apple), `docs/ads.md` (nhân đôi đồ).
- `AGENTS.md` mục 4 nếu thêm lệnh (`build:ios`, `content-sources release`).

Phần Luyện gõ (P2-A), xong 2026-12-13 (việc 8):

- `docs/game-design.md`: mục 4 (ngoại lệ UI-7, bàn phím Mầm, đồng hồ Chồi, thử thách Cây), mục 5.7 (Luyện gõ), mục 12.1
  (dòng P2-Q1…P2-Q10), mục 12.2 (số 8, 9).
- `docs/feature-checklist.md` (dòng P2-A, W1, W2), `docs/ai/00-overview.md`, `docs/ai/40-conventions.md` (bàn phím QWERTY).
- `docs/deploy.md` (máy chủ trước app cho gói 4).
- Đã làm khác thiết kế: §2.7.
- Khi xong việc 6 (giọng) và 7 (E2E) thì sửa lại dòng P2-A của `feature-checklist.md` và báo cáo nhóm.

Phần khuôn trò mới và màn trùm (P2-B), tài liệu làm 2026-12-15 (việc 17):

- Đã làm khác thiết kế: §4.5 (trò mới), §5.5 (màn trùm).
- `docs/feature-checklist.md`: dòng G6–G8, E1, E3, J2, J3, I2–I6, màn trùm, cảnh kết đảo, nhóm chủ đề; mỗi dòng trỏ tới báo cáo DoD.
- `docs/content-authoring.md`: mục 6 (trò, trường `kind` / `kanjiSet`, `LEVEL_CONTENT`), mục 10 (`release` chưa kiểm mạng và
  truyện, `NEW_GAMES`). Các mục 7a, 8a, 8b, 9b–9e, `topic`, màn trùm đã có từ PR của từng trò; đã so lại với code.
- `docs/ai/00-overview.md`, `docs/ai/40-conventions.md`: đã sửa ở PR của từng trò, đã so với code (`registry.ts`), không sửa.
- `docs/game-design.md` mục 5: chưa sửa. Mục 12.2 chưa có câu hỏi của P2-B: các câu đang nằm ở báo cáo từng trò.
- Báo cáo nhóm: `docs/dod/phase-2-games_2026-12-15.md`.
- Khi xong 15.4, 15.6, các trò có màn vùng và chủ sản phẩm duyệt nội dung: sửa lại các dòng trên của `feature-checklist.md`
  và báo cáo nhóm.

## 14. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Phím 36 px khó bấm với Mầm trên điện thoại | Ngoại lệ đã chốt (P2-Q3); không phạt khi sai; E2E và thử máy thật |
| Gói 4 làm máy cũ chỉ đọc | Nâng một lần (X-2); máy chủ lên trước |
| Màn trùm vô tình thành cổng / làm vùng xong thành mở | Luật ở `unlock.ts` + test với gói mẫu có tiến độ cũ |
| Nhiều nhánh cùng sửa `GameKind`, `registry.ts`, `ageConfig.ts`, `App.vue` | Mỗi trò một PR nhỏ, rebase theo thứ tự P2-Q12 |
| Apple từ chối vì quảng cáo hoặc đăng nhập | Đường lùi `ADS_ENABLED=false`; có "Đăng nhập với Apple" |
| Phút chạy macOS trên CI đắt | Chỉ chạy `ios.yml` bằng tay / theo tag |
