<script setup lang="ts">
import { computed } from 'vue';
import { cardSegments, dayKey, deckOf, phrases, subjects, viSegment, wordOfDay } from '@study/content';
import EmojiIcon from './EmojiIcon.vue';
import { speaker } from '../audio';
import { now } from '../progress/clock';
import { activeDoc, progress } from '../progress/store';
import { settings } from '../settings';

/**
 * Thẻ "Từ của ngày" trên trang chủ (engagement Yêu cầu 2.1): một từ đã gặp của đảo mở gần nhất (`lastSubject`, như thẻ nhiệm
 * vụ), cùng một từ cả ngày trên mọi máy của hồ sơ. Chạm thì Tomo đọc thẻ kiến thức của từ.
 */
const today = dayKey(now());
const subject = computed(() => progress.lastSubject ?? subjects[0]!);
const deck = computed(() => deckOf(subject.value));
const item = computed(() => (activeDoc.value ? wordOfDay(activeDoc.value, subject.value, today) : null));

/** Nút chỉ hiện khi có từ. */
function hear(): void {
  void speaker.say([viSegment(phrases.wordOfDayTitle), ...cardSegments(deck.value, item.value!)]);
}
</script>

<template>
  <button
    v-if="item"
    type="button"
    class="word"
    data-testid="word-of-day"
    :aria-label="`Từ của ngày: ${item.term}, ${item.meaningVi}`"
    @click="hear"
  >
    <span class="emoji" aria-hidden="true"><EmojiIcon :char="item.emoji ?? '📅'" /></span>
    <span class="text">
      <span class="title">Từ của ngày</span>
      <span class="term" :lang="deck.termLang" data-testid="word-of-day-term">{{ item.term }}</span>
      <span v-if="settings.showVietnamese" class="meaning" data-testid="word-of-day-meaning">{{ item.meaningVi }}</span>
    </span>
    <span class="play" aria-hidden="true">🔊</span>
  </button>
</template>

<style scoped>
.word {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: var(--space-3);
  min-height: var(--touch);
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-card);
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 4px 0 var(--shadow);
}
.emoji {
  font-size: 2rem;
}
.text {
  display: grid;
}
.title {
  color: var(--ink-soft);
  font-size: 0.85rem;
}
.term {
  font-size: 1.3rem;
  font-weight: 700;
}
.meaning {
  color: var(--ink-soft);
}
.play {
  font-size: 1.3rem;
}
</style>
