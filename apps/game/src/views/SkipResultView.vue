<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { SKIP_PASS, SKIP_QUESTIONS, numberSegments, phrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import UiButton from '../components/UiButton.vue';

/**
 * Kết quả bài Thử vượt (engagement Yêu cầu 3, design §5): số câu đúng trên 12, đạt (≥ 10, cả vùng đã mở) hay chưa (mai thử lại,
 * từ sai vào lượt ôn). Bài đã ghi vào gói trước khi màn này hiện; nút "Bản đồ" / Back về đảo. Chỉ Chồi / Cây tới đây (không
 * cần đọc tên nút trước khi chuyển như Mầm).
 */
const props = defineProps<{ score: number }>();
const emit = defineEmits<{ done: [] }>();

const passed = props.score >= SKIP_PASS;

onMounted(() => {
  const verdict = passed ? [phrases.skipPassed] : [phrases.skipFailed, phrases.skipTomorrow];
  void speaker.say([
    viSegment(phrases.skipScoreBefore),
    ...numberSegments(props.score),
    viSegment(phrases.skipScoreAfter),
    ...verdict.map(viSegment),
  ]);
});
onBeforeUnmount(() => speaker.stop());
</script>

<template>
  <main class="skip-result" :class="{ passed }" data-testid="skip-result">
    <h1 tabindex="-1">
      <span aria-hidden="true">{{ passed ? '🚀' : '🌱' }}</span>
      {{ phrases.skipScoreBefore }} <span data-testid="skip-score">{{ score }}</span> / {{ SKIP_QUESTIONS }}
    </h1>
    <p class="verdict" role="status" data-testid="skip-verdict">
      {{ passed ? phrases.skipPassed : `${phrases.skipFailed} ${phrases.skipTomorrow}` }}
    </p>
    <UiButton variant="primary" big data-testid="skip-done" @click="emit('done')">
      <span aria-hidden="true">🗺️</span> {{ phrases.buttonMap }}
    </UiButton>
  </main>
</template>

<style scoped>
.skip-result {
  max-width: 640px;
  margin: 0 auto;
  padding: 24px 16px 32px;
  display: grid;
  gap: var(--space-5);
  justify-items: center;
  text-align: center;
}
h1 {
  margin: 0;
  font-size: clamp(1.4rem, 5vw, 2.2rem);
}
.verdict {
  margin: 0;
  max-width: 32ch;
  padding: var(--space-4);
  border-radius: var(--radius-card);
  border: 2px solid var(--edge);
  background: var(--paper);
  font-size: calc(var(--text-md) * var(--type-scale));
  font-weight: 700;
}
.passed .verdict {
  border-color: var(--success);
  background: var(--leaf-soft);
}
</style>
