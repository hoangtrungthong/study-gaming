<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import { levelItems, phrases, termSegment, viSegment, type Deck, type LearnItem, type Level } from '@study/content';
import AnswerTile from '../../components/AnswerTile.vue';
import EmojiIcon from '../../components/EmojiIcon.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import KnowledgeCard from '../../components/KnowledgeCard.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { MATCH_CONFIG } from '../ageConfig';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, type LevelResult } from '../result';
import { winLine, type WaveOptions } from '../wave';
import { MatchGame } from './MatchGame';

// `level`: màn đang chơi; không có (hoặc màn không có từ) thì dùng toàn bộ từ của đảo.
// `wave`: đợt của màn trùm (ít cặp hơn, Bóng Quên che hình: chữ ↔ nghĩa, B-2).
const props = defineProps<{ deck: Deck; level?: Level; wave?: WaveOptions }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

/** Đèn Pin loé sáng nghĩa đúng của từ đang chọn trong 1 giây (chốt 2026-11-18). */
const FLASH_MS = 1000;

const game = shallowRef(newGame());
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({
  selected: null as string | null,
  matched: [] as string[],
  flash: null as string | null,
});
const fb = useFeedback();
const lastMatched = ref<LearnItem | null>(null);
const finished = computed(() => view.matched.length === game.value.left.length);

/** Bóng Quên che hình; tắt tiếng Việt thì nghĩa chỉ còn hình nên vẫn hiện. */
const hidePictures = computed(() => props.wave?.noPictures === true && settings.showVietnamese);

let flashTimer: ReturnType<typeof setTimeout> | undefined;

function newGame() {
  const items = props.level ? levelItems(props.deck.subject, props.level) : [];
  return new MatchGame(
    items.length > 0 ? items : props.deck.items,
    props.wave?.rounds ?? MATCH_CONFIG[settings.ageGroup].pairs,
  );
}

function clearFlash() {
  clearTimeout(flashTimer);
  view.flash = null;
}

async function restart() {
  clearFlash();
  fb.clear();
  game.value = newGame();
  Object.assign(view, { selected: null, matched: [] });
  lastMatched.value = null;
  // Chờ thẻ cũ gỡ xong (nó gọi speaker.stop() khi gỡ) rồi mới đọc hướng dẫn.
  await nextTick();
  void speaker.say([viSegment(phrases.matchIntro)]);
}

function pickLeft(item: LearnItem) {
  clearFlash();
  game.value.selectLeft(item.id);
  view.selected = game.value.selected;
  // Chạm vào từ là nghe từ đó (trẻ chưa biết đọc vẫn chơi được).
  if (view.selected) void speaker.say([termSegment(props.deck, item)]);
}

const winTail = winLine(props.wave);

function pickRight(item: LearnItem) {
  const result = game.value.selectRight(item.id);
  if (result === 'match') {
    view.matched = [...game.value.matched];
    view.selected = null;
    fb.show(item.id, 'right');
    // Thẻ kiến thức tự đọc; ở cặp cuối, lời khen được đọc nối sau thẻ (prop tail).
    lastMatched.value = item;
    // Tắt tự đọc thì thẻ im lặng, nhưng lời khen cuối màn vẫn phải có. Chờ thẻ cũ gỡ xong
    // (nó gọi speaker.stop() khi gỡ) rồi mới đọc, như restart().
    if (game.value.done && !settings.autoRead && winTail.length > 0) void nextTick(() => speaker.say(winTail));
    if (game.value.done) finish();
  } else if (result === 'wrong') {
    fb.show(item.id, 'wrong');
    void speaker.say([viSegment(phrases.wrong)]);
  }
}

function hint() {
  // Nút chỉ bật khi đang chọn một từ bên trái.
  if (!useHint()) return;
  view.flash = game.value.hint();
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => (view.flash = null), FLASH_MS);
}

function finish() {
  clearFlash();
  const g = game.value;
  const result: LevelResult = {
    ...levelIdOf(props.level),
    game: 'match',
    stars: g.stars,
    firstTry: g.firstTry,
    wrong: g.wrong,
    usedHint: g.usedHint,
  };
  const hinted = g.hinted;
  if (hinted.length > 0) result.hinted = hinted;
  emit('finish', result);
}

onMounted(() => void speaker.say([viSegment(phrases.matchIntro)]));
onBeforeUnmount(() => {
  clearTimeout(flashTimer);
  speaker.stop();
});
</script>

<template>
  <div class="match">
    <GameHud title="Ghép Đôi" :progress="{ value: view.matched.length, max: game.left.length }" @exit="$emit('exit')">
      <template v-if="!finished" #hint>
        <HintButton data-testid="match-hint" :disabled="!view.selected" @use="hint" />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="game.stars"
      :message="`Bạn ghép đúng ${game.left.length} cặp, sai ${game.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <template v-else>
      <div class="board">
        <div class="column" aria-label="Từ cần ghép">
          <AnswerTile
            v-for="item in game.left"
            :key="item.id"
            class="tile term"
            :state="view.matched.includes(item.id) ? 'done' : view.selected === item.id ? 'selected' : null"
            :aria-pressed="view.selected === item.id"
            :disabled="view.matched.includes(item.id)"
            :data-testid="`left-${item.id}`"
            :lang="deck.termLang"
            @click="pickLeft(item)"
          >
            <span class="main">{{ item.term }}</span>
            <span v-if="item.reading" class="sub" lang="ja">{{ item.reading }}</span>
          </AnswerTile>
        </div>
        <div class="column" aria-label="Nghĩa">
          <AnswerTile
            v-for="item in game.right"
            :key="item.id"
            class="tile meaning"
            :feedback="fb.of(item.id)"
            :state="view.matched.includes(item.id) ? 'done' : view.flash === item.id ? 'hint' : null"
            :aria-describedby="view.flash === item.id ? 'match-flash-note' : undefined"
            :disabled="view.matched.includes(item.id)"
            :data-testid="`right-${item.id}`"
            @click="pickRight(item)"
          >
            <span v-if="!hidePictures" class="emoji" aria-hidden="true"><EmojiIcon :char="item.emoji" /></span>
            <span v-if="settings.showVietnamese" class="main">{{ item.meaningVi }}</span>
          </AnswerTile>
        </div>
        <span id="match-flash-note" class="sr-only">Đèn Pin: đây là nghĩa đúng</span>
      </div>
    </template>

    <KnowledgeCard
      v-if="lastMatched"
      :key="lastMatched.id"
      :deck="deck"
      :item="lastMatched"
      :tail="finished ? winTail : undefined"
    />
  </div>
</template>

<style scoped>
.match {
  display: grid;
  gap: 14px;
  padding: 12px 16px 24px;
  max-width: 880px;
  margin: 0 auto;
}
.board {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.column {
  display: grid;
  gap: 10px;
  align-content: start;
  --tile-min: 64px;
}
/* Ô ghép nằm ngang: hình cạnh chữ */
.tile {
  --tile-direction: row;
}
.term .main {
  font-weight: 700;
  font-size: 1.35rem;
}
.sub {
  color: var(--ink-soft);
  font-size: 0.95rem;
  width: 100%;
  text-align: center;
}
.emoji {
  font-size: 1.8rem;
}
</style>
