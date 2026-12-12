<script setup lang="ts">
/**
 * Bong bóng lời Tomo dùng chung (spec ui-redesign Yêu cầu 3, audit §5: "bong bóng lời thoại khi đọc"): Tomo nhỏ bên trái,
 * lời nói trong bong bóng giấy có đuôi chỉ về Tomo. Chữ chỉ là phụ đề: màn vẫn phải đọc lời bằng `speaker.say` (AGENTS.md §2.2).
 *
 * Tomo tạm là emoji 🤖 tới khi có hình của hoạ sĩ (việc 9, UI-2); khi đó chỉ thay phần `.face`. Lời truyền qua `text` hoặc
 * slot (slot cho lời có kèm nút, vd. "Mở Tài khoản"). `tag` mặc định `p`; lời có nút bên trong thì dùng `div`. Thuộc tính khác
 * (`role="status"`, `data-testid`) đi thẳng xuống thẻ gốc.
 */
withDefaults(defineProps<{ text?: string; tag?: 'p' | 'div' }>(), { text: '', tag: 'p' });
</script>

<template>
  <component :is="tag" class="tomo-bubble">
    <span class="face" aria-hidden="true">🤖</span>
    <span class="say">
      <slot>{{ text }}</slot>
    </span>
  </component>
</template>

<style scoped>
.tomo-bubble {
  margin: 0;
  display: flex;
  align-items: center;
  gap: var(--space-3);
}
.face {
  flex: none;
  width: calc(44px * var(--type-scale));
  height: calc(44px * var(--type-scale));
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--sun-soft);
  border: 2px solid var(--edge);
  font-size: calc(var(--text-xl) * var(--type-scale));
  line-height: 1;
}
.say {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-control);
  border: 2px solid var(--edge);
  background: var(--paper);
  font-weight: 700;
}
/* Đuôi bong bóng: hình vuông xoay 45°, chỉ hiện hai cạnh viền bên trái để nối liền viền bong bóng */
.say::before {
  content: '';
  position: absolute;
  left: -7px;
  top: 50%;
  width: 12px;
  height: 12px;
  margin-top: -6px;
  background: var(--paper);
  border-left: 2px solid var(--edge);
  border-bottom: 2px solid var(--edge);
  transform: rotate(45deg);
}
</style>
