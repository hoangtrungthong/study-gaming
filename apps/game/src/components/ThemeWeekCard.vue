<script setup lang="ts">
import { computed } from 'vue';
import { TOPICS, dayKey, phrases, subjects, themeWeek, viSegment, type Level, type Subject } from '@study/content';
import { speaker } from '../audio';
import { now } from '../progress/clock';
import { activeDoc, progress } from '../progress/store';

/**
 * Thử thách tuần trên trang chủ (engagement Yêu cầu 2.3): chủ đề của tuần ở đảo mở gần nhất, chạm thì chơi lượt 10 từ;
 * xong rồi thì Tomo nhắc thứ Hai có chủ đề mới. Chưa đủ từ đã gặp ở chủ đề nào thì không hiện.
 */
const emit = defineEmits<{ play: [subject: Subject, level: Level] }>();

const today = dayKey(now());
const subject = computed(() => progress.lastSubject ?? subjects[0]!);
const theme = computed(() => (activeDoc.value ? themeWeek(activeDoc.value, subject.value, today) : null));

function open(): void {
  const t = theme.value!;
  if (t.done) void speaker.say([viSegment(phrases.themeWeekDone)]);
  else emit('play', subject.value, t.level);
}
</script>

<template>
  <button
    v-if="theme"
    type="button"
    class="theme"
    :class="{ done: theme.done }"
    data-testid="theme-week"
    :aria-label="`Thử thách tuần: ${TOPICS[theme.topic]}${theme.done ? ', đã xong' : ''}`"
    @click="open"
  >
    <span class="icon" aria-hidden="true">{{ theme.done ? '✅' : '🏆' }}</span>
    <span class="text">
      <span class="title">Thử thách tuần</span>
      <span class="topic" data-testid="theme-week-topic">{{ TOPICS[theme.topic] }}</span>
    </span>
  </button>
</template>

<style scoped>
.theme {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: var(--space-3);
  min-height: var(--touch);
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-card);
  border: 2px solid var(--star-edge);
  background: var(--sun-soft);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 4px 0 var(--shadow);
}
.theme.done {
  border-color: var(--edge);
  background: var(--paper);
}
.icon {
  font-size: 1.8rem;
}
.text {
  display: grid;
}
.title {
  color: var(--ink-soft);
  font-size: 0.85rem;
}
.topic {
  font-size: 1.2rem;
  font-weight: 700;
}
</style>
