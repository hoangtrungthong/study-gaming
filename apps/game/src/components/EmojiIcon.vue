<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { twemojiCode } from '@study/content';

// Emoji của bài học vẽ bằng SVG Twemoji đóng gói (ui-redesign UI-4, UI-15) để mọi máy thấy cùng một hình, kể cả khi
// offline (`public/emoji/` nằm trong precache). Cỡ 1em: cỡ chữ của phần tử cha quyết định cỡ hình. Thiếu file thì hiện
// emoji của máy. Có `label` (tiếng Việt) thì là hình có tên cho trình đọc màn hình, không thì chỉ để trang trí.
const props = defineProps<{ char: string; label?: string }>();

const failed = ref(false);
watch(
  () => props.char,
  () => (failed.value = false),
);
const src = computed(() => `${import.meta.env.BASE_URL}emoji/${twemojiCode(props.char)}.svg`);
</script>

<template>
  <span v-if="failed" :role="label ? 'img' : undefined" :aria-label="label" :aria-hidden="label ? undefined : 'true'">{{
    char
  }}</span>
  <img
    v-else
    class="emoji-svg"
    :src="src"
    :alt="label ?? ''"
    :aria-hidden="label ? undefined : 'true'"
    draggable="false"
    :data-emoji="char"
    @error="failed = true"
  />
</template>

<style scoped>
.emoji-svg {
  width: 1em;
  height: 1em;
  vertical-align: -0.125em;
  pointer-events: none;
  user-select: none;
}
</style>
