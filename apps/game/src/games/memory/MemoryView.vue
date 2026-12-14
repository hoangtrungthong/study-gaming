<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, shallowRef } from 'vue';
import {
  isLittle,
  levelItems,
  phrases,
  termSegment,
  translationSegment,
  viSegment,
  type Deck,
  type Level,
  type SpeechSegment,
} from '@study/content';
import FeedbackMark from '../../components/FeedbackMark.vue';
import EmojiIcon from '../../components/EmojiIcon.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { MEMORY_CONFIG } from '../ageConfig';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, type LevelResult } from '../result';
import { winLine, type WaveOptions } from '../wave';
import { MemoryGame, type MemoryCard } from './MemoryGame';

// `wave`: đợt của màn trùm (ít cặp hơn, Bóng Quên che hình: thẻ nghĩa chỉ còn chữ, B-2).
const props = defineProps<{ deck: Deck; level: Level; wave?: WaveOptions }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

/** Đèn Pin soi sáng một cặp trong 1 giây (chốt 2026-11-18). */
const PEEK_MS = 1000;

const game = shallowRef(newGame());
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({ faceUp: [] as number[], matched: [] as string[], peek: [] as number[], usedHint: false });
const finished = computed(() => view.matched.length === game.value.pairs);
const fb = useFeedback();
// Lưới tối đa 4×4 (CC-15); 6 thẻ của nhóm Mầm xếp 3 cột cho thẻ to hơn.
const columns = computed(() => (game.value.cards.length <= 6 ? 3 : 4));

/** Bóng Quên che hình; tắt tiếng Việt thì thẻ nghĩa chỉ còn hình nên vẫn hiện. */
const hidePictures = computed(() => props.wave?.noPictures === true && settings.showVietnamese);

let flipTimer: ReturnType<typeof setTimeout> | undefined;
let peekTimer: ReturnType<typeof setTimeout> | undefined;

function newGame() {
  const pairs = props.wave?.rounds ?? MEMORY_CONFIG[settings.ageGroup].pairs;
  return new MemoryGame(levelItems(props.deck.subject, props.level), pairs);
}

function clearTimers() {
  clearTimeout(flipTimer);
  clearTimeout(peekTimer);
}

function sync() {
  view.faceUp = [...game.value.faceUp];
  view.matched = [...game.value.matched];
}

function restart() {
  clearTimers();
  fb.clear();
  game.value = newGame();
  Object.assign(view, { faceUp: [], matched: [], peek: [], usedHint: false });
  void speaker.say([viSegment(phrases.memoryIntro)]);
}

const isShown = (idx: number) =>
  view.faceUp.includes(idx) || view.peek.includes(idx) || view.matched.includes(game.value.cards[idx]!.item.id);

function cardSegment(card: MemoryCard): SpeechSegment {
  return card.face === 'term' ? termSegment(props.deck, card.item) : translationSegment(card.item.meaningVi);
}

function label(card: MemoryCard, idx: number): string {
  if (!isShown(idx)) return `Thẻ úp số ${idx + 1}`;
  if (card.face === 'term') return card.item.term;
  return settings.showVietnamese ? card.item.meaningVi : card.item.emoji;
}

/** Đánh dấu đúng / sai trên hai thẻ vừa lật (thẻ trước đó đang ngửa và thẻ vừa chạm). */
function markPair(idx: number, kind: 'right' | 'wrong', other: number | undefined) {
  for (const i of [other, idx]) if (i !== undefined) fb.show(String(i), kind);
}

function flip(idx: number) {
  const card = game.value.cards[idx]!;
  // Thẻ đang ngửa chờ ghép cặp (trước lần lật này)
  const other = game.value.faceUp[0];
  const result = game.value.flip(idx);
  if (result === 'ignored') return;
  sync();
  if (result === 'match') markPair(idx, 'right', other);
  else if (result !== 'first') markPair(idx, 'wrong', other);
  if (result === 'first') {
    void speaker.say([cardSegment(card)]);
  } else if (result === 'match') {
    const tail = game.value.done ? winLine(props.wave) : [];
    void speaker.say([termSegment(props.deck, card.item), translationSegment(card.item.meaningVi), ...tail]);
    if (game.value.done) finish();
  } else {
    void speaker.say([cardSegment(card), viSegment(phrases.wrong)]);
    flipTimer = setTimeout(() => {
      game.value.hideMismatch();
      sync();
    }, MEMORY_CONFIG[settings.ageGroup].flipBackMs);
  }
}

function hint() {
  if (!useHint()) return;
  view.usedHint = true;
  // Ván chưa xong thì luôn còn cặp chưa ghép (nút bị ẩn khi đã xong).
  view.peek = game.value.revealPair()!;
  clearTimeout(peekTimer);
  peekTimer = setTimeout(() => (view.peek = []), PEEK_MS);
}

function finish() {
  clearTimeout(peekTimer);
  view.peek = [];
  const g = game.value;
  emit('finish', {
    ...levelIdOf(props.level),
    game: 'memory',
    stars: g.stars(view.usedHint),
    firstTry: g.firstTry,
    wrong: g.wrong,
    usedHint: view.usedHint,
  });
}

onMounted(() => void speaker.say([viSegment(phrases.memoryIntro)]));
onBeforeUnmount(() => {
  clearTimers();
  speaker.stop();
});
</script>

<template>
  <div class="memory" :class="[settings.ageGroup, { little: isLittle(settings.ageGroup) }]">
    <GameHud title="Lật Thẻ Nhớ" :progress="{ value: view.matched.length, max: game.pairs }" @exit="$emit('exit')">
      <template v-if="!finished" #hint>
        <HintButton data-testid="memory-hint" :disabled="view.peek.length > 0" @use="hint" />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="game.stars(view.usedHint)"
      :message="`Bạn ghép đủ ${game.pairs} cặp, lật sai ${game.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <template v-else>
      <div class="grid" :style="{ gridTemplateColumns: `repeat(${columns}, 1fr)` }" aria-label="Các thẻ">
        <button
          v-for="(card, idx) in game.cards"
          :key="idx"
          type="button"
          class="card"
          :class="[
            {
              up: isShown(idx),
              done: view.matched.includes(card.item.id),
              peek: view.peek.includes(idx),
            },
            fb.classOf(String(idx)),
          ]"
          :aria-label="label(card, idx)"
          :disabled="view.matched.includes(card.item.id)"
          :data-testid="`memory-card-${idx}`"
          @click="flip(idx)"
        >
          <span class="inner">
            <span class="side back-side" aria-hidden="true">?</span>
            <span class="side front-side" aria-hidden="true">
              <template v-if="card.face === 'term'">
                <span class="term" :lang="deck.termLang">{{ card.item.term }}</span>
                <span v-if="card.item.reading" class="sub" lang="ja">{{ card.item.reading }}</span>
              </template>
              <template v-else>
                <span v-if="!hidePictures" class="emoji"><EmojiIcon :char="card.item.emoji" /></span>
                <span v-if="settings.showVietnamese" class="meaning">{{ card.item.meaningVi }}</span>
              </template>
            </span>
          </span>
          <FeedbackMark :kind="fb.of(String(idx))" />
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.memory {
  display: grid;
  gap: 14px;
  padding: 12px 16px 24px;
  max-width: 640px;
  margin: 0 auto;
}
.grid {
  display: grid;
  gap: 10px;
}
.card {
  position: relative;
  border-radius: 14px;
  aspect-ratio: 3 / 4;
  min-height: 72px;
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  cursor: pointer;
  perspective: 600px;
}
.inner {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  transition: transform 0.35s ease;
  transform-style: preserve-3d;
}
.card.up .inner {
  transform: rotateY(180deg);
}
.side {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 6px;
  border-radius: 14px;
  border: 2px solid var(--edge);
  box-shadow: 0 4px 0 var(--edge);
  backface-visibility: hidden;
  overflow-wrap: anywhere;
  text-align: center;
}
.back-side {
  background: var(--sea);
  color: var(--on-color);
  font-size: 1.8rem;
  font-weight: 700;
}
.front-side {
  background: var(--paper);
  transform: rotateY(180deg);
}
.card.peek .front-side {
  background: var(--sun-soft);
  border-color: var(--sun);
}
.card.done {
  cursor: default;
}
.card.done .front-side {
  background: var(--leaf-soft);
  border-color: var(--success);
  box-shadow: none;
}
.term {
  font-weight: 700;
  font-size: 1.1rem;
}
.sub {
  color: var(--ink-soft);
  font-size: 0.85rem;
}
.emoji {
  font-size: 1.8rem;
}
.meaning {
  font-size: 0.95rem;
}
.little .term {
  font-size: 1.35rem;
}
.little .emoji {
  font-size: 2.2rem;
}
.little .meaning {
  font-size: 1.1rem;
}
@media (prefers-reduced-motion: reduce) {
  .inner {
    transition: none;
  }
}
</style>
