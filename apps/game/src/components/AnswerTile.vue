<script setup lang="ts">
import { computed } from 'vue';
import type { Feedback } from '../games/feedback';
import FeedbackMark from './FeedbackMark.vue';

/**
 * Ô đáp án dùng chung cho các trò chọn một ô (Nghe Chọn, Ghép Đôi, Tìm Chữ / Chọn Hình) — spec ui-redesign Yêu cầu 3, audit
 * §5 "Ô đáp án": giấy, mép dưới 4 px, bấm thì lún.
 *
 * - `feedback`: phản hồi vừa chọn (`useFeedback().of(id)`): nảy + ✓ khi đúng, lắc + ✗ khi sai.
 * - `state`: trạng thái lâu dài của ô: `selected` đang chọn (Ghép Đôi), `right` đáp án đúng đã giải (xanh, giữ ✓ tới đề sau),
 *   `done` đã ghép xong (xanh, không dấu), `out` bị loại (mờ; lúc đang lắc thì vẫn rõ), `hint` Đèn Pin / Tomo chỉ (vàng).
 *
 * Cỡ ô do màn đặt qua biến CSS trên khung chứa: `--tile-min` (chiều cao tối thiểu, mặc định `--touch`). Nội dung (hình, chữ)
 * nằm trong slot nên style của màn vẫn áp được. Thuộc tính khác (`disabled`, `aria-*`, `data-testid`, `lang`, `@click`) đi
 * thẳng xuống thẻ `<button>`.
 */
const props = defineProps<{
  feedback?: Feedback | null;
  state?: 'selected' | 'right' | 'done' | 'out' | 'hint' | null;
}>();

const fx = computed(() => {
  if (!props.feedback) return undefined;
  return props.feedback === 'right' ? 'fb-bounce' : 'fb-shake';
});
const mark = computed(() => props.feedback ?? (props.state === 'right' ? 'right' : null));
</script>

<template>
  <button type="button" class="answer-tile" :class="[state, fx]">
    <slot />
    <FeedbackMark :kind="mark" />
  </button>
</template>

<style scoped>
.answer-tile {
  position: relative;
  min-height: var(--tile-min, var(--touch));
  min-width: 0;
  border-radius: var(--radius-control);
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  font-size: var(--text-lg);
  display: flex;
  flex-direction: var(--tile-direction, column);
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  cursor: pointer;
  box-shadow: 0 4px 0 var(--edge);
  transition:
    transform var(--dur-press) ease-out,
    background var(--dur-appear) ease,
    opacity var(--dur-appear) ease;
}
.answer-tile:active:not(:disabled) {
  transform: translateY(3px);
  box-shadow: none;
}
.answer-tile:disabled {
  cursor: default;
}
/*
 * Lớp trạng thái luôn đi kèm `.answer-tile`: thẻ gốc của FeedbackMark (cũng mang `right` / `wrong`) nhận luôn thuộc tính
 * scoped của ô cha, nên `.right` trơn sẽ tô nền xanh lên lớp phủ ✓ (z-index 1) và che mất chữ trong ô.
 */
.answer-tile.selected {
  border-color: var(--sea);
  background: var(--sea-50);
  box-shadow: 0 4px 0 var(--sea);
}
.answer-tile.right,
.answer-tile.done {
  background: var(--leaf-soft);
  border-color: var(--success);
}
.answer-tile.done {
  box-shadow: none;
}
.answer-tile.out {
  opacity: 0.3;
  box-shadow: none;
}
/* Vừa chọn sai: rõ màu một lúc (FeedbackMark) rồi mới mờ đi như lựa chọn bị loại. */
.answer-tile.out.fb-shake {
  opacity: 1;
}
.answer-tile.hint {
  border-color: var(--sun);
  background: var(--sun-soft);
  box-shadow: 0 0 0 4px var(--sun);
}
</style>
