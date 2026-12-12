<script setup lang="ts">
/**
 * Thẻ giấy dùng chung (spec ui-redesign Yêu cầu 3, hướng A): nền giấy, viền mép `--edge` (≥ 3:1 trên nền, audit F-07 —
 * viền cũ `--sea-200` chỉ 1,45:1), bo `--radius-card`. `raised`: thẻ nổi có mép dưới (độ sâu e2), cho thẻ cần nổi bật như
 * thẻ kiến thức. `tag`: thẻ HTML gốc (`section` mặc định, `form` cho thẻ có ô nhập). Thuộc tính khác đi thẳng xuống thẻ gốc.
 */
withDefaults(defineProps<{ tag?: 'section' | 'form' | 'div' | 'article'; raised?: boolean }>(), {
  tag: 'section',
  raised: false,
});
</script>

<template>
  <component :is="tag" class="ui-card" :class="{ raised }">
    <slot />
  </component>
</template>

<style scoped>
.ui-card {
  background: var(--paper);
  border: 2px solid var(--edge);
  border-radius: var(--radius-card);
  padding: var(--space-4);
  display: grid;
  gap: var(--space-3);
}
.ui-card.raised {
  box-shadow:
    var(--e2) var(--edge),
    var(--e2-glow);
}
</style>
