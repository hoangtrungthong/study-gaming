<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue';
import { pickerKey } from './boardKeys';
import { pieceGlyph } from './glyphs';
import type { Promotion, Side } from './geometry';

// Bảng phong cấp (CH-Q38): mọi nhóm tuổi thấy 4 quân lớn Hậu, Xe, Tượng, Mã; mỗi nút ít nhất bằng vùng chạm UI-7 của
// nhóm (`--touch`). Lời đọc do `BoardView` lo (đọc khi hiện bảng và khi chạm).

const props = defineProps<{
  side: Side;
  /** Quân chọn được (theo nước hợp lệ), thứ tự Hậu, Xe, Tượng, Mã. */
  choices: readonly Promotion[];
  /** Tên đọc màn hình của từng quân (tiếng Việt). */
  names: Record<Promotion, string>;
}>();

const emit = defineEmits<{
  choose: [piece: Promotion];
  cancel: [];
}>();

/** Bảng xếp 2 cột: mũi tên lên / xuống nhảy 2 nút. */
const COLS = 2;
const focused = ref(0);
const buttons = ref<HTMLButtonElement[]>([]);

function focusAt(index: number) {
  focused.value = index;
  void nextTick(() => buttons.value[index]?.focus());
}

function onKey(event: KeyboardEvent) {
  const action = pickerKey(event.key, focused.value, props.choices.length, COLS);
  if (action === null) return;
  event.preventDefault();
  event.stopPropagation();
  if (action === 'choose') emit('choose', props.choices[focused.value]!);
  else if (action === 'cancel') emit('cancel');
  else focusAt(action);
}

onMounted(() => focusAt(0));
</script>

<template>
  <div
    class="picker"
    role="dialog"
    aria-modal="true"
    aria-label="Chọn quân cho Tốt"
    data-testid="board-promotion"
    @keydown.esc="emit('cancel')"
  >
    <!-- Phím chỉ bắt trên nhóm quân: Enter ở nút "Thôi" phải là huỷ, không phải chọn quân -->
    <div class="choices" role="group" @keydown="onKey">
      <button
        v-for="(piece, i) in choices"
        :key="piece"
        ref="buttons"
        type="button"
        class="choice"
        :class="side === 'w' ? 'white' : 'black'"
        :tabindex="focused === i ? 0 : -1"
        :aria-label="props.names[piece]"
        :data-testid="`board-promote-${piece}`"
        @click="emit('choose', piece)"
        @focus="focused = i"
      >
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <text x="50" y="54">{{ pieceGlyph('chess', side, piece) }}</text>
        </svg>
      </button>
    </div>
    <button type="button" class="cancel" data-testid="board-promote-cancel" @click="emit('cancel')">Thôi</button>
  </div>
</template>

<style scoped>
.picker {
  position: absolute;
  inset: 0;
  z-index: 3;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: var(--space-3);
  background: var(--scrim);
  border-radius: var(--radius-control);
}

.choices {
  display: grid;
  grid-template-columns: repeat(2, auto);
  gap: var(--space-3);
  padding: var(--space-3);
  background: var(--paper);
  border-radius: var(--radius-card);
  box-shadow: var(--e3);
}

.choice {
  width: max(var(--touch), calc(var(--cell) * 1.6));
  height: max(var(--touch), calc(var(--cell) * 1.6));
  padding: 0;
  border: 3px solid var(--ink);
  border-radius: var(--radius-control);
  background: var(--surface);
  cursor: pointer;
}

.choice:focus-visible {
  outline: 4px solid var(--sea);
  outline-offset: 3px;
}

.choice svg {
  width: 100%;
  height: 100%;
}

.choice text {
  font-family: var(--board-chess-font);
  font-size: 78px;
  text-anchor: middle;
  dominant-baseline: central;
  stroke-width: 5px;
  stroke-linejoin: round;
  paint-order: stroke;
}

.white text {
  fill: var(--surface);
  stroke: var(--ink);
}

.black text {
  fill: var(--ink);
  stroke: var(--surface);
}

.cancel {
  min-height: 44px;
  min-width: var(--touch);
  padding: 0 var(--space-4);
  border: 2px solid var(--ink);
  border-radius: var(--radius-round);
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}
</style>
