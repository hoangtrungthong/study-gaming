<script setup lang="ts">
import type { Feedback } from '../games/feedback';

// Vòng màu + dấu ✓ / ✗ ở góc một ô đáp án (`games/feedback.ts`). Ô cha cần `position: relative`. Chỉ là hình (aria-hidden):
// lời khen / lời nhắc đã được Tomo đọc, nhóm Mầm không nhận chữ báo lỗi.
defineProps<{ kind: Feedback | null }>();
</script>

<template>
  <span v-if="kind" class="fb" :class="kind" aria-hidden="true" :data-feedback="kind">
    <span class="ring"></span>
    <span class="stamp">{{ kind === 'right' ? '✓' : '✗' }}</span>
  </span>
</template>

<style scoped>
.fb {
  position: absolute;
  inset: 0;
  pointer-events: none;
  border-radius: inherit;
  z-index: 1;
}
.ring {
  position: absolute;
  inset: -3px;
  border-radius: inherit;
  border: 3px solid var(--success);
}
.wrong .ring {
  border-color: var(--berry);
}
.stamp {
  position: absolute;
  top: -12px;
  right: -10px;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--success);
  color: var(--on-color);
  font-size: 1.15rem;
  font-weight: 800;
  line-height: 1;
  box-shadow: 0 2px 0 var(--shadow-strong);
  animation: stamp 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.2);
}
.wrong .stamp {
  background: var(--berry);
}
@keyframes stamp {
  from {
    transform: scale(0.4) rotate(-20deg);
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .stamp {
    animation: none;
  }
}
</style>
