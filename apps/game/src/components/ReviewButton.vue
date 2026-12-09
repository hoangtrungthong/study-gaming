<script setup lang="ts">
import { computed } from 'vue';
import { phrases, type Subject } from '@study/content';
import { reviewStatus } from '../progress/map';

/** `open`: có thẻ đến hạn và còn trần ngày; `none`: chưa có thẻ đến hạn; `full`: hôm nay đã ôn đủ (SR-Q3). */
export type ReviewState = 'open' | 'none' | 'full';

const props = defineProps<{ subject: Subject }>();
const emit = defineEmits<{ tap: [state: ReviewState, due: number] }>();

const status = computed(() => reviewStatus(props.subject));
const state = computed<ReviewState>(() => {
  if (status.value.due === 0) return 'none';
  return status.value.left === 0 ? 'full' : 'open';
});
// Khoá không chỉ báo bằng màu: có 🔒, chữ và nhãn đọc màn hình riêng.
const aria = computed(() => {
  if (state.value === 'none') return `${phrases.reviewButton}, chưa có từ cần ôn`;
  if (state.value === 'full') return `${phrases.reviewButton}, hôm nay đã đủ`;
  return `${phrases.reviewButton}, ${status.value.due} từ đến hạn`;
});
</script>

<template>
  <button
    type="button"
    class="review"
    :class="{ locked: state !== 'open' }"
    data-testid="island-review"
    :data-state="state"
    :aria-label="aria"
    @click="emit('tap', state, status.due)"
  >
    <span aria-hidden="true">{{ state === 'open' ? '🔁' : '🔒' }}</span>
    {{ phrases.reviewButton }}
    <span class="count" aria-hidden="true">{{ state === 'full' ? 'Đủ rồi' : status.due }}</span>
  </button>
</template>

<style scoped>
.review {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  min-width: 48px;
  font: inherit;
  font-weight: 700;
  border: 2px solid var(--leaf);
  border-radius: 999px;
  background: var(--leaf-soft);
  padding: 0 16px;
  cursor: pointer;
}
.review.locked {
  border-style: dashed;
  border-color: var(--sea-200);
  background: var(--paper);
  color: var(--ink-soft);
}
.count {
  min-width: 1.6em;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--paper);
  text-align: center;
}
</style>
