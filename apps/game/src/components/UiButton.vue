<script setup lang="ts">
/**
 * Nút dùng chung, ba loại theo hướng A (spec ui-redesign Yêu cầu 3, audit 2026-12-10 §5):
 * - `primary`: hành động chính của màn, lá đậm, mép dưới đậm;
 * - `secondary`: hành động phụ, giấy có viền mép;
 * - `ghost`: lựa chọn nhẹ dạng chữ (vd. "Về đảo" cạnh "Màn tiếp").
 *
 * Vùng chạm theo nhóm tuổi (`--touch`, UI-7); `ghost` tối thiểu 44 px. `big` cho nút chính to của màn kết quả / trang chủ.
 * Nút tắt không mờ `opacity` (audit F-13: chữ chỉ còn 2,6:1) mà đổi sang nền xám, viền gạch đứt, chữ phụ ≥ 4,5:1.
 * Thuộc tính khác (`disabled`, `data-testid`, `aria-*`, `@click`) đi thẳng xuống thẻ `<button>`.
 */
withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost';
    big?: boolean;
    type?: 'button' | 'submit' | 'reset';
  }>(),
  { variant: 'secondary', big: false, type: 'button' },
);
</script>

<template>
  <button :type="type" class="ui-button" :class="[variant, { big }]">
    <slot />
  </button>
</template>

<style scoped>
.ui-button {
  font: inherit;
  font-weight: 700;
  min-height: var(--touch);
  padding: var(--space-3) var(--space-5);
  border-radius: var(--radius-control);
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  box-shadow: var(--e1) var(--edge);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  text-align: center;
  transition: transform var(--dur-press) ease-out;
}
/* Bấm: lún 3 px, mất mép (hướng A) */
.ui-button:active:not(:disabled) {
  transform: translateY(3px);
  box-shadow: none;
}
.ui-button.primary {
  background: var(--primary);
  border-color: var(--primary);
  color: var(--on-color);
  box-shadow: var(--e1) var(--primary-lip);
}
.ui-button.ghost {
  min-height: 44px;
  background: transparent;
  border-color: transparent;
  box-shadow: none;
  color: var(--sea);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.ui-button.big {
  font-size: calc(var(--text-xl) * var(--type-scale));
  min-height: max(72px, var(--touch));
  padding: var(--space-3) var(--space-6);
  border-radius: var(--radius-card);
}
.ui-button:disabled {
  cursor: default;
  background: var(--gray-100);
  border-color: var(--ink-soft);
  border-style: dashed;
  color: var(--ink-soft);
  box-shadow: none;
}
.ui-button.ghost:disabled {
  background: transparent;
  border-color: transparent;
  text-decoration: none;
}
</style>
