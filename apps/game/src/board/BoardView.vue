<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { phrases, viSegment, type SpeechSegment } from '@study/content';
import { speaker } from '../audio';
import { useDrag } from '../games/drag';
import { boardCssVars, cellLabel, moveAnnouncement, PIECE_NAMES_VI, type CellState } from './boardA11y';
import { boardKey } from './boardKeys';
import {
  boardShape,
  cellSize,
  fromView,
  isLightSquare,
  parsePlacement,
  parseSquare,
  squareName,
  toView,
  viewRows,
  type BoardMove,
  type BoardSize,
  type Promotion,
  type Side,
  type Variant,
} from './geometry';
import { pieceGlyph, RIVER_TEXT } from './glyphs';
import PromotionPicker from './PromotionPicker.vue';

// Bàn cờ dùng chung cho cờ vua, cờ tướng và bàn nhỏ (spec `chess` design §6). Bàn chỉ vẽ thế cờ `fen` và cho bé đi một
// trong các nước `moves` do trò tính sẵn (lớp luật nằm ở trò); đi xong phát `move`, trò cập nhật `fen` / `lastMove` /
// `checkSquare`. Bàn không gọi quảng cáo (design §13).

const props = withDefaults(
  defineProps<{
    variant: Variant;
    /** FEN đầy đủ, hoặc FEN rút gọn của bàn nhỏ. */
    fen: string;
    /** Bàn nhỏ 4 × 4…6 × 6 (CH-Q15); thiếu là bàn đầy đủ. */
    size?: BoardSize;
    /** Bên ở dưới (CH-Q36: bên giải câu đố / bên bé chọn ở Ván tự do; cờ tướng luôn Đỏ). */
    orientation?: Side;
    /** Bên của bé: chỉ quân bên này chọn / kéo được. Thiếu thì lấy theo `orientation`. */
    player?: Side;
    /** Nước hợp lệ của bé ở thế này (đã tính ở lớp luật). Nước phong cấp có một dòng cho mỗi quân. */
    moves?: readonly BoardMove[];
    /** Ô bài học muốn bé chú ý. */
    highlights?: readonly string[];
    lastMove?: { from: string; to: string } | null;
    /** Ô Vua / Tướng đang bị chiếu. */
    checkSquare?: string | null;
    /** `false` khi máy đang nghĩ, ván đã xong…: bé không đi được (chạm ô vẫn phát `tap`). */
    interactive?: boolean;
    /** Chiều cao (px) dành cho thanh trên / dưới bàn khi tính cỡ ô. */
    reserve?: number;
    /** Lời đọc tên một quân ở bảng phong cấp (trò truyền theo cài đặt "Tên quân"); thiếu thì đọc tên tiếng Việt. */
    pieceSpeech?: (piece: Promotion) => SpeechSegment[];
  }>(),
  {
    size: undefined,
    orientation: 'w',
    player: undefined,
    moves: () => [],
    highlights: () => [],
    lastMove: null,
    checkSquare: null,
    interactive: true,
    reserve: 220,
    pieceSpeech: undefined,
  },
);

const emit = defineEmits<{
  /** Bé đi một nước (đã chọn quân phong cấp nếu có). */
  move: [move: BoardMove];
  /** Bé chạm một ô (Nhận Mặt Quân dùng sự kiện này). */
  tap: [square: string];
}>();

const shape = computed(() => boardShape(props.variant, props.size));
const pieces = computed(() => parsePlacement(shape.value, props.fen));
const rows = computed(() => viewRows(shape.value, props.orientation));
const player = computed<Side>(() => props.player ?? props.orientation);

const selected = ref<string | null>(null);
const promotion = ref<{ from: string; to: string } | null>(null);
const live = ref('');
/** `speaker.turn` ngay sau lần đọc gần nhất của bàn: gỡ bàn chỉ dừng lời của chính bàn, không cắt lời của trò. */
let ownTurn: number | null = null;
/** Đếm số nước đã phát: lượt kéo bắt đầu trước một nước khác (ngón thứ hai chạm) thì thả không đi nữa. */
let commits = 0;
let dragCommits = 0;

function homeSquare(): string {
  return fromView(shape.value, { row: shape.value.rows - 1, col: 0 }, props.orientation);
}

/** Ô có tabindex 0 (roving tabindex); bắt đầu ở góc dưới trái. */
const cursor = ref(homeSquare());
// Đổi loại cờ, cỡ bàn, hướng bàn: ô cũ có thể không còn trên bàn
watch(
  () => [props.variant, props.size, props.orientation],
  () => {
    cursor.value = homeSquare();
    selected.value = null;
  },
);

/** Ô đi tới được của quân đang chọn: `capture` khi ô có quân. */
const targets = computed(() => {
  const map = new Map<string, 'move' | 'capture'>();
  if (!selected.value) return map;
  for (const m of props.moves) {
    if (m.from === selected.value) map.set(m.to, pieces.value.has(m.to) ? 'capture' : 'move');
  }
  return map;
});

const highlightSet = computed(() => new Set(props.highlights));

/**
 * Mọi thứ của từng ô tính một lần mỗi khi thế / trạng thái đổi. Không phụ thuộc lượt kéo và ô có tiêu điểm, nên kéo quân
 * (pointermove 60–120 lần / giây) không vẽ lại cả bàn trên điện thoại yếu.
 */
const cells = computed(() =>
  rows.value.map((row) =>
    row.map((sq) => {
      const piece = pieces.value.get(sq);
      const state: CellState = {
        selected: selected.value === sq,
        target: targets.value.get(sq) ?? null,
        lastMove: props.lastMove !== null && (props.lastMove.from === sq || props.lastMove.to === sq),
        check: props.checkSquare === sq,
        highlight: highlightSet.value.has(sq),
      };
      return {
        sq,
        tone: props.variant === 'chess' ? (isLightSquare(shape.value, sq) ? 'light' : 'dark') : 'point',
        piece,
        glyph: piece ? pieceGlyph(props.variant, piece.side, piece.type) : '',
        state,
        label: cellLabel(shape.value, sq, piece, state),
      };
    }),
  ),
);

function isOwn(square: string): boolean {
  return pieces.value.get(square)?.side === player.value;
}

function tapSquare(square: string) {
  if (promotion.value) return;
  emit('tap', square);
  if (!props.interactive) return;
  if (selected.value && targets.value.has(square)) {
    tryMove(selected.value, square);
    return;
  }
  // Chạm ô không đi được thì chỉ bỏ chọn, không tính sai (CH-Q15)
  selected.value = isOwn(square) && selected.value !== square ? square : null;
}

function say(segments: SpeechSegment[]) {
  void speaker.say(segments);
  ownTurn = speaker.turn;
}

function pieceSegments(piece: Promotion): SpeechSegment[] {
  return props.pieceSpeech?.(piece) ?? [viSegment(PIECE_NAMES_VI.chess[piece]!)];
}

const ALL_PROMOTIONS: readonly Promotion[] = ['q', 'r', 'b', 'n'];

/** Quân phong cấp có trong `moves` của nước đang chờ (thường đủ 4; trò có thể bớt). */
const promotionChoices = computed(() => {
  const pending = promotion.value;
  if (!pending) return [];
  return ALL_PROMOTIONS.filter((p) =>
    props.moves.some((m) => m.from === pending.from && m.to === pending.to && m.promotion === p),
  );
});

function tryMove(from: string, to: string) {
  const options = props.moves.filter((m) => m.from === from && m.to === to);
  if (options.some((m) => m.promotion)) {
    promotion.value = { from, to };
    say([viSegment(phrases.boardPromote), ...promotionChoices.value.flatMap(pieceSegments)]);
    return;
  }
  commit({ from, to });
}

function commit(move: BoardMove) {
  selected.value = null;
  promotion.value = null;
  commits++;
  emit('move', move);
}

function choosePromotion(piece: Promotion) {
  const pending = promotion.value!;
  say(pieceSegments(piece));
  cursor.value = pending.to;
  commit({ ...pending, promotion: piece });
  focusCursor();
}

function cancelPromotion() {
  promotion.value = null;
  selected.value = null;
  focusCursor();
}

const promotionNames = Object.fromEntries(ALL_PROMOTIONS.map((p) => [p, PIECE_NAMES_VI.chess[p]!])) as Record<
  Promotion,
  string
>;

// Kéo thả: bắt đầu kéo là chọn quân (hiện ô đi được); thả ngoài ô đi được thì quân về chỗ (design §6.2).
const { dragging, start } = useDrag<string>({
  onTap: tapSquare,
  onDrop(from, target) {
    if (!props.interactive || promotion.value || commits !== dragCommits) return;
    // Xét theo `from`, không theo ô đang chọn: kéo nhanh có thể thả trước khi `watch(dragging)` kịp chọn quân
    if (props.moves.some((m) => m.from === from && m.to === target)) tryMove(from, target);
    else selected.value = from;
  },
});
/** Ô của quân đang kéo; computed chỉ báo đổi khi ô đổi, không theo từng pointermove. */
const lifted = computed(() => dragging.value?.payload ?? null);
const ghost = ref<SVGSVGElement | null>(null);
watch(lifted, (sq) => {
  if (sq) selected.value = sq;
});
// Quân nổi đi theo con trỏ bằng cách đặt thẳng style, không qua vẽ lại component
watch(
  dragging,
  (d) => {
    if (d && ghost.value) Object.assign(ghost.value.style, { left: `${d.x}px`, top: `${d.y}px` });
  },
  { flush: 'post' },
);

function onPointerDown(event: PointerEvent, square: string) {
  if (props.interactive && !promotion.value && isOwn(square)) {
    event.preventDefault();
    dragCommits = commits;
    start(event, square);
    return;
  }
  tapSquare(square);
}

// Bàn phím (design §6.3)
const grid = ref<HTMLElement | null>(null);

function focusCursor() {
  void nextTick(() => grid.value?.querySelector<HTMLElement>(`[data-square="${cursor.value}"]`)?.focus());
}

function onKeydown(event: KeyboardEvent) {
  if (promotion.value) return;
  const at = toView(shape.value, cursor.value, props.orientation)!;
  const action = boardKey(event.key, at, shape.value.rows, shape.value.cols);
  if (!action) return;
  event.preventDefault();
  if (action.kind === 'focus') {
    cursor.value = fromView(shape.value, action.cell, props.orientation);
    focusCursor();
  } else if (action.kind === 'activate') {
    tapSquare(cursor.value);
  } else {
    selected.value = null;
  }
}

// Câu báo sau mỗi nước cho trình đọc màn hình: so thế mới với thế cũ để biết ăn quân, phong cấp.
watch(
  () => [props.fen, props.lastMove, props.variant, props.size] as const,
  ([fen, last, variant, size], [oldFen, oldLast, oldVariant, oldSize]) => {
    if (!last || (last.from === oldLast?.from && last.to === oldLast?.to)) return;
    // Sang bàn khác loại / cỡ thì thế cũ không so được: không báo
    if (variant !== oldVariant || size !== oldSize) return;
    const before = parsePlacement(shape.value, oldFen);
    const piece = parsePlacement(shape.value, fen).get(last.to);
    if (!piece) return;
    const moved = before.get(last.from);
    let captured = before.get(last.to);
    // Bắt tốt qua đường: quân bị ăn đứng cạnh, cùng hàng với ô đi
    const from = parseSquare(shape.value, last.from);
    const to = parseSquare(shape.value, last.to)!;
    if (!captured && variant === 'chess' && moved?.type === 'p' && from && from.file !== to.file) {
      captured = before.get(squareName(shape.value, to.file, from.rank));
    }
    live.value = moveAnnouncement(shape.value, {
      by: piece.side === player.value ? 'player' : 'opponent',
      piece: moved ?? piece,
      to: last.to,
      captured: captured && captured.side !== piece.side ? captured : undefined,
      promotion: moved && moved.type !== piece.type ? (piece.type as Promotion) : undefined,
      check: props.checkSquare !== null,
    });
  },
);

// Thế cờ mới (trò đổi câu đố, máy đi): bỏ chọn, đóng bảng phong cấp
watch(
  () => props.fen,
  () => {
    selected.value = null;
    promotion.value = null;
  },
);

// Cỡ ô theo khổ màn (ngoại lệ UI-7, CH-Q15)
const viewport = ref({ width: window.innerWidth, height: window.innerHeight });
function onResize() {
  viewport.value = { width: window.innerWidth, height: window.innerHeight };
}
onMounted(() => window.addEventListener('resize', onResize));
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize);
  if (ownTurn !== null && speaker.turn === ownTurn) speaker.stop();
});

const cell = computed(() => cellSize(shape.value, viewport.value.width, viewport.value.height, props.reserve));
const style = computed(() => ({ ...boardCssVars(), '--cell': `${cell.value}px` }));

const boardLabel = computed(() => {
  if (props.variant === 'xiangqi') return 'Bàn cờ tướng';
  return shape.value.small ? `Bàn cờ nhỏ ${shape.value.cols} × ${shape.value.rows}` : 'Bàn cờ vua';
});

/** Răng cưa của ô bị chiếu: ngôi sao 12 cánh. */
const BURST = Array.from({ length: 24 }, (_, i) => {
  const r = i % 2 === 0 ? 48 : 38;
  const a = (Math.PI * i) / 12;
  return `${(50 + r * Math.sin(a)).toFixed(1)},${(50 - r * Math.cos(a)).toFixed(1)}`;
}).join(' ');

// Đường kẻ cờ tướng trong khung `cols × rows` (một đơn vị = một ô, giao điểm ở tâm ô). Sông giữa hàng thứ 5 và 6 trên
// màn, cung ở cột 4–6 hai đầu; bàn lật 180° vẫn trùng hình nên không phụ thuộc `orientation`.
const xiangqiLines = computed(() => {
  const { cols, rows: n } = shape.value;
  const lines: [number, number, number, number][] = [];
  for (let r = 0; r < n; r++) lines.push([0.5, r + 0.5, cols - 0.5, r + 0.5]);
  for (let c = 0; c < cols; c++) {
    if (c === 0 || c === cols - 1) lines.push([c + 0.5, 0.5, c + 0.5, n - 0.5]);
    else lines.push([c + 0.5, 0.5, c + 0.5, n / 2 - 0.5], [c + 0.5, n / 2 + 0.5, c + 0.5, n - 0.5]);
  }
  for (const top of [0.5, n - 2.5]) {
    lines.push([3.5, top, 5.5, top + 2], [5.5, top, 3.5, top + 2]);
  }
  return lines;
});
</script>

<template>
  <div class="board-wrap" :class="[variant, { small: shape.small }]" :style="style" data-testid="board">
    <div
      ref="grid"
      class="grid"
      role="grid"
      :aria-label="boardLabel"
      :aria-disabled="interactive ? undefined : 'true'"
      @keydown="onKeydown"
    >
      <svg
        v-if="variant === 'xiangqi'"
        class="lines"
        :viewBox="`0 0 ${shape.cols} ${shape.rows}`"
        aria-hidden="true"
        data-testid="board-lines"
      >
        <line v-for="(l, i) in xiangqiLines" :key="i" :x1="l[0]" :y1="l[1]" :x2="l[2]" :y2="l[3]" />
        <text class="river" :x="shape.cols / 4" :y="shape.rows / 2">{{ RIVER_TEXT[0] }}</text>
        <text class="river" :x="(shape.cols * 3) / 4" :y="shape.rows / 2">{{ RIVER_TEXT[1] }}</text>
      </svg>
      <div v-for="(row, r) in cells" :key="r" class="row" role="row">
        <div
          v-for="c in row"
          :key="c.sq"
          class="cell"
          :class="[
            c.tone,
            {
              selected: c.state.selected,
              'target-move': c.state.target === 'move',
              'target-capture': c.state.target === 'capture',
              last: c.state.lastMove,
              check: c.state.check,
              highlight: c.state.highlight,
              lifted: lifted === c.sq,
            },
          ]"
          role="gridcell"
          :aria-label="c.label"
          :aria-selected="c.state.selected"
          :tabindex="cursor === c.sq ? 0 : -1"
          :data-square="c.sq"
          :data-drop="c.sq"
          :data-testid="`board-sq-${c.sq}`"
          @pointerdown="onPointerDown($event, c.sq)"
          @focus="cursor = c.sq"
        >
          <svg class="marks" viewBox="0 0 100 100" aria-hidden="true">
            <polygon v-if="c.state.check" class="burst" :points="BURST" />
            <rect v-if="c.state.lastMove" class="last-mark" x="5" y="5" width="90" height="90" rx="6" />
            <path v-if="c.state.highlight" class="hl-mark" d="M6 30V6h24M70 6h24v24M94 70v24H70M30 94H6V70" />
            <circle v-if="c.state.selected" class="sel-mark" cx="50" cy="50" r="46" />
          </svg>
          <svg
            v-if="c.piece"
            class="piece"
            :class="c.piece.side === 'w' ? 'white' : 'black'"
            viewBox="0 0 100 100"
            aria-hidden="true"
            :data-testid="`board-piece-${c.sq}`"
          >
            <template v-if="variant === 'xiangqi'">
              <circle class="disc" cx="50" cy="50" r="40" />
              <circle v-if="c.piece.side === 'b'" class="ring" cx="50" cy="50" r="33" />
            </template>
            <text x="50" :y="variant === 'xiangqi' ? 52 : 54">{{ c.glyph }}</text>
          </svg>
          <svg v-if="c.state.target" class="target" viewBox="0 0 100 100" aria-hidden="true">
            <circle v-if="c.state.target === 'move'" class="dot" cx="50" cy="50" r="15" />
            <circle v-else class="ring-mark" cx="50" cy="50" r="46" />
          </svg>
        </div>
      </div>
    </div>

    <PromotionPicker
      v-if="promotion"
      :side="player"
      :choices="promotionChoices"
      :names="promotionNames"
      @choose="choosePromotion"
      @cancel="cancelPromotion"
    />

    <p class="sr-only" aria-live="polite" data-testid="board-live">{{ live }}</p>

    <svg
      v-if="lifted && pieces.get(lifted)"
      ref="ghost"
      class="piece floating"
      :class="pieces.get(lifted)!.side === 'w' ? 'white' : 'black'"
      viewBox="0 0 100 100"
      aria-hidden="true"
    >
      <template v-if="variant === 'xiangqi'">
        <circle class="disc" cx="50" cy="50" r="40" />
        <circle v-if="pieces.get(lifted)!.side === 'b'" class="ring" cx="50" cy="50" r="33" />
      </template>
      <text x="50" :y="variant === 'xiangqi' ? 52 : 54">
        {{ pieceGlyph(variant, pieces.get(lifted)!.side, pieces.get(lifted)!.type) }}
      </text>
    </svg>
  </div>
</template>

<style scoped>
.board-wrap {
  /* Phông thật của quân thêm ở việc 6.4 (Noto Sans Symbols 2, phần cắt Noto Sans TC); tạm dùng phông của máy */
  --board-chess-font: 'Noto Sans Symbols 2', 'Segoe UI Symbol', 'DejaVu Sans', sans-serif;
  --board-xiangqi-font: 'Tomo Xiangqi', 'Noto Sans TC', 'Noto Sans CJK TC', var(--font-ja);
  position: relative;
  width: max-content;
  margin: 0 auto;
}

.grid {
  position: relative;
  border-radius: var(--radius-chip);
  box-shadow: var(--e2) var(--edge);
  overflow: hidden;
  touch-action: none;
  user-select: none;
}

.xiangqi .grid {
  background: var(--board-xiangqi-bg);
}

/* Hàng là hộp thật (không `display: contents`) để trình đọc màn hình cũ vẫn thấy vai trò `row` */
.row {
  display: flex;
}

.cell {
  position: relative;
  width: var(--cell);
  height: var(--cell);
  cursor: pointer;
}

.cell:focus-visible {
  outline: 4px solid var(--sea);
  outline-offset: -4px;
  z-index: 2;
}

.light {
  background: var(--board-light);
}

.dark {
  background: var(--board-dark);
}

.cell > svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.lines {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.lines line {
  stroke: var(--board-line);
  stroke-width: 0.035;
}

.lines .river {
  fill: var(--board-line);
  font-family: var(--board-xiangqi-font);
  font-size: 0.55px;
  text-anchor: middle;
  dominant-baseline: central;
}

/* Dấu trên ô: mỗi trạng thái một hình (CH-Q27), màu ≥ 3:1 với nền ô (boardA11y.test.ts) */
.burst {
  fill: var(--board-check);
  stroke: var(--board-mark);
  stroke-width: 4;
  stroke-linejoin: round;
}

.check .marks {
  animation: board-shake 420ms ease-in-out 2;
}

.last-mark {
  fill: none;
  stroke: var(--board-mark);
  stroke-width: 5;
  stroke-dasharray: 12 8;
}

.hl-mark {
  fill: none;
  stroke: var(--board-mark);
  stroke-width: 7;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.sel-mark {
  fill: var(--board-selected);
  stroke: var(--board-mark);
  stroke-width: 7;
}

.dot {
  fill: var(--board-mark);
}

.ring-mark {
  fill: none;
  stroke: var(--board-mark);
  stroke-width: 6;
  stroke-dasharray: 18 6;
}

.lifted .piece {
  opacity: 0.35;
}

/* Quân cờ vua: hai bên cùng hình, Trắng thân sáng viền đậm, Đen thân đậm viền sáng (CH-Q14, CH-Q27) */
.piece text {
  text-anchor: middle;
  dominant-baseline: central;
  stroke-linejoin: round;
  paint-order: stroke;
}

.chess .piece text {
  font-family: var(--board-chess-font);
  font-size: 80px;
  stroke-width: 5px;
}

.chess .piece.white text {
  fill: var(--board-piece-light);
  stroke: var(--board-piece-dark);
}

.chess .piece.black text {
  fill: var(--board-piece-dark);
  stroke: var(--board-piece-light);
}

/* Quân cờ tướng: đĩa tròn, Đỏ chữ + viền đỏ một vòng, Đen chữ + viền đen hai vòng (khác hình, không chỉ màu) */
.xiangqi .piece .disc {
  fill: var(--board-piece-light);
  stroke-width: 5;
}

.xiangqi .piece .ring {
  fill: none;
  stroke: var(--board-piece-dark);
  stroke-width: 3;
}

.xiangqi .piece text {
  font-family: var(--board-xiangqi-font);
  font-size: 46px;
  font-weight: 700;
}

.xiangqi .piece.white .disc {
  stroke: var(--board-piece-red);
}

.xiangqi .piece.white text {
  fill: var(--board-piece-red);
}

.xiangqi .piece.black .disc {
  stroke: var(--board-piece-dark);
}

.xiangqi .piece.black text {
  fill: var(--board-piece-dark);
}

.floating {
  position: fixed;
  z-index: 10;
  width: calc(var(--cell) * 1.15);
  height: calc(var(--cell) * 1.15);
  transform: translate(-50%, -60%);
  pointer-events: none;
}

@keyframes board-shake {
  0%,
  100% {
    transform: translateX(0);
  }
  25%,
  75% {
    transform: translateX(-3px);
  }
  50% {
    transform: translateX(3px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .check .marks {
    animation: none;
  }
}
</style>
