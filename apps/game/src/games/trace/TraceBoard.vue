<script setup lang="ts">
import { ref, shallowRef, triggerRef } from 'vue';
import type { TraceChar } from '@study/content';
import { BOX, type Point } from '../kana/strokeMatch';

/**
 * Bảng tô dùng chung cho Vẽ Kana và Tô Chữ (alphabet design §7.1): khung SVG 109×109, chữ mờ, nét đã tô, chấm xanh +
 * số nét, mũi tên, nét mẫu (Đèn Pin / sai 2 lần), hoạt ảnh thứ tự nét, nét đang vẽ và nét sai mờ dần. Nhận nét bằng Pointer
 * Events; một lần chạm không kéo vẫn gửi đi (nét một điểm, để chấm của i / j tô được).
 */
const props = defineProps<{
  char: TraceChar;
  strokeIndex: number;
  /** Nét đang phải vẽ; `undefined` khi đang khen / đã xong (bảng không nhận nét). */
  expected: Point[] | undefined;
  showArrow: boolean;
  /** Mũi tên nhấp nháy (vừa vẽ sai). */
  blink: boolean;
  celebrating: boolean;
  /** Nét mẫu đang hiện; `-1` là không. */
  hintStroke: number;
  replaying: boolean;
  /** Nét vừa sai, đang mờ đi. */
  fading: Point[] | null;
  /** Nút ẩn "Tô giúp nét" bị khoá. */
  busy: boolean;
  label: string;
  /** Tiền tố `data-testid` (`kana` → `kana-board`, `kana-auto-stroke`, `kana-hint-stroke`). */
  prefix: string;
  little?: boolean;
}>();
const emit = defineEmits<{ stroke: [points: Point[]] }>();

// Nét đang vẽ: thêm điểm tại chỗ rồi triggerRef, không chép cả mảng mỗi lần pointermove.
const drawing = shallowRef<Point[] | null>(null);
const board = ref<SVGSVGElement | null>(null);
/** Khung bảng vẽ đo một lần lúc đặt bút: đo lại mỗi pointermove buộc trình duyệt tính lại bố cục. */
let boardRect: DOMRect | undefined;
/** Ngón đang vẽ: ngón thứ hai / bàn tay chạm vào bảng không chen điểm vào nét (trẻ nhỏ hay tì tay). */
let pointer: number | null = null;

const line = (pts: readonly Point[]) => pts.map(([x, y]) => `${x},${y}`).join(' ');

function toBox(e: PointerEvent): Point {
  const r = boardRect!;
  return [((e.clientX - r.left) / r.width) * BOX, ((e.clientY - r.top) / r.height) * BOX];
}

function down(e: PointerEvent) {
  if (!props.expected || drawing.value) return;
  pointer = e.pointerId;
  // Giữ sự kiện cho bảng vẽ cả khi ngón tay trượt ra ngoài.
  board.value!.setPointerCapture?.(e.pointerId);
  boardRect = board.value!.getBoundingClientRect();
  drawing.value = [toBox(e)];
}

function move(e: PointerEvent) {
  if (!drawing.value || e.pointerId !== pointer) return;
  drawing.value.push(toBox(e));
  triggerRef(drawing);
}

function up(e: PointerEvent) {
  if (e.pointerId !== pointer) return;
  const points = drawing.value;
  drawing.value = null;
  pointer = null;
  if (points && props.expected) emit('stroke', points);
}

function cancel(e: PointerEvent) {
  if (e.pointerId !== pointer) return;
  drawing.value = null;
  pointer = null;
}

/**
 * Nút ẩn (chỉ hiện khi được focus bằng bàn phím) nộp đúng nét chuẩn đang chờ: người dùng bàn phím / trình đọc màn
 * hình không vẽ được bằng chuột vẫn đi tiếp được, và E2E có đường đi ổn định không phụ thuộc toạ độ màn hình.
 */
function autoStroke() {
  if (props.expected)
    emit(
      'stroke',
      props.expected.map(([x, y]) => [x, y] as Point),
    );
}
</script>

<template>
  <div class="trace-board" :class="{ little }">
    <svg
      ref="board"
      class="board"
      :class="{ celebrate: celebrating }"
      :viewBox="`0 0 ${BOX} ${BOX}`"
      role="img"
      :aria-label="label"
      :data-testid="`${prefix}-board`"
      @pointerdown.prevent="down"
      @pointermove.prevent="move"
      @pointerup="up"
      @pointercancel="cancel"
    >
      <defs>
        <marker
          :id="`${prefix}-arrow`"
          viewBox="0 0 10 10"
          refX="5"
          refY="5"
          markerWidth="4"
          markerHeight="4"
          orient="auto"
        >
          <path d="M0,0 L10,5 L0,10 z" class="arrow-head" />
        </marker>
      </defs>
      <line x1="54.5" y1="4" x2="54.5" y2="105" class="grid" />
      <line x1="4" y1="54.5" x2="105" y2="54.5" class="grid" />

      <polyline v-for="(s, i) in char.strokes" :key="`g${i}`" :points="line(s)" class="guide" />
      <polyline
        v-for="(s, i) in char.strokes.slice(0, celebrating ? char.strokes.length : strokeIndex)"
        :key="`d${i}`"
        :points="line(s)"
        class="done-stroke"
      />

      <template v-if="expected">
        <polyline
          v-if="showArrow"
          :points="line(expected)"
          class="next"
          :class="{ blink }"
          :marker-end="`url(#${prefix}-arrow)`"
        />
        <circle :cx="expected[0]![0]" :cy="expected[0]![1]" r="4.5" class="start-dot" />
        <text :x="expected[0]![0]" :y="expected[0]![1]" class="start-num">{{ strokeIndex + 1 }}</text>
      </template>

      <polyline
        v-if="hintStroke >= 0 && char.strokes[hintStroke]"
        :points="line(char.strokes[hintStroke]!)"
        pathLength="1"
        class="animate hint-stroke"
        :data-testid="`${prefix}-hint-stroke`"
      />
      <template v-if="replaying">
        <polyline
          v-for="(s, i) in char.strokes"
          :key="`r${i}`"
          :points="line(s)"
          pathLength="1"
          class="animate replay-stroke"
          :style="{ animationDelay: `${i * 0.7}s` }"
        />
      </template>

      <polyline v-if="fading" :points="line(fading)" class="fading" />
      <polyline v-if="drawing" :points="line(drawing)" class="drawing" />
    </svg>

    <button
      type="button"
      class="sr-only auto"
      :data-testid="`${prefix}-auto-stroke`"
      :disabled="busy"
      @click="autoStroke"
    >
      Tô giúp nét {{ strokeIndex + 1 }}
    </button>
  </div>
</template>

<style scoped>
.trace-board {
  display: grid;
}
.board {
  width: min(100%, 72vh);
  aspect-ratio: 1;
  justify-self: center;
  background: var(--surface);
  border: 2px solid var(--sea-200);
  border-radius: 20px;
  /* Vẽ không làm cuộn trang hay phóng to trên điện thoại (Yêu cầu 7.5). */
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  cursor: crosshair;
}
.board.celebrate {
  animation: pop 0.6s ease;
}
.little .board {
  width: min(100%, 80vh);
}
polyline {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.grid {
  stroke: var(--sea-50);
  stroke-width: 0.6;
  stroke-dasharray: 2 2;
}
.guide {
  stroke: var(--gray-100);
  stroke-width: 8;
}
.done-stroke {
  stroke: var(--ink);
  stroke-width: 6;
}
.next {
  stroke: var(--sea-200);
  stroke-width: 2;
  stroke-dasharray: 3 3;
}
.next.blink {
  animation: blink 0.5s 3;
}
.arrow-head {
  fill: var(--sea);
}
.start-dot {
  fill: var(--leaf);
}
.start-num {
  fill: var(--surface);
  font-size: 6px;
  font-weight: 700;
  text-anchor: middle;
  dominant-baseline: central;
  pointer-events: none;
}
.drawing {
  stroke: var(--sea);
  stroke-width: 5;
}
.fading {
  stroke: var(--error-text);
  stroke-width: 5;
  animation: fade 0.5s forwards;
}
.animate {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: draw 0.7s ease forwards;
}
.hint-stroke {
  stroke: var(--sun);
  stroke-width: 7;
}
.replay-stroke {
  stroke: var(--leaf);
  stroke-width: 6;
}
.auto:focus-visible {
  position: static;
  width: auto;
  height: auto;
  margin: 0;
  clip: auto;
  justify-self: center;
  min-height: 48px;
}
@keyframes draw {
  to {
    stroke-dashoffset: 0;
  }
}
@keyframes fade {
  to {
    opacity: 0;
  }
}
@keyframes blink {
  50% {
    opacity: 0.2;
  }
}
@keyframes pop {
  50% {
    transform: scale(1.04);
  }
}
</style>
