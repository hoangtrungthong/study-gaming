<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import {
  isLittle,
  levelItems,
  phrases,
  termSegment,
  TOPICS,
  translationSegment,
  viSegment,
  type Deck,
  type LearnItem,
  type Level,
  type SpeechSegment,
  type Topic,
} from '@study/content';
import AnswerTile from '../../components/AnswerTile.vue';
import EmojiIcon from '../../components/EmojiIcon.vue';
import FeedbackMark from '../../components/FeedbackMark.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { SORT_CONFIG } from '../ageConfig';
import { useDrag } from '../drag';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, starsByMistakes, type LevelResult } from '../result';
import { SortGame } from './SortGame';

const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

/**
 * Hình trên giỏ (đề xuất) để trẻ chưa đọc được tên nhóm vẫn nhận ra giỏ; chạm giỏ khi chưa cầm thẻ thì Tomo đọc tên. Nhóm
 * không có hình thì giỏ chỉ có chữ.
 */
const BIN_ICONS: Partial<Record<Topic, string>> = {
  hardware: '🖥️',
  software: '💿',
  coding: '💻',
  network: '🌐',
  data: '📁',
  safety: '🔒',
};

const config = computed(() => SORT_CONFIG[settings.ageGroup]);
const game = shallowRef(newGame());
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({ placed: [] as string[], hintBin: null as Topic | null });
const selected = ref<string | null>(null);
const finished = ref(false);
const usedHint = ref(false);
const fb = useFeedback();
const stars = computed(() => starsByMistakes(game.value.mistakes, game.value.cards.length, usedHint.value));
const left = computed(() => game.value.cards.filter((c) => !view.placed.includes(c.id)));
/** Nghĩa tiếng Việt trên thẻ là dòng dịch: ẩn tiếng Việt thì chỉ còn hình và từ. */
const showMeaning = computed(() => config.value.picture && settings.showVietnamese);

function newGame() {
  return new SortGame(levelItems(props.deck.subject, props.level), SORT_CONFIG[settings.ageGroup]);
}

function sync() {
  view.placed = [...game.value.placed];
}

const binName = (bin: Topic) => TOPICS[bin];
const binSegments = (): SpeechSegment[] => game.value.bins.map((b) => viSegment(binName(b)));
const cardSegments = (card: LearnItem): SpeechSegment[] => [
  termSegment(props.deck, card),
  translationSegment(card.meaningVi),
];
const cardOf = (id: string) => game.value.cards.find((c) => c.id === id)!;
/** Thẻ đã nằm trong giỏ, theo thứ tự thả. */
const binCards = (bin: Topic) => view.placed.map(cardOf).filter((c) => c.topic === bin);

function replay() {
  void speaker.say(binSegments());
}

/** Chọn / bỏ chọn thẻ; chọn thì nghe thẻ (trẻ chưa biết đọc vẫn chơi được). */
function selectCard(id: string) {
  if (finished.value) return;
  selected.value = selected.value === id ? null : id;
  // Giỏ Đèn Pin chỉ là của thẻ vừa được chỉ: đổi thẻ thì tắt.
  view.hintBin = null;
  if (selected.value !== null) void speaker.say(cardSegments(cardOf(id)));
}

/** Chạm giỏ: đang cầm thẻ thì thả vào giỏ, chưa cầm thì nghe tên giỏ. */
function tapBin(bin: Topic) {
  if (finished.value) return;
  if (selected.value === null) void speaker.say([viSegment(binName(bin))]);
  else place(selected.value, bin);
}

function place(id: string, bin: string) {
  const result = game.value.drop(id, bin);
  if (result === 'ignored') return;
  const card = cardOf(id);
  if (result === 'wrong') {
    // Thẻ ở lại khay, vẫn đang chọn để thử giỏ khác ngay.
    selected.value = id;
    fb.show(`card-${id}`, 'wrong');
    void speaker.say([viSegment(phrases.sortWrong), termSegment(props.deck, card)]);
    return;
  }
  selected.value = null;
  view.hintBin = null;
  fb.show(`bin-${bin}`, 'right');
  sync();
  if (game.value.done) return finish();
  // Đúng: nghe lại từ và tên giỏ để nhớ từ này thuộc nhóm nào.
  void speaker.say([termSegment(props.deck, card), viSegment(binName(card.topic!))]);
}

const { dragging, start } = useDrag<string>({
  onDrop(id, target) {
    if (!finished.value && target.startsWith('bin-')) place(id, target.slice('bin-'.length));
  },
  onTap: selectCard,
});

function onCardDown(event: PointerEvent, id: string) {
  if (!finished.value) start(event, id);
}

// Chạm bằng ngón tay / chuột đã do useDrag (onTap) xử lý; `click` chỉ còn cho bàn phím (detail = 0).
function onCardClick(event: MouseEvent, id: string) {
  if (event.detail === 0) selectCard(id);
}

function hint() {
  const id = selected.value ?? left.value[0]?.id;
  if (finished.value || id === undefined || !useHint()) return;
  usedHint.value = true;
  selected.value = id;
  view.hintBin = game.value.hint(id);
}

function finish() {
  finished.value = true;
  const g = game.value;
  const result: LevelResult = {
    ...levelIdOf(props.level),
    game: 'sort',
    stars: stars.value,
    firstTry: [...g.firstTry],
    wrong: [...g.wrong],
    usedHint: usedHint.value,
  };
  // Như Ghép Đôi: chỉ ghi khi có thẻ đúng nhờ Đèn Pin
  if (g.hinted.length > 0) result.hinted = [...g.hinted];
  emit('finish', result);
  void speaker.say([viSegment(phrases.roundWin)]);
}

async function restart() {
  game.value = newGame();
  fb.clear();
  selected.value = null;
  view.hintBin = null;
  usedHint.value = false;
  finished.value = false;
  sync();
  // Chờ màn kết quả gỡ xong rồi mới đọc.
  await nextTick();
  void speaker.say([viSegment(phrases.sortIntro), ...binSegments()]);
}

onMounted(() => {
  // Màn không đủ nhóm chủ đề (dữ liệu thiếu `topic`): về lại, không ghi sao cho màn chưa chơi.
  if (game.value.cards.length === 0) return emit('exit');
  void speaker.say([viSegment(phrases.sortIntro), ...binSegments()]);
});
onBeforeUnmount(() => speaker.stop());
</script>

<template>
  <div class="sort" :class="{ little: isLittle(settings.ageGroup) }">
    <GameHud
      title="Dọn Kho Của Byte"
      :progress="{ value: view.placed.length, max: game.cards.length }"
      :replay="finished ? undefined : 'sort-replay'"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <template v-if="!finished" #hint>
        <HintButton data-testid="sort-hint" :disabled="view.hintBin !== null" @use="hint" />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="stars"
      :message="`Bạn xếp xong ${game.cards.length} thẻ, sai ${game.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <div v-else class="board">
      <div class="bins" :style="{ '--bins': game.bins.length }" aria-label="Các giỏ">
        <AnswerTile
          v-for="bin in game.bins"
          :key="bin"
          class="bin"
          :feedback="fb.of(`bin-${bin}`)"
          :state="view.hintBin === bin ? 'hint' : null"
          :data-drop="`bin-${bin}`"
          :data-testid="`sort-bin-${bin}`"
          :aria-label="`Giỏ ${binName(bin)}`"
          @click="tapBin(bin)"
        >
          <span v-if="BIN_ICONS[bin]" class="bin-icon"><EmojiIcon :char="BIN_ICONS[bin]!" /></span>
          <span class="bin-name">{{ binName(bin) }}</span>
          <span class="bin-cards" aria-hidden="true">
            <span v-for="card in binCards(bin)" :key="card.id" class="chip">
              <EmojiIcon v-if="config.picture" :char="card.emoji" />
              <span v-else :lang="deck.termLang">{{ card.term }}</span>
            </span>
          </span>
        </AnswerTile>
      </div>

      <div class="tray" aria-label="Khay thẻ">
        <button
          v-for="card in left"
          :key="card.id"
          type="button"
          class="card"
          :class="[{ selected: selected === card.id }, fb.classOf(`card-${card.id}`)]"
          :aria-pressed="selected === card.id"
          :data-testid="`sort-card-${card.id}`"
          @pointerdown="onCardDown($event, card.id)"
          @click="onCardClick($event, card.id)"
        >
          <span v-if="config.picture" class="emoji"><EmojiIcon :char="card.emoji" /></span>
          <span class="term" :lang="deck.termLang">{{ card.term }}</span>
          <span v-if="showMeaning" class="meaning">{{ card.meaningVi }}</span>
          <FeedbackMark :kind="fb.of(`card-${card.id}`)" />
        </button>
      </div>
    </div>

    <div
      v-if="dragging"
      class="card floating"
      aria-hidden="true"
      :style="{ left: `${dragging.x}px`, top: `${dragging.y}px` }"
    >
      <span v-if="config.picture" class="emoji"><EmojiIcon :char="cardOf(dragging.payload).emoji" /></span>
      <span class="term" :lang="deck.termLang">{{ cardOf(dragging.payload).term }}</span>
    </div>
  </div>
</template>

<style scoped>
.sort {
  display: grid;
  gap: var(--space-3);
  padding: 12px 16px 24px;
  max-width: 880px;
  margin: 0 auto;
}
.board {
  display: grid;
  gap: 18px;
}
.bins {
  display: grid;
  grid-template-columns: repeat(var(--bins, 2), minmax(0, 1fr));
  gap: var(--space-3);
  --tile-min: 132px;
}
.bin {
  justify-content: flex-start;
}
.bin-icon {
  font-size: 2.2rem;
}
.little .bin-icon {
  font-size: 2.8rem;
}
.bin-name {
  font-weight: 700;
}
.bin-cards {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
  min-height: 1.6rem;
}
.chip {
  font-size: 1.1rem;
  padding: 0 6px;
  border-radius: 8px;
  background: var(--sea-50);
}
.tray {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  padding: 12px;
  min-height: 96px;
  border-radius: 18px;
  background: var(--sea-50);
  border: 2px dashed var(--sea-200);
}
.card {
  position: relative;
  min-width: 96px;
  min-height: var(--touch);
  border-radius: 14px;
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  box-shadow: 0 4px 0 var(--edge);
  font: inherit;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 6px 12px;
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.card.selected {
  border-color: var(--sea);
  background: var(--sea-50);
  box-shadow: 0 4px 0 var(--sea);
}
.card.floating {
  position: fixed;
  transform: translate(-50%, -50%);
  pointer-events: none;
  z-index: 10;
  opacity: 0.9;
}
.emoji {
  font-size: 1.8rem;
}
.little .emoji {
  font-size: 2.4rem;
}
.term {
  font-weight: 700;
  font-size: 1.15rem;
}
.meaning {
  color: var(--ink-soft);
  font-size: 0.9rem;
}
</style>
