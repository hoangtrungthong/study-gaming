# Tài liệu thiết kế — Đảo Cờ Vua và Đảo Cờ Tướng (chess)

> Viết ngày 2026-12-18 theo CH-1…CH-4 và CH-Q5…CH-Q30, chủ sản phẩm chốt hết ngày 2026-12-18 (`requirements.md`, mục
> "Quyết định đã thống nhất"). Các điểm phát sinh khi thiết kế (**CH-Q31…CH-Q42**) chủ sản phẩm chốt cùng ngày; thiết kế đã
> sửa theo. CH-Q43, CH-Q44 (phát sinh khi cập nhật design) cũng chốt cùng ngày. Không còn câu chờ chốt. Mục 17 ghi câu nào
> quyết định phần nào. Mọi `file:dòng` theo main `c24924d`.

## 1. Tổng quan các lớp

| Lớp | File | Đổi gì |
|---|---|---|
| Kiểu đảo | `packages/content/src/types.ts`, `packages/content/src/islands.ts` (mới) | `BoardIsland`, `IslandId`, `BoardGame`, trường cờ của `Level`, `BoardRegion` (§2) |
| Dữ liệu cờ | `packages/content/data/board/{chess,xiangqi}/*.json`, `packages/content/data/board/hat.json` (mới) | vùng, bài, tập đi, câu đố, ván (§3) |
| Đọc + kiểm dữ liệu | `packages/content/src/board/data.ts`, `packages/content/src/board/validate.ts` (mới) | nạp, tra cứu, `validateBoardIsland` (§3.6) |
| Luật | `packages/content/src/board/rules/*.ts` (mới) | giao diện `BoardRules`, lớp bọc chess.js / thư viện cờ tướng, bàn nhỏ, luật AXF (§4) |
| AI | `packages/content/src/board/ai/*.ts` (mới), `apps/game/src/board/ai.worker.ts`, `aiClient.ts` (mới) | alpha-beta, bảng điểm, mức 1–6, Worker (§5) |
| Bàn cờ | `apps/game/src/board/BoardView.vue` + `geometry.ts`, `boardA11y.ts`, `boardKeys.ts`, `glyphs.ts` (mới) | một thành phần cho cả hai loại cờ (§6) |
| Trò | `apps/game/src/games/{pieces,moves,puzzle,duel,boardboss}/` (mới), `registry.ts`, `ageConfig.ts`, `result.ts` | 4 trò + màn trùm (§7) |
| Hạt | `apps/game/src/views/LittleHomeView.vue` (mới, thay vai trò trang của `AlphabetHomeView`), `BoardCornerView.vue` (mới), `App.vue` | góc cờ (§8) |
| Đảo chung | `HomeView.vue`, `IslandView.vue`, `IslandEndView.vue`, `ParentCornerView.vue`, `SettingsView.vue`, `views/FreeGameView.vue` (mới), `progress/repo.ts`, `progress/store.ts` | lưới 5 đảo, bản đồ đảo cờ, Ván tự do, cài đặt "Tên quân", đảo gần nhất (§9) |
| Tiến độ | `progress/unlock.ts`, `progress/report.ts`, `progress/mission.ts`, `progress/islandEnd.ts`, `progress/energy.ts`, `progress/decor.ts` | nhận `IslandId` / vùng cờ (§9.6) |
| Công cụ nội dung | `tools/content-sources/src/board/*.ts` (mới), `cli.ts`, `release.ts`, `reviewSheet.ts` | lọc Lichess, kiểm câu đố cờ tướng, sơ đồ bàn cờ, phát hành (§10) |
| Câu đọc | `packages/content/src/phrases.ts`, `packages/content/src/board/speech.ts` (mới), `scripts/export-speech-list.ts` | lời dạy, tên quân, kết quả (§11) |
| Phông, offline | `apps/game/src/theme/fonts.ts`, `@fontsource/noto-sans-symbols-2` (mới, CH-Q34), `apps/game/public/fonts/tomo-xiangqi.woff2` + `OFL.txt` (mới, CH-Q32), `vite.config.ts` | phông ký hiệu, chữ Hán, Worker (§12) |
| Quảng cáo | `apps/game/src/ads/rules.ts` (không đổi bảng), các màn cờ | không gọi quảng cáo khi đang chơi (§13) |
| Máy chủ | `apps/server` | không đổi code (§9.7) |

Luật cờ và AI là hàm thuần ở `packages/content/src/board/` (không đụng DOM), test bằng Vitest như phần còn lại của gói. Máy
chủ không nhập `board/`, nên `chess.js` không vào bản máy chủ (gói chỉ được nhập theo đường).

## 2. Kiểu đảo — theo CH-Q7 (b)

### 2.1. Kiểu

```ts
// packages/content/src/types.ts
export type Subject = 'en' | 'ja' | 'it'; // giữ nguyên: môn có bộ từ
export type BoardIsland = 'chess' | 'xiangqi';
export type IslandId = Subject | BoardIsland;

/** 4 trò cờ + màn trùm cờ (CH-Q11 (a)). Thêm vào `GameKind` như `AlphabetGame`. */
export type BoardGame = 'pieces' | 'moves' | 'puzzle' | 'duel' | 'boardboss';

export interface Level {
  // … trường hiện có (không dùng `board`: đã là id `AssemblyBoard`, types.ts:209)
  /** Id bài học (`lessons.json`) của màn 1. */
  lesson?: string;
  /** Id các bài tập đi (`drills.json`): Tập đi quân, Nhận mặt quân. */
  drills?: string[];
  /** Id câu đố (`puzzles.json`): Câu đố, màn trùm. */
  puzzles?: string[];
  /** Id thế cờ đánh với máy (`duels.json`): Ván nhỏ, thế cuối của màn trùm. */
  duel?: string;
}

/** Vùng của đảo cờ: không có `subject`, `titleTarget` (tên ngoại ngữ suy từ cài đặt "Tên quân", §9.4). */
export interface BoardRegion extends Omit<Region, 'subject' | 'titleTarget' | 'tier'> {
  island: BoardIsland;
}
export type AnyRegion = Region | BoardRegion;
```

`packages/content/src/islands.ts` (mới):

- `SUBJECTS` / `BOARD_ISLANDS` / `ISLANDS: readonly IslandId[] = ['en', 'ja', 'it', 'chess', 'xiangqi']` (thứ tự lưới trang
  chủ, CH-Q30).
- `isBoardIsland(id)`, `islandOfLevel(levelId): IslandId | null` (tiền tố trước `-r`, thay các chỗ tách tiền tố viết tay
  `report.ts:55`, `ParentCornerView.vue:56`, `review.ts:59`, `install.ts:115` — chỗ chỉ dành cho bộ từ thì lọc `isSubject`).
- `regionsOfIsland(id): AnyRegion[]`, `islandOf(region)`.

### 2.2. Chỗ đổi `Subject` → `IslandId`

| Chỗ | Đổi |
|---|---|
| `progress/unlock.ts` (`levelStates`, `tierStates`, `nextLevelId`, `openLevelIds`, `levelAfter`) | nhận `AnyRegion[]`; chỉ đọc `id`, `order`, `status`, `levels[].id`, `levels[].kind`; đảo cờ một tầng (`'base'`) |
| `regions.ts` `findLevel`, `findPlayableLevel` | tìm cả vùng cờ; `energyLevel` (`energy.ts:22`) tự tính màn cờ (CH-Q18) |
| `report.ts` `starsBySubject` → `starsByIsland: Record<IslandId, …>` | báo cáo phụ huynh có 5 đảo (CH-Q26) |
| `islandEnd.ts` `ISLAND_END_REGION: Record<IslandId, string>` | `chess-r10`, `xiangqi-r10` |
| `HomeView.vue` `islandIcon: Record<IslandId, string>`, tên đảo | tên đảo cờ từ `BOARD_ISLAND_META` (§9.4) thay `decks[s]` |
| `IslandView.vue`, `IslandEndView.vue` (`props.subject` → `island: IslandId`) | đảo cờ: không nút Ôn, không Thử vượt, không Chơi tự do bộ từ; có nút "Ván tự do" (§9.3) |
| `apps/game/src/progress/repo.ts` | thêm `lastIsland: Record<string, IslandId>` (trên máy, cạnh `lastSubject`); `lastSubject` giữ nghĩa "đảo ngôn ngữ gần nhất" cho Từ của ngày, Thử thách tuần, mặc định "Tên quân" |
| `decks.ts`, `srs.ts`, `wordOfDay.ts`, `themeWeek.ts`, `skipTest.ts`, `packs/*`, `examples*.ts`, `buildTiers.ts` | **không đổi** (vẫn `Subject`): trình biên dịch giữ đảo cờ ra ngoài (CH-Q8) |

`Record<Subject, …>` hiện có không đổi kiểu, nên các tính năng bộ từ không phải thêm giá trị rỗng cho đảo cờ.

## 3. Dữ liệu nội dung

### 3.1. Thư mục

```
packages/content/data/board/
  chess/regions.json    # BoardIslandFile: status, 10 vùng, mỗi vùng 7 màn
  chess/lessons.json    # bài học màn 1
  chess/drills.json     # Tập đi quân, Nhận mặt quân
  chess/puzzles.json    # câu đố (Lichess + lời giải thích Việt)
  chess/duels.json      # thế cờ đánh với máy
  xiangqi/…             # cùng 5 file
  hat.json              # góc cờ của Hạt: màn cờ vua + cờ tướng (§8)
```

Mọi file có `status: 'draft' | 'reviewed'` ở gốc và ở từng vùng / màn Hạt; phần tử (câu đố, bài) không có trạng thái riêng
(trạng thái theo vùng dùng nó, như từ trong bộ từ).

### 3.2. Ký hiệu thế cờ và nước đi

- Thế cờ: FEN đầy đủ. Cờ vua theo FEN chuẩn (chess.js). Cờ tướng theo FEN của thư viện cờ tướng (9 cột a–i, 10 hàng 0–9,
  chữ `r n b a k c p` / `R N B A K C P`, Đỏ hoa ở dưới), mã quân `k a b r n c p` khớp thư viện.
- Bàn nhỏ (`size: 4 | 5 | 6`): FEN rút gọn của riêng ta, chỉ dùng cho Tập đi quân / Nhận mặt quân (§4.3), ô `a1`… theo kích
  thước.
- Nước đi: UCI (`e2e4`, `e7e8q`; cờ tướng `h2e2`), một dạng cho cả hai, đổi sang đối tượng của thư viện ở lớp bọc.

### 3.3. Kiểu dữ liệu

```ts
export interface BoardLesson {
  id: string;
  /** Các bước: nhân vật nói (tiếng Việt), bàn hiện thế `fen`, có thể yêu cầu bé đi `expect` trước khi sang bước sau. */
  steps: { sayVi: string; fen: string; size?: BoardSize; highlight?: string[]; expect?: string[]; piece?: PieceCode }[];
}

export interface BoardDrill {
  id: string;
  mode: 'find' | 'collect'; // Nhận mặt quân | Tập đi quân
  size?: BoardSize; // thiếu = bàn đầy đủ
  fen: string;
  /** find: quân cần chạm (mã quân); collect: ô đặt sao, đi hết sao là xong. */
  target: PieceCode | string[];
  /** Số nước tối đa để chấm sao (collect); thiếu = không chấm theo số nước, chỉ theo nước sai. */
  par?: number;
}

export interface BoardPuzzle {
  id: string;
  fen: string; // thế TRƯỚC nước đầu của đối phương nếu `opponentFirst`
  /** UCI; nếu `opponentFirst` thì nước 0 là của đối phương (dạng Lichess), sau đó xen kẽ người chơi / đối phương. */
  moves: string[];
  opponentFirst: boolean;
  goal: 'mate' | 'win-material' | 'escape' | 'promote' | 'draw';
  explainVi: string; // lời giải thích (AI viết, chủ sản phẩm duyệt)
  source: { kind: 'lichess'; id: string; rating: number; themes: string[] } | { kind: 'self'; author: string };
}

export interface BoardDuel {
  id: string;
  fen: string;
  /** Mức máy theo nhóm tuổi (trong khoảng CH-Q12: Mầm 1–2, Chồi 1–4, Cây 1–6). */
  ai: { mam: AiLevel; choi: AiLevel; cay: AiLevel };
  /** Mục tiêu của thế rút gọn; thiếu = thắng ván. */
  goal?: 'win' | 'promote' | 'survive';
  introVi: string;
}

export interface BoardIslandFile {
  island: BoardIsland;
  status: RegionStatus;
  regions: BoardRegion[];
}
```

### 3.4. Khuôn vùng — theo CH-Q9 (a)

| Màn | `game` | Dữ liệu |
|---|---|---|
| l1 | `pieces` | `lesson` + `drills` (một đợt `find`) |
| l2, l3 | `moves` | `drills` (`collect`), bàn nhỏ ở vùng đầu cho Hạt / Mầm (§7.6) |
| l4, l5 | `puzzle` | `puzzles` (3–6 câu / màn theo nhóm tuổi, §7.6) |
| l6 | `duel` | `duel` |
| l7 | `boardboss`, `kind: 'boss'` | `puzzles` (3 câu) + `duel` |

`validateRegionShape` / `gameOrderErrors` hiện có **không** chạy cho vùng cờ; `validateBoardRegion` kiểm khuôn trên.

### 3.5. Tên quân, tên đảo, nhân vật (hằng, `packages/content/src/board/pieces.ts`, `islands.ts`)

| Cờ vua | Việt | English | 日本語 |
|---|---|---|---|
| `k` | Vua | King | キング |
| `q` | Hậu | Queen | クイーン |
| `r` | Xe | Rook | ルーク |
| `b` | Tượng | Bishop | ビショップ |
| `n` | Mã | Knight | ナイト |
| `p` | Tốt | Pawn | ポーン |

| Cờ tướng | Việt | English (**nháp**) | 日本語 (**nháp**, cần người biết tiếng Nhật kiểm) | Chữ Đỏ / Đen |
|---|---|---|---|---|
| `k` | Tướng | General | 帥 すい / 将 しょう | 帥 / 將 |
| `a` | Sĩ | Advisor | 士 し | 仕 / 士 |
| `b` | Tượng | Elephant | 象 しょう | 相 / 象 |
| `r` | Xe | Chariot | 車 しゃ | 俥 / 車 |
| `n` | Mã | Horse | 馬 ま | 傌 / 馬 |
| `c` | Pháo | Cannon | 砲 ほう | 炮 / 砲 |
| `p` | Tốt | Soldier | 兵 へい / 卒 そつ | 兵 / 卒 |

- Tên tiếng Việt của cờ vua chỉ dùng trong lời giải thích ("Quân Xe, tiếng Anh là Rook"); tên đọc riêng của quân là ngoại ngữ
  (CH-4). Cờ tướng đọc "Xe – Chariot" (CH-Q6).
- `BOARD_ISLAND_META: Record<BoardIsland, { titleVi; title: Record<PieceLang, string>; icon; character }>`: tên đảo tạm "Đảo
  Cờ Vua" / "Đảo Cờ Tướng", tên ngoại ngữ nháp "Chess Island" / "チェスの島", "Xiangqi Island" / "シャンチーの島"; biểu tượng
  ♞ / 🐲 trên trang chủ; nhân vật nháp: 🦉 "Cú Kỳ" (cờ vua), 🐲 "Rồng Pháo" (cờ tướng) — **tên, lời, biểu tượng chờ chủ sản
  phẩm duyệt** (CH-Q29). Emoji mới thêm vào nguồn `EmojiSources` (`emoji.ts`) để `pnpm twemoji` tải về.

### 3.6. Kiểm nội dung (`packages/content/src/board/validate.ts`)

`validateBoardIsland(file, data)` trả danh sách lỗi (như `validate.ts` hiện có), chạy trong `content.test.ts` cho mọi file:

1. Mã vùng `^(chess|xiangqi)-r\d+$`, mã màn `<vùng>-l[1-7]`, không trùng giữa hai đảo, không trùng mã đảo khác.
2. Khuôn vùng §3.4; mọi id tham chiếu (`lesson`, `drills`, `puzzles`, `duel`) tồn tại trong đúng file của đảo.
3. Mọi `fen` hợp lệ theo luật (`rules.load` không lỗi, bên không tới lượt không bị chiếu, đủ một Vua / Tướng mỗi bên trừ thế
   bàn nhỏ).
4. Câu đố: mọi nước trong `moves` hợp lệ theo thứ tự; `goal: 'mate'` thì nước cuối chiếu hết; **mỗi nước của người chơi là
   nước duy nhất đạt mục tiêu** (kiểm bằng `solve` §5.5, độ sâu theo số nước còn lại) — câu Lichess đã đúng tính chất này,
   câu cờ tướng tự soạn bắt buộc qua kiểm.
5. Ván: `ai` trong khoảng của nhóm (CH-Q12); thế không kết thúc sẵn.
6. Tập đi: ô sao đi tới được bằng quân của bé; `par` ≥ số nước tối thiểu (BFS trên bàn).
7. Lời tiếng Việt không rỗng, ≤ 200 ký tự / câu; ký tự đều có trong phông Việt đã đóng gói.
8. `released-level-ids.json`: mã màn cờ đã phát hành vẫn có trong dữ liệu (luật `released.test.ts` hiện có mở rộng cho đảo cờ).

## 4. Luật

### 4.1. Giao diện chung (`packages/content/src/board/rules/types.ts`)

```ts
export type Variant = 'chess' | 'xiangqi';
export interface BoardMove { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }
export type GameEnd =
  | { kind: 'mate'; winner: Side }
  | { kind: 'no-moves'; winner: Side } // cờ tướng: hết nước đi = thua (CH-Q13)
  | { kind: 'stalemate' } | { kind: 'threefold' } | { kind: 'fifty' } | { kind: 'material' } // cờ vua hoà
  | { kind: 'axf-draw' } | { kind: 'axf-loss'; loser: Side; reason: 'perpetual-check' | 'perpetual-chase' }; // §4.4

export interface BoardRules {
  readonly variant: Variant;
  fen(): string;
  turn(): Side; // 'w' | 'b' (cờ tướng: 'w' = Đỏ)
  moves(from?: string): BoardMove[]; // nước hợp lệ (đã trừ nước bị luật cấm AXF chặn, §4.4)
  play(m: BoardMove): MoveInfo; // ăn quân gì, chiếu không, phong cấp…
  undo(): void;
  inCheck(): boolean;
  end(): GameEnd | null;
  pieceAt(sq: string): Piece | null;
  history(): MoveInfo[];
}
export function createRules(variant: Variant, fen?: string): BoardRules;
```

### 4.2. Lớp bọc thư viện

- `rules/chess.ts`: bọc `chess.js` 1.4.0 (BSD-2). Đổi `Move` ↔ `BoardMove`; `end()` từ `isCheckmate`, `isStalemate`,
  `isThreefoldRepetition`, `isDrawByFiftyMoves`, `isInsufficientMaterial`.
- `rules/xiangqi.ts`: bọc xiangqi.js (lengyanyu258, BSD-2) **chép vào `packages/content/vendor/xiangqi/`** ở một commit cố
  định (CH-Q33): giữ `LICENSE`, file `VENDOR.md` ghi URL + commit + ngày chép + chỗ đã sửa (nếu có); lint / coverage bỏ qua
  thư mục `vendor/`, nhưng có test riêng (perft, luật đi) chạy trên mã chép về.
  Dùng thư viện cho sinh nước, chiếu, chiếu bí, hết nước; **tắt** luật lặp thế / số nước của thư viện, thay bằng `axf.ts`.
- Phần phụ thuộc thư viện chỉ nằm trong hai file này, để đổi thư viện không đụng chỗ khác. Test chạy bảng perft (số nút ở độ
  sâu 1–3 của thế mở đầu và vài thế mẫu) so với số đã biết, để bắt lỗi của thư viện chép về.

### 4.3. Bàn nhỏ (`rules/small.ts`)

Tập đi quân / Nhận mặt quân của Hạt / Mầm chạy trên bàn 4 × 4…6 × 6 (CH-Q15), thư viện không hỗ trợ. Module tự viết, chỉ có
cách đi của **một quân của bé** giữa các ô trống / ô sao (không chiếu, không lượt đối phương): Xe, Tượng, Hậu, Vua, Mã, Tốt
(đi thẳng, ăn chéo ô sao "có quân"), quân cờ tướng (Xe, Mã có cản, Pháo nhảy ngòi, Tốt trước / sau sông, Tượng / Sĩ trong
vùng được đánh dấu). Bàn nhỏ cờ tướng là một **mảnh** bàn 9 × 10 (vẽ sông / cung nếu nằm trong mảnh). Không nhập thư viện.

### 4.4. Luật châu Á (`rules/axf.ts`) — theo CH-Q13

Thư viện cờ tướng không có chiếu dai / đuổi dai. `axf.ts` là hàm thuần trên lịch sử nước:

1. Mỗi nửa nước ghi `MoveTag`: chiếu (`check`), đuổi (`chase`: tập quân đối phương bị quân vừa đi **mới** đe doạ ăn mà không
   được bảo vệ, theo định nghĩa "bắt" của luật AXF, gồm ngoại lệ: Tướng / Tốt chưa qua sông đuổi không tính, đuổi Tốt chưa qua
   sông không tính, đổi quân ngang giá không tính…), hoặc `idle`.
2. Khi một thế lặp lại (cùng FEN quân + lượt), xét chu kỳ giữa hai lần: bên nào **chỉ** chiếu (mọi nước của bên đó trong chu
   kỳ là `check`) / chỉ đuổi cùng một quân / chiếu xen đuổi, so với bên kia, rồi tra bảng xử của AXF (một bên chiếu dai, bên
   kia không → bên chiếu phải đổi; cả hai cùng loại → hoà; chiếu dai gặp đuổi dai → bên chiếu phải đổi; …).
3. Nguồn: bản luật AXF chính thức (tiếng Trung / tiếng Anh) kèm các ví dụ có sơ đồ. Việc 3.4 chép **từng ví dụ** của bản luật
   thành ca test (FEN + chuỗi nước + kết luận) trước khi viết code; ca nào bản luật không nói rõ thì ghi vào câu hỏi, không tự
   suy.
4. Kết quả dùng hai chỗ: `moves()` của `xiangqi.ts` bỏ nước sẽ thành nước phạm luật cho **máy** (máy không bao giờ phạm); với
   **người chơi** thì **không chặn nước** (CH-Q40, mọi nhóm): khi nước của bé làm thành lặp thế phạm luật theo AXF, `end()` trả
   `axf-loss` (thua), màn kết quả có nhân vật giải thích "chiếu dai / đuổi dai" kèm chiếu lại chu kỳ nước trên bàn. Thua vì
   luật cấm tính như thua thường (Đèn Năng Lượng, đếm "2 lần thua"). Lặp thế không ai phạm → `axf-draw`.
5. Luật số nước không ăn quân (nếu bản luật AXF dùng làm nguồn có) cũng nằm ở `axf.ts`.

## 5. Máy đối thủ — theo CH-Q12 (a)

### 5.1. Tìm kiếm (`packages/content/src/board/ai/search.ts`)

- Negamax alpha-beta, đào sâu dần (iterative deepening) tới `depth` của mức hoặc hết `timeMs`; tìm yên tĩnh (quiescence) chỉ
  với nước ăn, sâu tối đa 4; sắp nước: nước tốt nhất của vòng trước, ăn quân theo MVV-LVA, chiếu.
- Hết giờ giữa vòng: trả nước tốt nhất của vòng đã xong (Yêu cầu 5.3). Đếm thời gian bằng `performance.now()` truyền vào
  (hàm thuần nhận `clock`), để test dùng đồng hồ giả.
- Sinh nước qua `BoardRules` (§4.1). Nếu đo trên máy yếu (việc 4.4) thấy chess.js / thư viện cờ tướng quá chậm cho mức 5–6
  thì thêm bộ sinh nước 0x88 riêng cho tìm kiếm — chỉ làm khi số đo cần, đối chiếu kết quả với thư viện bằng perft.

### 5.2. Đánh giá (`ai/evalChess.ts`, `ai/evalXiangqi.ts`)

Giá quân + bảng điểm vị trí (PST) tự soạn (không chép bảng của engine GPL). Cờ tướng: Pháo mạnh ở khai cuộc, Mã mạnh ở tàn
cuộc, Tốt qua sông tăng giá. Số nguyên (centipawn).

### 5.3. Mức (`ai/levels.ts`)

| Mức | Độ sâu | Tìm yên tĩnh | Nhiễu điểm (±cp) | Xác suất "sơ ý" | Ghi chú |
|---|---|---|---|---|---|
| 1 | 1 | không | 300 | 35 % | sơ ý = chọn ngẫu nhiên trong các nước không mất Vua / Tướng ngay |
| 2 | 2 | không | 200 | 20 % | |
| 3 | 2 | có | 100 | 10 % | |
| 4 | 3 | có | 50 | 5 % | |
| 5 | 4 | có | 20 | 0 | |
| 6 | tới hết `timeMs` (tối đa 6) | có | 0 | 0 | |

- Số trong bảng là điểm xuất phát, chỉnh khi chơi thử (việc 4.5); chỉnh thì sửa bảng này.
- Ngẫu nhiên bằng PRNG số nguyên có hạt giống (như LCG của `games/random.ts`): cùng thế + mức + hạt giống → cùng nước
  (Yêu cầu 5.4). Hạt giống mỗi ván lấy từ giờ lúc bắt đầu, lưu cùng ván dở.
- `timeMs` mặc định 1.000 ms, trần cứng 2.000 ms (CH-Q12).

### 5.4. Worker (`apps/game/src/board/ai.worker.ts`, `aiClient.ts`)

- `new Worker(new URL('./ai.worker.ts', import.meta.url))` (Vite tạo file `js` riêng, vào precache theo `globPatterns`,
  §12). Tạo khi vào màn có máy, kết thúc khi rời màn.
- Tin nhắn: `{ id, variant, fen, history: string[] /* UCI, cho lặp thế + AXF */, level, seed, timeMs }` →
  `{ id, move, depth, nodes }`; `{ cancel: id }` khi bé đi lại / rời màn. `aiClient.think()` trả Promise, bỏ kết quả cũ hơn
  yêu cầu mới nhất.
- Máy không có Worker (không xảy ra ở trình duyệt / WebView đang hỗ trợ): chạy cùng luồng với `timeMs` 300 ms (dự phòng,
  có test).
- Trong lúc máy nghĩ: bàn khoá chạm, nhân vật "đang nghĩ" (không đồng hồ), không quảng cáo (§13).

### 5.5. Giải câu đố (`ai/solve.ts`)

`solve(rules, goal, plies, opts?)`: tìm vét cạn có cắt tỉa mọi nước của người chơi đạt mục tiêu trong số nửa nước còn lại, trả danh
sách nước đạt. Dùng cho kiểm nội dung (§3.6 điểm 4), công cụ kiểm câu cờ tướng (§10.2) và Đèn Pin của câu đố (nước của dữ liệu,
không cần tìm). Không chạy trong app khi chơi.

- Bên giải là bên tới lượt; đối phương chọn nước tệ nhất cho bên giải (mọi nước đáp đều phải bị giải được). Chỉ qua
  `BoardRules`, nên dùng chung cho cờ vua và cờ tướng. Không cần hàm đánh giá: chiếu hết / hết nước / luật cấm xét bằng
  `end()`; các mục tiêu khác chỉ đếm quân (`GOAL_VALUE`, giá riêng của `solve`, không phải giá của §5.2).
- Nghĩa của mục tiêu (**đề xuất**, chờ chốt ở `requirements.md` "Chờ chốt"): mọi mục tiêu, bên giải thắng là đạt, thua là
  không đạt. `mate`: thắng trong số nửa nước (sớm hơn cũng tính). `win-material`: hết số nửa nước, sau khi hai bên ăn đổi tiếp
  (chỉ nước ăn / phong cấp, sâu 4, mỗi bên được dừng) bên giải lãi ≥ `minGain` (mặc định 200 = 2 Tốt); hoà giữa chừng (kể cả
  thiếu quân) là không đạt. `promote`: như `win-material`, thêm điều kiện bên giải đã phong cấp. `escape`: không thua, lãi ≥ 0
  (cùng cách tính), hoà cũng tính. `draw`: ván kết thúc hoà trong số nửa nước. Ở lá của ba mục tiêu đếm quân, đối phương có
  nước chiếu hết ngay thì không đạt; nước ăn trong lúc ăn đổi làm ván kết thúc thì chấm theo `end()`.
- `verifyPuzzle(rules, { moves, opponentFirst, goal })`: đi theo dữ liệu, ở mỗi nước của người chơi gọi `solve` với số nửa
  nước còn lại; trả lỗi `illegal` (sai dạng / không hợp lệ, dừng), `not-reached` (nước của dữ liệu không đạt), `not-unique`
  (còn nước khác đạt), `no-player-move`, `too-deep` (vượt trần số nút); `not-reached` / `not-unique` kèm `solutions` (UCI)
  cho `--suggest` (§10.2). Riêng `goal: 'mate'` ở nước cuối của người chơi không đòi duy nhất (mọi nước chiếu hết đều đúng,
  §7.2). Nước của đối phương trong dữ liệu chỉ cần hợp lệ (không kiểm là nước chống tốt nhất).
- Trần số nút `maxNodes` (mặc định 200.000 cho mỗi lần `solve`, **đề xuất**): `solve` ném `SolveLimitError`, `verifyPuzzle` báo `too-deep` thay vì
  treo. Chưa có bảng hoán vị: câu Lichess chiếu hết 3 nước trở lên trên thế đông quân dễ chạm trần (đo khi làm việc 10.3).
- Cắt tỉa: nước cuối của bên giải ở cờ vua mà không chiếu và lãi lúc đó chưa đủ ngưỡng thì khỏi gọi `end()` / ăn đổi (cờ
  tướng hết nước không chiếu cũng thua nên không cắt); nước ăn / phong cấp được thử trước. Câu 2 nước trên thế ít quân chạy
  dưới 1 giây với chess.js.

## 6. Bàn cờ (`apps/game/src/board/BoardView.vue`)

### 6.1. Vẽ

- Một thành phần cho cả hai: `variant`, `size` (8 × 8, 9 × 10 giao điểm, hoặc bàn nhỏ), `fen`, `orientation` (bên của bé ở dưới: câu đố cờ vua theo lượt của bên giải, Ván tự do theo bên bé chọn —
  CH-Q36; cờ tướng luôn Đỏ dưới), `highlights`,
  `lastMove`, `checkSquare`, `interactive`.
- Lưới CSS (cờ vua: ô vuông hai màu theo token UI-1; cờ tướng: SVG đường kẻ, sông "楚河 漢界" vẽ bằng chữ trong phông chữ Hán,
  cung chéo, quân đặt trên giao điểm). `geometry.ts` đổi ô ↔ toạ độ, lật bàn.
- **Quân cờ vua** (CH-Q14): ký hiệu đặc ♚♛♜♝♞♟ cho cả hai bên, Trắng = thân trắng viền đậm, Đen = thân đen viền sáng (dùng
  một bộ đặc để hai bên cùng hình, khác cả màu thân lẫn viền — CH-Q27). Phông "Noto Sans Symbols 2" (phần `symbols`,
  CH-Q34) đứng đầu `font-family` của quân, không rơi về phông máy.
- **Quân cờ tướng** (CH-Q6, CH-Q14): đĩa tròn, chữ Hán bộ truyền thống Đỏ 帥 仕 相 俥 傌 炮 兵 / Đen 將 士 象 車 馬 砲 卒 (CH-Q32), Đỏ: chữ + viền đỏ, viền đơn; Đen: chữ + viền
  đen, **viền đôi** (khác hình, không chỉ màu).
- Cỡ: điện thoại dọc bàn rộng `min(100vw − lề, 100dvh − thanh trên dưới)`, ô ≈ 44–50 px (ngoại lệ UI-7, CH-Q15); máy tính tối
  đa 560 px; bàn nhỏ ô ≥ 80 px. Mật độ theo `density.ts` cho nút ngoài bàn.

### 6.2. Thao tác

- Chạm quân của mình → chọn (vòng quanh quân) + ô đi được hiện **chấm** (ô trống) / **vòng** (ô có quân bị ăn); chạm ô đó →
  đi. Chạm quân khác của mình → đổi chọn. Chạm ô không đi được → bỏ chọn, **không tính sai** (CH-Q15).
- Kéo thả (Pointer Events, dùng lại `games/drag.ts`): thả ngoài ô hợp lệ → quân về chỗ.
- Phong cấp (cờ vua, CH-Q38): mọi nhóm thấy bảng 4 hình lớn (Hậu, Xe, Tượng, Mã, mỗi ô ≥ vùng chạm UI-7 của nhóm), Tomo đọc tên
  từng quân khi hiện bảng và khi chạm; chọn xong mới đi. Bàn phím: mũi tên + Enter. Máy phong cấp theo AI.
- Nước vừa đi: viền nét đứt ở ô đi và ô tới; bị chiếu: ô Vua / Tướng có viền răng cưa + rung nhẹ (tắt khi giảm chuyển động,
  `motion.ts`).

### 6.3. Trợ năng (`boardA11y.ts`, `boardKeys.ts`) — CH-Q27 (a)

- Bàn là `role="grid"`, mỗi ô `role="gridcell"` với `aria-label` tiếng Việt: "e4, trống", "c3, Mã trắng", cờ tướng "hàng 3
  cột 2, Pháo đỏ" (tên Việt cho nhãn đọc màn hình; tên ngoại ngữ ở phần đọc của trò).
- Phím mũi tên đi giữa các ô (roving tabindex), Enter / Space = chạm, Esc = bỏ chọn. Sau mỗi nước, vùng `aria-live="polite"`
  báo "Bạn đi Mã tới c3", "Máy đi Tượng tới f5, chiếu".
- Mọi trạng thái ô có hình riêng (chấm, vòng, viền đứt, răng cưa) và màu đạt tương phản 3:1 với nền ô.

## 7. Trò — theo CH-Q11 (a), CH-Q17 (a), CH-Q18 (a)

### 7.1. Đăng ký

`registry.ts` thêm 5 mục (`pieces` Nhận Mặt Quân, `moves` Tập Đi Quân, `puzzle` Câu Đố Cờ, `duel` Ván Với Máy, `boardboss`
Trùm Cờ), màn nhận `level` + `island: BoardIsland` (không nhận `deck`). `gamesFor(subject)` / `gameAllowed` không trả trò cờ
cho đảo ngôn ngữ; `ITEM_GAMES` không đổi; `isCornerGame` không gồm trò cờ. App mở màn cờ qua `findLevel` như màn thường.

### 7.2. Luật từng trò (hàm thuần cạnh màn, như `TypingGame.ts`)

| Trò | File | Luật |
|---|---|---|
| Nhận mặt quân | `games/pieces/PiecesGame.ts`, `PiecesView.vue` | Màn 1: bài học (`lesson` từng bước, nhân vật đọc `sayVi` + tên quân) rồi đợt `find`: đọc tên → chạm đúng quân trong 2–4 quân; sai: rung + đọc lại tên, đếm 1 sai |
| Tập đi quân | `games/moves/MovesGame.ts`, `MovesView.vue` | Đi hái hết sao; nước không hợp lệ không tính; sai = nước đi xa sao hơn khi đã có `par` và vượt `par`; sao theo `starsByMistakes` |
| Câu đố | `games/puzzle/PuzzleGame.ts`, `PuzzleView.vue` | `opponentFirst` thì nước đối phương tự đi sau 0,6 s; nước của bé khác nước của dữ liệu (riêng `goal: 'mate'` ở nước cuối: mọi nước chiếu hết đều đúng) → quân về chỗ, nhân vật nhắc, +1 sai, Cây mất 1 đèn; đúng → đối phương trả lời tự động; xong → đọc `explainVi` |
| Ván với máy | `games/duel/DuelGame.ts`, `DuelView.vue` | Thế `duel.fen`, mức `ai[nhóm]` (hoặc mức hạ, §7.4); máy qua Worker; kết thúc theo `rules.end()` / `goal` |
| Màn trùm | `games/boardboss/BoardBossGame.ts`, `BoardBossView.vue` | 3 câu đố của `puzzles` rồi thế `duel` với Bóng Quên (máy, mức trên cùng của nhóm); 3 Đèn Pin riêng như `BOSS_HINTS`; chấm (CH-Q41): sao = `starsByMistakes` của **tổng nước sai ở 3 câu đố** (Đèn Pin / đi lại → trần 2); thế cờ phải **thắng** mới xong màn, hoà / thua / chịu thua thì chơi lại **riêng thế cờ** (giữ kết quả 3 câu đố trong lượt đó) |

### 7.3. Đèn Pin và đi lại (`games/hints.ts`, `result.ts`)

- Đèn Pin: câu đố → tô quân cần đi rồi ô tới (nước của dữ liệu); ván → nước tốt nhất mức 6 trong 500 ms (Worker); tập đi → ô kế
  tiếp trên đường ngắn nhất tới sao gần nhất. Dùng thì cờ `hinted`, trần 2 sao (`result.ts:27`). Hạt không có Đèn Pin.
- Đi lại (ván, màn trùm phần thế cờ): lùi một cặp nước (của bé + của máy). Hạt / Mầm: không ảnh hưởng. Chồi / Cây: đặt cờ
  `hinted` (trần 2 sao); **không trừ kho Đèn Pin** (CH-Q39). Câu đố không có đi lại (đi sai đã tự về).

### 7.4. Kết quả ván và mức hạ

- `duelStars(end, { hinted, lowered })`: thắng 3 (`hinted` → 2, `lowered` → tối đa 1), hoà 1, thua → không ghi lượt (màn chưa
  xong), hiện "Chơi lại".
- `DuelStreak` trên máy (`localStorage`, khoá theo hồ sơ + màn): đếm thua liên tiếp; đủ 2 → nhân vật mời "Thử với máy dễ hơn
  một chút nhé?" → mức `max(1, mức − 1)`, `lowered = true`. Thắng hoặc rời màn thì đếm lại. Không đồng bộ (CH-Q23).
- Thua ván ở màn của vùng: Cây mất 1 đèn (`spendEnergy`, đã có); hết đèn chặn như màn khác (EN-Q9).
- **"Chịu thua"** (CH-Q37): nút ở thanh trên của ván / thế cờ trùm / Ván tự do, hỏi lại một lần ("Bạn muốn chịu thua ván này?").
  Tính như thua: không ghi sao, Cây mất 1 đèn ở màn của vùng, tăng `DuelStreak`. Máy không bao giờ đề nghị hoà; không có nút
  xin hoà.
- **Không đi lại sau khi ván kết thúc** (CH-Q44): khi `end()` khác `null` hoặc bé đã chịu thua, nút "Đi lại" ẩn; màn kết quả chỉ
  có "Chơi lại" (thế ban đầu) và lời mời hạ mức nếu đủ 2 lần thua. Áp dụng cả màn của vùng, thế cờ trùm và Ván tự do.

### 7.5. Ghi tiến độ

Mọi trò cờ ghi qua `recordLevel` hiện có (mã màn, sao, `firstTry` / `wrong` / `hinted`), không có `items` nên không chạm thẻ
ôn. Chuỗi ngày, Hạt Sáng tự tính (CH-Q8). Cảnh kết đảo khi xong `chess-r10` / `xiangqi-r10` lần đầu (`islandEndDue`).

### 7.6. Cấu hình tuổi (`ageConfig.ts`)

| | Hạt (góc cờ) | Mầm | Chồi | Cây |
|---|---|---|---|---|
| Bàn nhỏ ở vùng 1–2 | luôn | có | không | không |
| Số câu đố / màn | — | 3 | 4 | 6 |
| Mức máy | — | 1–2 | 1–4 | 1–6 |
| Đi lại | miễn phí | miễn phí | trần 2 sao | trần 2 sao |
| Đèn Pin | không | có | có | có |
| Câu "Máy đi …" | — | có | không | không |
| Màn trùm | không | có | có | có |
| Đèn Năng Lượng | — | — | — | có (khi bật) |

## 8. Hạt: góc cờ — theo CH-Q10 (a)

- **Trang Hạt** (`LittleHomeView.vue`, mới): thay chỗ `AlphabetHomeView` làm trang của Hạt (`screen === 'abc'` đổi thành
  `'little'`), giữ toàn bộ phần chữ cái hiện có. Bố cục (CH-Q35): Tomo + **3 nút hình lớn** "Chữ cái" (🔤), "Cờ vua" (♞), "Cờ tướng" (chữ 帥 trên đĩa đỏ), mỗi nút
  ≥ 80 px, Tomo đọc tên khi chạm; nút của góc chưa có nội dung `reviewed` (và không xem trước) thì ẩn. `hatCorner` (`App.vue:175`) thành "Hạt có ít nhất
  một góc đã duyệt (chữ cái, cờ vua, cờ tướng)"; không có góc nào → trang chủ thường như hiện nay.
- **Góc cờ** (`BoardCornerView.vue`): dải màn từ `data/board/hat.json` (mỗi loại cờ một dải, mã `chess-hat-l<n>`,
  `xiangqi-hat-l<n>`), mỗi màn là trò `pieces` (đợt `find`) hoặc `moves` (bàn nhỏ). Không câu đố, không ván, không trùm, không
  Đèn Pin, không quảng cáo, không đồng hồ (Yêu cầu 8.2). Đi lại miễn phí. Thứ tự mở như dải màn chữ cái.
- Tên quân: cờ vua tiếng Anh; cờ tướng "Xe – Chariot" (Tomo đọc, CH-Q5, CH-Q10 câu phụ). Đọc 0,8× như Hạt hiện có.
- `App.vue:538` (Hạt chỉ mở trò chữ cái) mở rộng: Hạt mở được màn `*-hat-*`; vẫn chặn bản đồ, Chơi tự do, Ván tự do, Luyện
  Gõ, Nhà (`:185-201`, `:577`).
- Sao ghi vào `levels` như màn chữ cái; mã `*-hat-*` không thuộc vùng nên `energyLevel` không tính, không vào nhiệm vụ (Hạt
  không có nhiệm vụ).

## 9. Đảo chung

### 9.1. Trang chủ — lưới 5 đảo (CH-Q30)

`HomeView.vue` lặp `ISLANDS` (5 đảo). Lưới: máy tính 5 cột; điện thoại 3 + 2 (hàng 2 căn giữa); Mầm thẻ đảo hình lớn như hiện
nay, cao ≥ 80 px. Đảo cờ chưa có vùng `reviewed` (và không xem trước) thì không hiện. Sao mỗi đảo từ `starsByIsland`. Nút
"Chơi" / "Tiếp tục" mở **đảo chơi gần nhất kể cả đảo cờ** (`lastIsland`, CH-Q42 câu 2): đảo cờ thì mở màn cờ kế tiếp
(`nextLevelId`). Từ của ngày, Thử thách tuần vẫn đọc `lastSubject` (đảo ngôn ngữ gần nhất).

### 9.2. Bản đồ đảo cờ

`IslandView.vue` nhận `island: IslandId`. Với đảo cờ: dùng `regionsOfIsland`, nhân vật của đảo (emoji + tên nháp) ở đầu
bản đồ, đồ trang trí vùng; ẩn nút Ôn, Thử vượt, Chơi tự do bộ từ, Thử thách tuần; thêm nút "Ván tự do" (không Hạt). Banner
quảng cáo của Cây như đảo khác (`island-map`).

### 9.3. Ván tự do (`views/FreeGameView.vue`) — CH-Q20 (a)

- Chọn mức (thẻ lớn "Dễ / Vừa / Khó…" theo số mức của nhóm, Mầm 2, Chồi 4, Cây 6), bắt đầu từ thế mở đầu đầy đủ, dùng
  `DuelView` ở chế độ `free` (không sao, không Đèn Năng Lượng). Có **đi lại** (miễn phí mọi nhóm), **không Đèn Pin** (CH-Q42 câu
  3). Cờ vua bé **chọn Trắng / Đen** trước ván (CH-Q36), bàn xoay theo bên đã chọn; cờ tướng luôn Đỏ. Có "Chịu thua".
- Ván dở: `apps/game/src/board/savedGame.ts` lưu `{ variant, fen0, moves, level, seed, savedAt }` trong `localStorage` theo hồ
  sơ + đảo (một ván mỗi đảo), ghi sau mỗi nước; mở lại hỏi "Chơi tiếp?" (Có / Ván mới). Không đồng bộ (CH-Q23). Hết giờ chơi
  của phụ huynh (`GameHoldDialog`) giữa ván: ván đã được lưu.
- Mức đã chọn lần trước lưu trên máy cạnh ván dở.
- Kết thúc ván: màn kết quả không sao ("Bạn thắng!", "Hoà", "Máy thắng, chơi lại nhé?"); ghi lượt `chess-duel-free` /
  `xiangqi-duel-free` (không sao, không thẻ ôn) để **tính chuỗi ngày và Hạt Sáng** (CH-Q42 câu 1); ván kết thúc bằng "Chịu
  thua" chỉ ghi lượt khi số nước của bé trong ván (nước đã đi lại không tính) ≥ `FREE_GAME_RESIGN_MIN_MOVES` (CH-Q43).
  Hằng đặt ở `packages/content/src/board/constants.ts` (`export const FREE_GAME_RESIGN_MIN_MOVES = 10;`, comment ghi số
  10 lấy từ ví dụ trong câu hỏi CH-Q43, chỉnh được), test ở 9 / 10 nước. Không có "Màn tiếp" nên không có quảng cáo toàn màn hình (§13).

### 9.4. Cài đặt "Tên quân" — CH-Q5 (a)

- `Settings.pieceLang?: 'en' | 'ja'` (tuỳ chọn, thiếu = mặc định); `parseSettings` nhận, `OPTIONAL_KEYS` thêm. Không thêm vào
  `SETTINGS_V*_KEYS` mới vì không tăng schema; app cũ (bỏ trường lạ) sửa cài đặt thì
  `pieceLang` mất, về mặc định — **chấp nhận** (CH-Q31); ghi vào `docs/deploy.md` mục gói tiến độ.
- `pieceLangOf(settings, lastSubject, ageGroup)` (`apps/game/src/board/pieceLang.ts`): Hạt → `en`; có `pieceLang` → nó;
  `lastSubject === 'ja'` → `ja`; còn lại (`en`, `it`, chưa có) → `en`.
- Chỗ đặt: Cài đặt (lớp trẻ) "Tên quân cờ: English / 日本語", và nút nhỏ cùng nội dung ở đầu bản đồ đảo cờ. Không hiện cho Hạt.

### 9.5. Nhân vật, đồ trang trí, cảnh kết — CH-Q29

- Nhân vật: `BOARD_ISLAND_META[island].character` `{ emoji, nameVi, lines }` (§3.5). `TomoBubble` nhận nhân vật nói thay Tomo
  ở bài học và câu đố của đảo cờ (Tomo vẫn nói ở trang chủ / kết quả, như đảo khác có Cô Lily / Ông Haru).
- Đồ trang trí: thêm 3 đồ × 10 vùng × 2 đảo vào `packages/content/data/decor.json` (nguồn vùng, `regionId: 'chess-r1'`…),
  emoji (vd. vùng Xe 🏰; danh sách nháp ở việc 9.3, chờ chủ sản phẩm duyệt). Luật nhận đồ cuối vùng không đổi.
- Cảnh kết: `IslandEndView.vue` nhận `island`; lời của nhân vật đảo cờ với Bóng Quên (nháp, chờ duyệt); `ISLAND_END_REGION`
  `chess-r10`, `xiangqi-r10`.

### 9.6. Tiến độ, nhiệm vụ, báo cáo

- `makeMission` (`mission.ts:162`): ứng viên việc "màn" lấy theo `lastIsland` rồi `ISLANDS`; đảo cờ chỉ được xét khi hồ sơ đã có
  ít nhất một lượt màn của đảo đó trong `levels` (CH-Q8 (a)). Việc `free` không bao giờ là trò cờ; việc `review` không đổi.
  Bản app cũ đọc việc `level` mã màn cờ: `readTask` chỉ kiểm `levelId` là chuỗi (giữ được); `missionTaskOpens` của app cũ trả
  false (không có màn) → app cũ tính việc đó là "đã đổi" (LL-Q19) — chấp nhận, như màn bị gỡ.
- `report.ts`: `starsByIsland` cho 5 đảo; `ParentCornerView.vue` thêm hai dòng đảo cờ. Không đếm "từ đã thuộc" cho đảo cờ.
- `energy.ts`: không đổi luật; màn cờ là màn của vùng nên có đèn; Đèn Năng Lượng mất theo §7.2, §7.4.

### 9.7. Đồng bộ

Không tăng `PROGRESS_SCHEMA` (CH-Q23 (a)). Mã màn cờ đi qua `levels` (máy chủ và app cũ giữ nguyên mã lạ,
`migrate.ts:138-143`). Máy chủ không đổi code; thêm ca test `sync.e2e.test.ts`: gói có mã `chess-r1-l1`, `xiangqi-hat-l1` và
`settings.pieceLang` lưu và gộp được.

## 10. Công cụ nội dung (`tools/content-sources/src/board/`)

### 10.1. Lọc câu đố Lichess (`lichess.ts`) — CH-Q25 (a)

- `pnpm content-sources lichess-puzzles <csv.zst> [--region chess-r7] [--per-region 40]`: đọc luồng `lichess_db_puzzle.csv.zst`
  bằng `zlib.createZstdDecompress` (Node 22, không thêm thư viện), `csv.ts` hiện có.
- Lọc: `Popularity ≥ 80`, `NbPlays ≥ 500`, `Rating` theo vùng (vd. 400–900 vùng đầu, tới 1.400 vùng 9–10), `Themes` theo bảng
  vùng → chủ đề (`REGION_THEMES`: vùng Chiếu hết → `mateIn1`, `mateIn2`; Chiến thuật → `fork`, `pin`, `skewer`; Tàn cuộc →
  `endgame`, `pawnEndgame`, `rookEndgame`…; vùng học quân → câu có quân đó đi mọi nước của bé), số nước ≤ 4 nước của bé; lấy câu
  cả hai bên giải (CH-Q36: app xoay bàn, nên không lọc theo lượt đi).
- Ra `data/board/chess/puzzles.json` (thêm, không ghi đè câu có sẵn), `explainVi` rỗng; bước AI viết lời giải thích tiếng Việt
  (`explain.ts`, như luồng soạn ví dụ hiện có) điền sau, từ nước đi + chủ đề, không đưa dữ liệu trẻ em ra ngoài.
- Ghi công: thêm nguồn `lichess-puzzles` vào `credits.json` (CC0, link database.lichess.org), qua `sources.ts`.

### 10.2. Kiểm câu đố cờ tướng (`xiangqiVerify.ts`)

`pnpm content-sources board-verify xiangqi`: chạy §3.6 điểm 3–4 cho mọi câu, in câu nào có nước thứ hai đạt mục tiêu (lời giải
không duy nhất) hoặc nước không hợp lệ; thêm `--suggest` in các nước đạt để người soạn sửa. Cũng chạy được cho cờ vua.

### 10.3. Bảng duyệt có sơ đồ (`diagram.ts`, `reviewSheet.ts`)

- `review-sheet chess|xiangqi [--regions 1-3]`: Markdown `docs/content-review/draft-chess.md` + CSV như bảng hiện có
  (`reviewSheet.ts:1-7`). Mỗi câu đố / bài / ván một dòng: sơ đồ, lời giải (ký hiệu Việt "Mã g1–f3" + UCI), `explainVi`, nguồn,
  cột Duyệt / Ghi chú.
- Sơ đồ: SVG tĩnh sinh từ FEN (`diagram.ts`, cùng ký hiệu / chữ Hán như app), lưu `docs/content-review/board/<id>.svg`, Markdown
  nhúng `![](board/<id>.svg)` (xem được trên GitHub).
- `release chess|xiangqi <vùng…>`: như `release.ts` hiện có (đổi `status`, nối `released-level-ids.json`); thêm `release
  board-hat` cho `hat.json`.

## 11. Giọng đọc — theo CH-Q24 (a)

- Lời của dữ liệu (`sayVi`, `explainVi`, `introVi`) và tên quân vào danh sách đọc: `packages/content/src/board/speech.ts`
  liệt kê; `scripts/export-speech-list.ts` nối thêm. Tên quân đọc bằng giọng `en` / `ja` hiện có (Kokoro, VOICEVOX); tên Việt
  bằng VieNeu.
- Câu mới trong `phrases.ts` (đọc bằng `viSegment`; **câu nháp, chủ sản phẩm duyệt trước khi tạo âm thanh**):

| Khoá | Câu (nháp) |
|---|---|
| `boardYourTurn` | "Đến lượt bạn." |
| `boardCheck` | "Chiếu!" |
| `boardMate` / `boardMateLose` | "Chiếu hết! Bạn thắng rồi." / "Máy chiếu hết rồi. Mình chơi lại nhé." |
| `boardDraw` + lý do | "Ván này hoà." + "Không còn nước đi." / "Thế cờ lặp lại ba lần." / "Năm mươi nước không ăn quân." / "Không đủ quân để chiếu hết." |
| `boardNoMoves` | "Không còn nước đi, bên đó thua." (cờ tướng) |
| `boardForbiddenLoss` | "Bạn đã chiếu dai (đuổi dai) nên thua theo luật cờ tướng. Lần sau hãy đổi nước khác nhé." (sau ván, CH-Q40) |
| `boardResignAsk` / `boardResign` | "Bạn muốn chịu thua ván này?" / "Bạn đã chịu thua. Mình chơi lại nhé." (CH-Q37) |
| `boardPromote` | "Bạn muốn Tốt thành quân nào?" + tên 4 quân (CH-Q38) |
| `boardChooseSide` | "Bạn cầm quân Trắng hay quân Đen?" (Ván tự do, CH-Q36) |
| `boardComputerMove` | "Máy đi" + tên quân (Hạt / Mầm) |
| `boardPuzzleWrong` | "Chưa đúng rồi, thử lại nhé." |
| `boardPuzzleRight` | "Đúng rồi!" |
| `boardLowerLevel` | "Thử với máy dễ hơn một chút nhé?" |
| `boardThinking` | (không đọc; chỉ hình) |
| `boardResume` | "Bạn có ván đang chơi dở. Chơi tiếp không?" |
| `boardPieceLang` | "Tên quân cờ" (nhãn cài đặt) |
| `boardFind` | "Chạm vào quân" + tên quân |

- Tiếng động: thêm 3 âm thanh hiệu ứng `move`, `capture`, `check` vào `SFX` (`apps/game/src/audio/sfx.ts`), lấy từ bộ Kenney
  CC0 cùng nguồn `SFX_CREDIT` (chủ sản phẩm nghe duyệt), cùng chuẩn âm lượng `docs/audio.md` mục 6.

## 12. Phông và offline

- Ký hiệu cờ vua (CH-Q34): thêm `@fontsource/noto-sans-symbols-2` 5.3.1 (OFL-1.1), `theme/fonts.ts` nhập
  `@fontsource/noto-sans-symbols-2/symbols-400.css` (phần `symbols`, 382 KB woff2, **không cắt**). Precache theo
  `globPatterns` (`woff2`); `fonts.test.ts` thêm dòng nhập.
- Chữ Hán cờ tướng (CH-Q32): file cắt `apps/game/public/fonts/tomo-xiangqi.woff2` từ Noto Sans TC (OFL) chỉ gồm 14 chữ quân
  (帥 仕 相 俥 傌 炮 兵 將 士 象 車 馬 砲 卒) + 楚 河 漢 界 của sông (18 chữ); kèm `apps/game/public/fonts/OFL-NotoSansTC.txt`.
  Lệnh cắt (công cụ cắt phông chạy trên máy dev, không vào app) và bản phông gốc (URL + phiên bản) ghi trong
  `docs/ui-ux/` hoặc `README` của thư mục; test kiểm file có đủ 18 chữ (đọc `cmap`). `@font-face "Tomo Xiangqi"` trong
  `theme/fonts.ts`, đứng đầu `font-family` của quân cờ tướng.
- Precache: `globPatterns` đã có `woff2`, `js`, `json` → hai phông, Worker, dữ liệu cờ đều precache. `offline.spec.ts`
  kiểm bàn cờ vua / cờ tướng hiện đủ quân khi mất mạng (so ảnh chụp với bản có mạng).
- `check-app-size.mjs`: thêm ngưỡng cho phần cờ (code luật + AI + dữ liệu) để biết dung lượng tăng bao nhiêu.
- Màn Nguồn dữ liệu (`credits.json` / `credits.ts`): chess.js (BSD-2), thư viện cờ tướng (BSD-2), phông (OFL), Lichess (CC0),
  âm thanh Kenney (đã có).

## 13. Quảng cáo — theo CH-Q21 (a)

- Không đổi bảng `PLACEMENTS` (`ads/rules.ts:38-41`). Màn cờ là màn "game" như mọi trò; `ResultPanel` của màn cờ mời thưởng /
  toàn màn hình như màn khác (Chồi / Cây có thưởng; Cây toàn màn hình khi "Màn tiếp"); banner Cây ở bản đồ đảo cờ.
- Không bao giờ gọi `adService` trong `BoardView`, các màn trò cờ, lúc máy nghĩ, giữa ván, `FreeGameView`, `BoardCornerView`.
  Ván tự do không có "Màn tiếp" → không toàn màn hình. Hạt / Mầm không có (luật tuổi hiện có).
- Test: `ads.spec.ts` thêm ca Cây xong màn cờ → toàn màn hình theo tần suất; `ads-off.spec.ts` thêm ca Hạt góc cờ, Mầm màn cờ,
  Ván tự do không gọi quảng cáo.

## 14. Nhóm tuổi (tóm tắt)

| | Hạt | Mầm | Chồi | Cây |
|---|---|---|---|---|
| Thấy đảo cờ trên trang chủ | không (góc cờ) | có | có | có |
| Bàn nhỏ | luôn | vùng 1–2 | không | không |
| Câu đố / ván / trùm | không | có (máy 1–2) | có (1–4) | có (1–6) |
| Ván tự do | không | có | có | có |
| Đi lại | miễn phí | miễn phí | trần 2 sao | trần 2 sao |
| Đồng hồ | không | không | không | không |
| Quảng cáo | không | không | có thưởng | có thưởng, toàn màn hình, banner |
| Tên quân | English | cài đặt / mặc định | như Mầm | như Mầm |

## 15. Test

| Phần | Test |
|---|---|
| `islands.ts`, kiểu | `islandOfLevel` mọi tiền tố; `regionsOfIsland`; typecheck bắt `Record<IslandId>` thiếu đảo |
| `board/validate.ts` | mỗi luật §3.6 một ca hỏng + ca đúng; chạy trên dữ liệu thật trong `content.test.ts` |
| `rules/chess.ts`, `rules/xiangqi.ts` | perft độ sâu 1–3 (thế mở đầu + 4 thế mẫu mỗi loại); nhập thành, qua đường, phong cấp; cản mã, ngòi pháo, lộ mặt tướng, Tượng không qua sông; hết nước cờ tướng = thua; mọi kiểu hoà cờ vua |
| `rules/small.ts` | nước của từng quân trên 4 × 4…6 × 6, bàn mảnh cờ tướng có sông / cung |
| `rules/axf.ts` | **mỗi ví dụ của bản luật AXF một ca** (FEN + chuỗi nước + kết luận); máy không bao giờ chọn nước phạm luật (tính chất, 500 thế ngẫu nhiên tất định) |
| `ai/*` | chọn nước ăn hết thắng ở độ sâu 1; thấy chiếu hết 1 nước từ mức 2, 2 nước từ mức 4; tất định theo hạt giống; hết giờ trả nước của vòng xong (đồng hồ giả); mức 1 sơ ý đúng tỉ lệ ±5 % trên 1.000 thế |
| `ai/solve.ts` | câu đố lời giải duy nhất / không duy nhất |
| Trò | `PiecesGame`, `MovesGame`, `PuzzleGame`, `DuelGame`, `BoardBossGame`: sao, sai, `hinted`, đi lại theo tuổi, mức hạ sau 2 thua, Đèn Năng Lượng (nước sai, thua ván), kết thúc theo `end()`; "Chịu thua" tính thua (đèn, `DuelStreak`); thua vì luật cấm AXF; trùm: thế cờ hoà / thua chơi lại riêng thế cờ, sao theo tổng sai 3 câu đố |
| Thành phần | `BoardView.test.ts`: vẽ đúng quân theo FEN, chọn / đi / kéo thả, chạm ô sai không phát `move`, bảng phong cấp 4 quân, xoay bàn theo bên giải / bên chọn, `aria-label`, phím mũi tên + Enter, lật bàn; `FreeGameView`, `BoardCornerView`, `LittleHomeView`, `HomeView` (5 đảo), `IslandView` (đảo cờ ẩn Ôn / Thử vượt), `SettingsView` (Tên quân) |
| Tiến độ | `unlock.test.ts` vùng cờ; `mission.test.ts` chỉ chọn màn cờ khi đã chơi đảo; `report.test.ts` 5 đảo; `islandEnd.test.ts`; `settings.test.ts` `pieceLang`; `pieceLang.test.ts` mọi nhánh mặc định |
| Công cụ | `lichess.test.ts` (file `.zst` nhỏ trong `test/`), `xiangqiVerify.test.ts`, `diagram.test.ts` (SVG khớp ảnh mẫu), `reviewSheet` / `release` cho đảo cờ |
| Máy chủ | `sync.e2e.test.ts`: mã màn cờ + `pieceLang` lưu, gộp (**[CI]**) |
| E2E | `board.spec.ts` (mới): Mầm học vùng 1 cờ vua và cờ tướng (bàn nhỏ, câu đố sai rồi đúng, thắng ván nhỏ với máy, sao); Cây thua 2 lần → mời hạ mức; Ván tự do lưu, tải lại, "Chơi tiếp"; bàn phím đi được cả ván; `little-board.spec.ts`: Hạt góc cờ hai loại cờ; `offline.spec.ts`: mất mạng chơi câu đố + ván (Worker, phông); `ads.spec.ts`, `ads-off.spec.ts` (§13); `layout.spec.ts`: bàn không tràn ở 390 × 844 và 1280 × 800; AI ≤ 2 s / nước với CPU chậm 4× (CDP `Emulation.setCPUThrottlingRate`) |

Mọi E2E chạy khổ điện thoại (390 × 844) và máy tính (1280 × 800). Dữ liệu E2E dùng vùng `draft` qua bản xem trước hoặc dữ liệu
mẫu, không chờ duyệt nội dung.

## 16. DoD

Theo skill `dod-report` của repo (chơi offline, song ngữ + giọng đọc, nhóm tuổi, nội dung bài học, quảng cáo, dữ liệu trẻ
em), thêm riêng cho cờ:

- Giấy phép: chess.js (BSD-2, `node_modules`) và xiangqi.js chép về (BSD-2, `vendor/xiangqi/LICENSE` + `VENDOR.md` có
  commit) đều ở màn Nguồn dữ liệu; Noto Sans Symbols 2 và phần cắt Noto Sans TC (OFL) kèm giấy phép; Lichess CC0 ghi công; không có gói GPL trong `pnpm licenses list`.
- Luật AXF: số ca test = số ví dụ của bản luật nguồn; câu hỏi nào còn mở được ghi.
- Hiệu năng AI: số đo ms / nước theo mức trên máy yếu (giả lập) ghi trong DoD.
- Trợ năng: đi hết một câu đố chỉ bằng bàn phím và trình đọc màn hình (NVDA / TalkBack) — kết quả ghi trong DoD.
- Nội dung: mọi vùng phát hành đã `reviewed`; âm thanh câu mới đã tạo và nghe duyệt.

## 17. Câu đã chốt và phần thiết kế theo câu

| Câu | Chốt | Phần thiết kế |
|---|---|---|
| CH-1, CH-2, CH-3 | hai đảo; học + câu đố + ván; mọi nhóm | §2, §7, §8 |
| CH-4, CH-Q5, CH-Q24 | Việt + tên quân ngoại ngữ; cài đặt + mặc định | §3.5, §9.4, §11 |
| CH-Q6, CH-Q14 | chữ Hán mọi nhóm; ký hiệu Unicode | §6.1, §12 |
| CH-Q7 | (b) | §2 |
| CH-Q8 | (a) | §7.5, §9.6 |
| CH-Q9 | (a) | §3.4 |
| CH-Q10 (+ câu phụ) | (a), Hạt cả hai loại | §8 |
| CH-Q11 | (a) | §7.2 |
| CH-Q12 | (a) | §4.2, §5 |
| CH-Q13 | đủ luật châu Á | §4.2, §4.4 |
| CH-Q15 | (b) | §4.3, §6.1 |
| CH-Q16, CH-Q19 | không | (không làm) |
| CH-Q17, CH-Q18 | (a) | §7.3, §7.4 |
| CH-Q20 | (a) | §3.4, §9.3 |
| CH-Q21 | (a) | §13 |
| CH-Q22 | (a) | §1 (dữ liệu đóng gói, không vào `packs`) |
| CH-Q23, CH-Q26 | (a) | §9.4, §9.6, §9.7 |
| CH-Q25 | (a) | §10 |
| CH-Q27 | (a) | §6.3 |
| CH-Q28 | (b) | `tasks.md` (hai đảo song song, phát hành cùng lúc) |
| CH-Q29 | nhân vật mới, emoji tạm | §3.5, §9.5 |
| CH-Q30 | một lưới 5 đảo | §9.1 |

| CH-Q31 | (a) chấp nhận | §9.4 |
| CH-Q32 | (b) bộ truyền thống + phông CJK cắt | §3.5, §6.1, §12 |
| CH-Q33 | (a) chép mã vào repo | §4.2 |
| CH-Q34 | nạp cả phần `symbols` 382 KB | §6.1, §12 |
| CH-Q35 | (a) 3 nút hình lớn | §8 |
| CH-Q36 | xoay bàn mọi nhóm, Ván tự do chọn bên | §6.1, §9.3, §10.1 |
| CH-Q37 | có "Chịu thua" | §7.4, §11 |
| CH-Q38 | mọi nhóm chọn quân | §6.2, §11 |
| CH-Q39 | (a) chỉ hạ trần sao | §7.3 |
| CH-Q40 | mọi nhóm xử thua theo AXF | §4.4, §11 |
| CH-Q41 | (a) thế cờ phải thắng | §7.2 |
| CH-Q42 | (a), (a), (b) | §9.1, §9.3 |

| CH-Q43 | (b) chỉ tính khi đủ `FREE_GAME_RESIGN_MIN_MOVES` (10) nước | §9.3 |
| CH-Q44 | (a) không đi lại sau khi ván kết thúc | §7.4 |

Không còn câu chưa chốt.
