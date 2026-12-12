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
  <!-- Điểm đặc biệt chen trên đường đi của bản đồ (UI-6), cỡ theo --node của IslandView. -->
  <button
    type="button"
    class="review"
    :class="{ locked: state !== 'open' }"
    data-testid="island-review"
    :data-state="state"
    :aria-label="aria"
    @click="emit('tap', state, status.due)"
  >
    <span class="icon" aria-hidden="true">{{ state === 'open' ? '🔁' : '🔒' }}</span>
    <span class="name" aria-hidden="true">{{ phrases.reviewButton }}</span>
    <span class="count" aria-hidden="true">{{ state === 'full' ? 'Đủ rồi' : status.due }}</span>
  </button>
</template>

<style scoped>
.review {
  position: relative;
  width: var(--node, var(--touch));
  height: var(--node, var(--touch));
  display: grid;
  place-items: center;
  font: inherit;
  font-weight: 800;
  color: var(--ink);
  border: 3px solid var(--sea);
  border-radius: 50%;
  background: var(--sky-50);
  box-shadow: var(--e2) var(--sea);
  cursor: pointer;
}
.review.locked {
  border-style: dashed;
  border-color: var(--sea-200);
  background: var(--paper);
  box-shadow: none;
  color: var(--ink-soft);
}
.icon {
  font-size: calc(var(--node, var(--touch)) * 0.36);
  line-height: 1;
}
.name {
  position: absolute;
  bottom: -16px;
  white-space: nowrap;
  font-size: calc(var(--text-sm) * var(--type-scale));
  background: var(--paper);
  border: 2px solid var(--sea-200);
  border-radius: var(--radius-round);
  padding: 0 var(--space-2);
}
.count {
  position: absolute;
  top: -6px;
  right: -10px;
  min-width: 1.8em;
  padding: 0 var(--space-1);
  white-space: nowrap;
  font-size: calc(var(--text-sm) * var(--type-scale));
  border: 2px solid var(--sea);
  border-radius: var(--radius-round);
  background: var(--paper);
  text-align: center;
}
</style>
