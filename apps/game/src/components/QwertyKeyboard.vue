<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { FINGER_NAMES_VI, FINGER_OF, QWERTY_ROWS, type Finger } from '@study/content';
import { MOTION } from '../theme/tokens';
import { BACKSPACE, keyFromEvent } from './qwerty';

/**
 * Bàn phím QWERTY dùng chung (phase-2 design §2.3): Luyện gõ, và Mưa Chữ / Viết Lại Từ của Mầm đã xong chặng QWERTY.
 * Chỉ vẽ và báo phím, không chấm. Nhận cả chạm phím trên màn lẫn phím thật (`keydown` trên `window` theo vị trí phím,
 * `keyFromEvent`); không có ô nhập nào được focus nên bộ gõ của máy không soạn chữ.
 *
 * Cỡ phím là ngoại lệ UI-7 của riêng thành phần này (P2-Q3): điện thoại dọc 10 phím một hàng (≈ 36 × 48 px ở 390 px),
 * màn ≥ 768 px phím 64 px; không theo `--touch` của nhóm tuổi vì 10 phím 80 px không vừa màn điện thoại.
 */
const props = defineProps<{
  /** Phím đang sáng (bài gõ, Đèn Pin). Mưa Chữ / Viết Lại Từ không truyền: phím không sáng (P2-Q9). */
  highlight?: string | null;
  /** Tô màu ngón và hiện hình hai bàn tay (P2-Q5). */
  fingers?: boolean;
  /** Phím chỉ hiện, không bấm được (phím chưa học vẫn hiện để trẻ thấy vị trí). */
  disabled?: readonly string[];
  /** Có phím ⌫ (Mưa Chữ / Viết Lại Từ); Luyện gõ không có. */
  backspace?: boolean;
}>();
const emit = defineEmits<{ press: [key: string]; backspace: [] }>();

/** Phím vừa bấm: nảy một nhịp, cả khi bấm bằng phím thật. */
const pressed = ref<string | null>(null);
let pressTimer: ReturnType<typeof setTimeout> | undefined;

function bounce(key: string) {
  pressed.value = key;
  clearTimeout(pressTimer);
  pressTimer = setTimeout(() => (pressed.value = null), MOTION.appear);
}

const isDisabled = (key: string) => props.disabled?.includes(key) ?? false;

function press(key: string) {
  if (isDisabled(key)) return;
  bounce(key);
  emit('press', key);
}

function erase() {
  bounce(BACKSPACE);
  emit('backspace');
}

const root = ref<HTMLElement | null>(null);

function onKeydown(event: KeyboardEvent) {
  // Màn trò đang bị lớp khoá của App phủ (`inert`: hết giờ, cổng phụ huynh, hỏi thoát): `inert` không chặn phím trên
  // `window` nên tự bỏ, để trẻ không gõ tiếp bài phía sau lớp khoá
  if (root.value?.closest('[inert]')) return;
  const key = keyFromEvent(event);
  if (key === null) return;
  if (key === BACKSPACE) {
    if (!props.backspace) return;
    event.preventDefault();
    erase();
    return;
  }
  if (isDisabled(key)) return;
  event.preventDefault();
  press(key);
}

onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  clearTimeout(pressTimer);
});

/** Nhãn đọc màn hình: chữ hoa trên phím, thêm ngón phụ trách khi đang dạy ngón. */
const label = (key: string) =>
  props.fingers ? `${key.toUpperCase()}, ${FINGER_NAMES_VI[FINGER_OF[key]!]}` : key.toUpperCase();

/** Hai bàn tay, ngón theo thứ tự trái sang phải; `null` là ngón cái (không phụ trách phím chữ). */
const HANDS: readonly (readonly (Finger | null)[])[] = [
  ['L5', 'L4', 'L3', 'L2', null],
  [null, 'R2', 'R3', 'R4', 'R5'],
];
const activeFinger = () => (props.highlight ? FINGER_OF[props.highlight] : undefined);
</script>

<template>
  <div ref="root" class="qwerty" role="group" aria-label="Bàn phím QWERTY" data-testid="qwerty-keyboard">
    <div v-for="(row, r) in QWERTY_ROWS" :key="r" class="row">
      <button
        v-for="k in row"
        :key="k"
        type="button"
        class="key"
        :class="[
          fingers ? `finger-${FINGER_OF[k]}` : '',
          { lit: k === highlight, bump: k === 'f' || k === 'j', pressed: pressed === k },
        ]"
        :disabled="isDisabled(k)"
        :aria-current="k === highlight ? 'true' : undefined"
        :aria-label="label(k)"
        :data-testid="`qkey-${k}`"
        @mousedown.prevent
        @click="press(k)"
      >
        {{ k.toUpperCase() }}
      </button>
      <button
        v-if="backspace && r === QWERTY_ROWS.length - 1"
        type="button"
        class="key back"
        :class="{ pressed: pressed === BACKSPACE }"
        aria-label="Xoá chữ cuối"
        data-testid="qkey-back"
        @mousedown.prevent
        @click="erase"
      >
        ⌫
      </button>
    </div>
    <div v-if="fingers" class="hands" aria-hidden="true" data-testid="qwerty-hands">
      <div v-for="(hand, h) in HANDS" :key="h" class="hand">
        <span
          v-for="(f, i) in hand"
          :key="i"
          class="digit"
          :class="[f ? `finger-${f}` : 'thumb', { active: f !== null && f === activeFinger() }]"
          :data-testid="f ? `finger-${f}` : undefined"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.qwerty {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  width: 100%;
  max-width: calc(10 * 64px + 9 * var(--space-1));
  margin: 0 auto;
  user-select: none;
}
.row {
  display: flex;
  justify-content: center;
  gap: var(--space-1);
}
.key {
  position: relative;
  flex: 0 1 calc((100% - 9 * var(--space-1)) / 10);
  min-width: 0;
  height: 48px;
  padding: 0;
  font: inherit;
  font-size: calc(var(--text-lg) * var(--type-scale));
  font-weight: 700;
  color: var(--ink);
  border-radius: var(--radius-chip);
  border: 2px solid var(--edge);
  background: var(--paper);
  box-shadow: var(--e1) var(--edge);
  cursor: pointer;
  touch-action: manipulation;
  transition: transform var(--dur-press);
}
.key:focus-visible {
  outline: 3px solid var(--sea);
  outline-offset: 2px;
}
.key:active,
.key.pressed {
  transform: translateY(2px);
  box-shadow: none;
}
/* Gờ dưới F và J: chỗ đặt hai ngón trỏ */
.bump::after {
  content: '';
  position: absolute;
  left: 35%;
  right: 35%;
  bottom: 6px;
  height: 3px;
  border-radius: var(--radius-round);
  background: var(--ink-soft);
}
.back {
  flex-basis: calc(1.5 * (100% - 9 * var(--space-1)) / 10);
  background: var(--sand);
}
.key:disabled {
  background: var(--gray-50);
  border-style: dashed;
  color: var(--ink-soft);
  box-shadow: none;
  cursor: default;
}
.key.lit {
  z-index: 1;
  background: var(--sun);
  border-color: var(--star-edge);
  box-shadow: var(--e1) var(--star-edge);
}
.key.lit.pressed,
.key.lit:active {
  box-shadow: none;
}
/* Quầng sáng của phím cần gõ: chỉ đổi độ mờ của lớp phủ (máy yếu không phải vẽ lại bóng mỗi khung hình) */
.key.lit::before {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: var(--radius-chip);
  box-shadow: 0 0 0 6px var(--sun-glow);
  pointer-events: none;
  animation: glow 1.2s ease-in-out infinite;
}
@keyframes glow {
  50% {
    opacity: 0.3;
  }
}
@media (prefers-reduced-motion: reduce) {
  .key.lit::before {
    animation: none;
  }
  .key {
    transition: none;
  }
}
/* Màn rộng và đủ cao (máy tính, máy tính bảng): phím 64 px. Điện thoại xoay ngang vẫn phím nhỏ để không che vùng chơi */
@media (min-width: 768px) and (min-height: 600px) {
  .key {
    flex: 0 0 64px;
    height: 64px;
  }
  .back {
    flex-basis: 96px;
  }
}

/* Màu ngón (P2-Q5): út, áp út, giữa cùng màu hai tay; hai ngón trỏ khác màu vì cùng ở hai cột giữa */
.finger-L5,
.finger-R5 {
  background: var(--island-ja-soft);
}
.finger-L4,
.finger-R4 {
  background: var(--island-en-soft);
}
.finger-L3,
.finger-R3 {
  background: var(--leaf-soft);
}
.finger-L2 {
  background: var(--sky-200);
}
.finger-R2 {
  background: var(--island-it-soft);
}

.hands {
  display: flex;
  justify-content: center;
  gap: var(--space-6);
  margin-top: var(--space-2);
}
.hand {
  display: flex;
  align-items: flex-end;
  gap: var(--space-1);
}
.digit {
  width: 18px;
  height: 40px;
  border-radius: var(--radius-round);
  border: 2px solid var(--edge);
}
/* Dáng tay: ngón giữa dài nhất, út ngắn, ngón cái thấp và xám */
.hand:first-child .digit:nth-child(1),
.hand:last-child .digit:nth-child(5) {
  height: 28px;
}
.hand:first-child .digit:nth-child(3),
.hand:last-child .digit:nth-child(3) {
  height: 48px;
}
.thumb {
  height: 22px;
  background: var(--gray-100);
}
.digit.active {
  border-color: var(--ink);
  outline: 3px solid var(--sun);
  transform: translateY(-6px);
}
</style>
