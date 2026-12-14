<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import {
  DIALOGUE_SPEAKERS,
  dialogueChoiceSegments,
  dialogueLineSegments,
  isLittle,
  levelDialogues,
  phrases,
  viSegment,
  type Deck,
  type Level,
} from '@study/content';
import AnswerTile from '../../components/AnswerTile.vue';
import EmojiIcon from '../../components/EmojiIcon.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import TomoBubble from '../../components/TomoBubble.vue';
import UiButton from '../../components/UiButton.vue';
import UiCard from '../../components/UiCard.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { DIALOG_CONFIG } from '../ageConfig';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, starsByMistakes, type LevelResult } from '../result';
import { DialogGame } from './DialogGame';

const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

// File lời thoại còn `draft` thì rỗng (trừ bản xem trước): màn báo chưa có lời thoại
const dialogues = levelDialogues(props.deck.subject, props.level);
const config = computed(() => DIALOG_CONFIG[settings.ageGroup]);
const game = shallowRef(newGame());
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({ index: 0, disabled: [] as number[], solved: false });
const finished = ref(false);
const usedHint = ref(false);
const fb = useFeedback();
const stars = computed(() => starsByMistakes(game.value.mistakes, game.value.rounds.length, usedHint.value));
const round = computed(() => game.value.rounds[view.index]);
const who = computed(() => (round.value ? DIALOGUE_SPEAKERS[round.value.dialogue.speaker] : undefined));
const answer = computed(() => round.value?.choices[round.value.answer]);

/** Mầm chọn bằng hình (design §4.2); câu đáp là chữ ngôn ngữ đang học nên công tắc tiếng Việt không đổi cách hiện. */
const showText = computed(() => config.value.mode !== 'picture');
const showEmoji = computed(() => config.value.mode !== 'text');

function newGame() {
  return new DialogGame(dialogues, DIALOG_CONFIG[settings.ageGroup]);
}

function sync() {
  Object.assign(view, { index: game.value.index, disabled: [...game.value.disabled], solved: game.value.solved });
}

const line = () => dialogueLineSegments(props.deck, round.value!.dialogue);

function replay() {
  void speaker.say(line());
}

function choose(i: number) {
  const result = game.value.choose(i);
  sync();
  if (result === 'correct') {
    fb.show(String(i), 'right');
    // Đúng: đọc lại câu đáp (như người chơi vừa nói) kèm dòng dịch
    void speaker.say([viSegment(phrases.correct), ...dialogueChoiceSegments(props.deck, answer.value!)]);
  } else if (result === 'wrong') {
    fb.show(String(i), 'wrong');
    void speaker.say([viSegment(phrases.wrong), ...line()]);
  }
}

function hint() {
  if (!game.value.canEliminate || !useHint()) return;
  usedHint.value = true;
  game.value.eliminateWrong();
  sync();
}

async function next() {
  if (game.value.done) return finish();
  fb.clear();
  game.value.next();
  sync();
  // Chờ lượt cũ gỡ xong rồi mới đọc lời của lượt mới.
  await nextTick();
  replay();
}

async function finish() {
  finished.value = true;
  const g = game.value;
  emit('finish', {
    ...levelIdOf(props.level),
    game: 'dialog',
    stars: stars.value,
    firstTry: [...g.firstTry],
    wrong: [...g.wrong],
    usedHint: usedHint.value,
  });
  await nextTick();
  void speaker.say([viSegment(phrases.roundWin)]);
}

function start() {
  void speaker.say([viSegment(phrases.dialogIntro), ...line()]);
}

async function restart() {
  game.value = newGame();
  fb.clear();
  usedHint.value = false;
  finished.value = false;
  sync();
  await nextTick();
  start();
}

/** Trạng thái lâu dài của câu đáp: bị loại, hoặc là câu đúng đã chọn. */
function stateOf(i: number): 'out' | 'right' | null {
  if (view.disabled.includes(i)) return 'out';
  return view.solved && i === round.value!.answer ? 'right' : null;
}

onMounted(() => {
  if (round.value) start();
});
onBeforeUnmount(() => speaker.stop());
</script>

<template>
  <div class="dialog" :class="[`age-${settings.ageGroup}`, { little: isLittle(settings.ageGroup) }]">
    <GameHud
      title="Ai Nói Gì"
      :progress="{ value: view.index + 1, fill: view.index, max: game.rounds.length }"
      :replay="finished || !round ? undefined : 'dialog-replay'"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <template v-if="!finished && round" #hint>
        <HintButton data-testid="dialog-hint" :disabled="view.solved || !game.canEliminate" @use="hint" />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="stars"
      :message="`Bạn trả lời ${game.rounds.length} câu, chọn nhầm ${game.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <!-- File lời thoại còn bản nháp (người chơi thường) hoặc màn không có lời thoại -->
    <TomoBubble v-else-if="!round" text="Màn này chưa có lời thoại." data-testid="dialog-empty" />

    <template v-else>
      <UiCard :key="view.index" tag="div" class="said" data-testid="dialog-line">
        <p class="who">
          <span class="face" aria-hidden="true"><EmojiIcon :char="who?.emoji ?? '💬'" /></span>
          <span class="name" data-testid="dialog-speaker">{{ who?.nameVi ?? round.dialogue.speaker }}</span>
        </p>
        <p class="line" :lang="deck.termLang">{{ round.dialogue.line }}</p>
        <p v-if="round.dialogue.reading" class="reading" lang="ja">{{ round.dialogue.reading }}</p>
        <p v-if="settings.showVietnamese" class="vi" data-testid="dialog-line-vi">{{ round.dialogue.lineVi }}</p>
      </UiCard>

      <div class="choices" :class="`mode-${config.mode}`" aria-label="Câu trả lời">
        <AnswerTile
          v-for="(choice, i) in round.choices"
          :key="`${view.index}-${i}`"
          class="choice"
          :feedback="fb.of(String(i))"
          :state="stateOf(i)"
          :disabled="view.solved || view.disabled.includes(i)"
          :aria-label="showText ? undefined : `Hình ${i + 1}: ${choice.textVi}`"
          :data-testid="`dialog-choice-${i}`"
          @click="choose(i)"
        >
          <span v-if="showEmoji" class="emoji" aria-hidden="true"><EmojiIcon :char="choice.emoji" /></span>
          <span v-if="showText" class="text" :lang="deck.termLang">{{ choice.text }}</span>
          <span v-if="showText && choice.reading" class="reading" lang="ja">{{ choice.reading }}</span>
        </AnswerTile>
      </div>

      <template v-if="view.solved">
        <p class="reply" data-testid="dialog-reply" aria-live="polite">
          <span :lang="deck.termLang">{{ answer!.text }}</span>
          <span v-if="settings.showVietnamese" class="vi">{{ answer!.textVi }}</span>
        </p>
        <UiButton variant="primary" class="next" data-testid="dialog-next" @click="next">Tiếp →</UiButton>
      </template>
    </template>
  </div>
</template>

<style scoped>
.dialog {
  display: grid;
  gap: 14px;
  padding: 12px 16px 24px;
  max-width: 880px;
  margin: 0 auto;
}
.said p {
  margin: 0;
}
.who {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.face {
  font-size: calc(var(--text-xl) * var(--type-scale));
}
.name {
  font-weight: 700;
  color: var(--ink-soft);
}
.line {
  font-family: var(--font-display);
  font-size: calc(var(--text-xl) * var(--type-scale));
  font-weight: 700;
}
.reading {
  color: var(--ink-soft);
  font-size: calc(var(--text-sm) * var(--type-scale));
}
.vi {
  color: var(--ink-soft);
}
.choices {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
  --tile-min: 72px;
}
.mode-picture {
  grid-template-columns: repeat(2, 1fr);
  --tile-min: 120px;
}
.emoji {
  font-size: 2.2rem;
}
.mode-picture .emoji {
  font-size: 3.6rem;
}
.text {
  font-weight: 600;
}
.reply {
  margin: 0;
  display: grid;
  gap: var(--space-1);
  justify-items: center;
  text-align: center;
  font-weight: 700;
}
.next {
  justify-self: center;
}
</style>
