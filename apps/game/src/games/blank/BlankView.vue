<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import {
  chunkSegment,
  isLittle,
  levelSentences,
  phrases,
  sentenceSegments,
  translationSegment,
  viSegment,
  type Deck,
  type Level,
  type SpeechSegment,
} from '@study/content';
import AnswerTile from '../../components/AnswerTile.vue';
import EmojiIcon from '../../components/EmojiIcon.vue';
import FeedbackMark from '../../components/FeedbackMark.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { BLANK_CONFIG } from '../ageConfig';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, starsByMistakes, type LevelResult } from '../result';
import type { WaveOptions } from '../wave';
import { BlankGame, type BlankOption } from './BlankGame';

// `wave`: đợt của màn trùm (ít câu hơn, Bóng Quên che hình, B-2).
const props = defineProps<{ deck: Deck; level: Level; wave?: WaveOptions }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

const game = shallowRef(newGame());
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({ index: 0, disabled: [] as string[], solved: false });
const finished = ref(false);
const usedHint = ref(false);
const fb = useFeedback();
/**
 * Lượt đọc lại câu đúng. `speaker.say` cũng xong khi bị cắt (gỡ màn gọi `speaker.stop()`), nên sau khi chờ đọc phải kiểm
 * còn đúng lượt này không; gỡ màn thì tăng số để lượt đang chờ bỏ cuộc.
 */
let readBack = 0;
const round = computed(() => (finished.value ? undefined : game.value.rounds[view.index]));
/** Bóng Quên che hình minh hoạ câu; tắt tiếng Việt thì câu chỉ còn hình nên vẫn hiện. */
const hidePictures = computed(() => props.wave?.noPictures === true && settings.showVietnamese);
const stars = computed(() => starsByMistakes(game.value.mistakes, game.value.rounds.length, usedHint.value));

function newGame() {
  const config = BLANK_CONFIG[settings.ageGroup];
  const sized = props.wave ? { ...config, rounds: props.wave.rounds } : config;
  return new BlankGame(levelSentences(props.deck.subject, props.level), sized);
}

function sync() {
  const g = game.value;
  Object.assign(view, { index: g.index, disabled: [...g.disabled], solved: g.solved });
}

/**
 * Đề của câu: các khối đang hiện (bỏ chỗ trống, đọc riêng từng khối nên không lộ khối bị che) rồi nghĩa tiếng Việt. Ẩn tiếng
 * Việt thì `speaker` bỏ dòng dịch, chỉ còn các khối.
 */
function promptSegments(): SpeechSegment[] {
  const r = round.value;
  if (!r) return [];
  const parts = r.sentence.chunks.flatMap((_, i) => (i === r.blank ? [] : [chunkSegment(props.deck, r.sentence, i)]));
  return [...parts, translationSegment(r.sentence.textVi)];
}

function replay() {
  void speaker.say(promptSegments());
}

async function choose(option: BlankOption) {
  const result = game.value.choose(option.text);
  if (result === 'ignored') return;
  sync();
  fb.show(option.text, result === 'correct' ? 'right' : 'wrong');
  if (result === 'wrong') {
    void speaker.say([viSegment(phrases.wrong), ...promptSegments()]);
    return;
  }
  // Đúng: đọc lại cả câu rồi tự sang câu sau (như Xếp Câu).
  const token = ++readBack;
  await speaker.say(sentenceSegments(props.deck, round.value!.sentence));
  if (token !== readBack) return;
  if (game.value.done) return finish();
  fb.clear();
  game.value.next();
  sync();
  replay();
}

function hint() {
  if (!game.value.canEliminate || !useHint()) return;
  usedHint.value = true;
  game.value.eliminateWrong();
  sync();
}

function finish() {
  finished.value = true;
  const g = game.value;
  emit('finish', {
    ...levelIdOf(props.level),
    game: 'blank',
    stars: stars.value,
    firstTry: [...g.firstTry],
    wrong: [...g.wrong],
    usedHint: usedHint.value,
  });
  if (!props.wave) void speaker.say([viSegment(phrases.roundWin)]);
}

async function restart() {
  game.value = newGame();
  fb.clear();
  usedHint.value = false;
  finished.value = false;
  sync();
  // Chờ màn kết quả gỡ xong rồi mới đọc.
  await nextTick();
  void speaker.say([viSegment(phrases.blankIntro), ...promptSegments()]);
}

onMounted(() => {
  // Màn không có câu nào (dữ liệu thiếu): về lại, không ghi sao cho màn chưa chơi.
  if (game.value.rounds.length === 0) return emit('exit');
  void speaker.say([viSegment(phrases.blankIntro), ...promptSegments()]);
});
onBeforeUnmount(() => {
  readBack++;
  speaker.stop();
});
</script>

<template>
  <div class="blank" :class="{ little: isLittle(settings.ageGroup) }">
    <GameHud
      title="Điền Chỗ Trống"
      :progress="{ value: view.index + 1, fill: view.index, max: game.rounds.length }"
      :replay="round ? 'blank-replay' : undefined"
      :replay-disabled="view.solved"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <template v-if="round" #hint>
        <HintButton data-testid="blank-hint" :disabled="view.solved || !game.canEliminate" @use="hint" />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="stars"
      :message="`Bạn điền xong ${game.rounds.length} câu, sai ${game.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <div v-else-if="round" class="board">
      <div class="prompt">
        <span v-if="round.sentence.emoji && !hidePictures" class="emoji" aria-hidden="true"
          ><EmojiIcon :char="round.sentence.emoji"
        /></span>
        <p v-if="settings.showVietnamese" class="vi">{{ round.sentence.textVi }}</p>
      </div>

      <p class="sentence-line" :class="{ solved: view.solved, 'fb-bounce': view.solved }" aria-label="Câu cần điền">
        <template v-for="(chunk, i) in round.sentence.chunks" :key="`${view.index}-${i}`">
          <span
            v-if="i === round.blank"
            class="chunk gap"
            :class="{ filled: view.solved }"
            data-testid="blank-gap"
            :aria-label="view.solved ? undefined : 'Chỗ trống'"
          >
            <template v-if="view.solved">
              <span class="main" :lang="deck.termLang">{{ chunk }}</span>
              <span v-if="round.sentence.readings?.[i]" class="sub" lang="ja">{{ round.sentence.readings[i] }}</span>
            </template>
          </span>
          <span v-else class="chunk">
            <span class="main" :lang="deck.termLang">{{ chunk }}</span>
            <span v-if="round.sentence.readings?.[i]" class="sub" lang="ja">{{ round.sentence.readings[i] }}</span>
          </span>
        </template>
        <FeedbackMark :kind="view.solved ? 'right' : null" />
      </p>

      <div class="options" aria-label="Lựa chọn">
        <AnswerTile
          v-for="(option, i) in round.options"
          :key="`${view.index}-${option.text}`"
          class="option"
          :feedback="fb.of(option.text)"
          :state="
            view.disabled.includes(option.text) ? 'out' : view.solved && option.text === game.answer ? 'right' : null
          "
          :disabled="view.solved || view.disabled.includes(option.text)"
          :data-testid="`blank-option-${i}`"
          @click="choose(option)"
        >
          <span class="main" :lang="deck.termLang">{{ option.text }}</span>
          <span v-if="option.reading" class="sub" lang="ja">{{ option.reading }}</span>
        </AnswerTile>
      </div>
    </div>
  </div>
</template>

<style scoped>
.blank {
  display: grid;
  gap: 14px;
  padding: 12px 16px 24px;
  max-width: 880px;
  margin: 0 auto;
}
.board {
  display: grid;
  gap: 18px;
}
.prompt {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
  text-align: center;
}
.emoji {
  font-size: 2.6rem;
}
.vi {
  margin: 0;
  font-size: 1.2rem;
  color: var(--ink-soft);
}
.sentence-line {
  position: relative;
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border-radius: 18px;
  background: var(--sea-50);
  border: 2px dashed var(--sea-200);
}
.sentence-line.solved {
  background: var(--leaf-soft);
  border-color: var(--success);
}
.chunk {
  min-width: 56px;
  min-height: 56px;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 6px 10px;
  font-size: 1.2rem;
}
.chunk.gap {
  min-width: 88px;
  border-radius: 14px;
  border: 2px dashed var(--sea);
  background: var(--paper);
}
.chunk.gap.filled {
  border-style: solid;
  border-color: var(--success);
}
.main {
  font-weight: 700;
}
.sub {
  color: var(--ink-soft);
  font-size: 0.85rem;
}
.options {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  --tile-min: 72px;
}
.little .options {
  --tile-min: 96px;
}
</style>
