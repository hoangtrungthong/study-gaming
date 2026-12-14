<script setup lang="ts">
import { hintsShown as hints } from '../games/hints';

// Nút Đèn Pin dùng chung cho mọi trò, luôn ở góc phải của thanh trò chơi (GameHud): luôn hiện số Đèn Pin còn lại (màn
// trùm: không quá số còn được dùng trong trận).
// Hết Đèn Pin thì chỉ đổi kiểu (`aria-disabled`) chứ không tắt hẳn: vẫn bấm/Tab tới được để Tomo nói
// "Hết Đèn Pin rồi…" (trò gọi useHint()) và trình đọc màn hình vẫn đọc được số còn lại.
// `disabled`: trò tự tắt hẳn khi lúc này không có gì để gợi ý (vd. chưa chọn thẻ).
defineProps<{ disabled?: boolean }>();
defineEmits<{ use: [] }>();
</script>

<template>
  <button
    type="button"
    class="hint"
    :disabled="disabled"
    :aria-disabled="hints <= 0 ? 'true' : undefined"
    :aria-label="`Đèn Pin, còn ${hints}`"
    @click="$emit('use')"
  >
    <span aria-hidden="true">🔦</span><span class="word"> Đèn Pin</span> <b>{{ hints }}</b>
  </button>
</template>

<style scoped>
.hint {
  min-height: 48px;
  min-width: 48px;
  padding: 0 14px;
  border-radius: 24px;
  border: 2px solid var(--edge);
  background: var(--sun-soft);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}
/* Tắt / hết Đèn Pin: nền xám, viền đứt, chữ vẫn đọc được (≥ 4,5:1) thay vì làm mờ cả nút (audit F-10). */
.hint:disabled,
.hint[aria-disabled='true'] {
  background: var(--gray-50);
  border-style: dashed;
  color: var(--ink-soft);
  cursor: default;
}
@media (max-width: 480px) {
  .word {
    display: none;
  }
}
</style>
