<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import {
  isLittle,
  levelItems,
  phrases,
  termSegment,
  translationSegment,
  viSegment,
  type Deck,
  type Level,
} from '@study/content';
import AnswerTile from '../../components/AnswerTile.vue';
import EmojiIcon from '../../components/EmojiIcon.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import KnowledgeCard from '../../components/KnowledgeCard.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import UiButton from '../../components/UiButton.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { prefersReducedMotion } from '../../theme/motion';
import { TRUEFALSE_CONFIG } from '../ageConfig';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, starsByMistakes, type LevelResult } from '../result';
import type { WaveOptions } from '../wave';
import { swipeSide, useSwipe } from './swipe';
import { TrueFalseGame } from './TrueFalseGame';

// `wave`: đợt của màn trùm (ít câu hơn, Bóng Quên che hình: chỉ chữ, B-2).
// `rounds`: số câu cố định thay cho số của nhóm tuổi (bài Thử vượt: mỗi phần 4 câu, engagement design §5).
const props = defineProps<{ deck: Deck; level: Level; wave?: WaveOptions; rounds?: number }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

const config = computed(() => TRUEFALSE_CONFIG[settings.ageGroup]);
const mode = computed(() => (props.wave?.noPictures ? 'text' : config.value.mode));
const game = shallowRef(newGame());
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({ index: 0, solved: false, ruledOut: null as boolean | null, revealed: false });
const finished = ref(false);
const usedHint = ref(false);
const fb = useFeedback();
const stars = computed(() => starsByMistakes(game.value.mistakes, game.value.rounds.length, usedHint.value));
const round = computed(() => game.value.rounds[view.index]!);

/** Như Nghe Chọn: nghĩa tiếng Việt là dòng dịch nên ẩn tiếng Việt thì chỉ còn hình. */
const showText = computed(() => mode.value !== 'picture' && settings.showVietnamese);
const showEmoji = computed(() => mode.value !== 'text' || !showText.value);

function newGame() {
  const pool = levelItems(props.deck.subject, props.level);
  // Màn mà mọi từ cùng nghĩa / cùng hình thì không ghép được câu sai: lấy nghĩa sai từ cả đảo.
  const rounds = props.wave?.rounds ?? props.rounds ?? TRUEFALSE_CONFIG[settings.ageGroup].rounds;
  return new TrueFalseGame(pool, rounds, Math.random, props.deck.items);
}

function sync() {
  const g = game.value;
  Object.assign(view, { index: g.index, solved: g.solved, ruledOut: g.ruledOut, revealed: g.revealed });
}

/** Câu Tomo đọc: từ đang học rồi nghĩa được ghép (dòng dịch: tắt tiếng Việt thì chỉ nghe từ, nhìn hình). */
const statement = () => [termSegment(props.deck, round.value.item), translationSegment(round.value.claim.meaningVi)];

function replay() {
  void speaker.say(statement());
}

const keyOf = (said: boolean) => (said ? 'true' : 'false');

function choose(said: boolean) {
  const result = game.value.answer(said);
  if (result === 'ignored') return;
  sync();
  fb.show(keyOf(said), result === 'correct' ? 'right' : 'wrong');
  // Đúng: thẻ kiến thức tự đọc nghĩa thật; tắt tự đọc thì vẫn khen một câu.
  if (result === 'correct' && !settings.autoRead) void speaker.say([viSegment(phrases.correct)]);
  else if (result === 'wrong') void speaker.say([viSegment(phrases.wrong), ...statement()]);
}

const swipe = useSwipe(choose);
const reduceMotion = prefersReducedMotion();
/** Thẻ đi theo tay; giảm chuyển động thì không nghiêng. */
const cardStyle = computed(() => {
  const dx = swipe.dx.value;
  if (dx === 0) return undefined;
  return { transform: reduceMotion ? `translateX(${dx}px)` : `translateX(${dx}px) rotate(${dx / 24}deg)` };
});
/** Thẻ đã kéo đủ xa về phía nào (tô màu nút tương ứng để trẻ biết thả tay là chọn gì). */
const leaning = computed(() => swipeSide(swipe.dx.value));

/** Câu đã xong thì thẻ đứng yên (chờ "Tiếp"). */
function onPointerdown(e: PointerEvent) {
  if (!view.solved) swipe.down(e);
}

/** Đã chọn sai một lần thì chỉ còn một nút: Đèn Pin không giúp gì nữa, không cho tiêu. */
const hintOff = computed(() => view.solved || view.revealed || view.ruledOut !== null);

function hint() {
  if (hintOff.value || !useHint()) return;
  usedHint.value = true;
  game.value.reveal();
  sync();
}

async function next() {
  if (game.value.done) return finish();
  // Ngón đang giữ thẻ cũ (thẻ bị gỡ, không nhận được lúc thả): bỏ lần vuốt dở
  swipe.cancel();
  fb.clear();
  game.value.next();
  sync();
  // Chờ thẻ cũ gỡ xong (nó gọi speaker.stop() khi gỡ) rồi mới đọc câu mới.
  await nextTick();
  replay();
}

async function finish() {
  finished.value = true;
  const g = game.value;
  const result: LevelResult = {
    ...levelIdOf(props.level),
    game: 'truefalse',
    stars: stars.value,
    firstTry: g.firstTry,
    wrong: g.wrong,
    usedHint: usedHint.value,
  };
  // Như Ghép Đôi: chỉ ghi khi có từ đúng nhờ Đèn Pin
  if (g.hinted.length > 0) result.hinted = g.hinted;
  emit('finish', result);
  if (props.wave) return;
  await nextTick();
  void speaker.say([viSegment(phrases.roundWin)]);
}

async function restart() {
  game.value = newGame();
  swipe.cancel();
  fb.clear();
  usedHint.value = false;
  finished.value = false;
  sync();
  await nextTick();
  void speaker.say([viSegment(phrases.truefalseIntro), ...statement()]);
}

onMounted(() => void speaker.say([viSegment(phrases.truefalseIntro), ...statement()]));
onBeforeUnmount(() => speaker.stop());

/** Trạng thái lâu dài của nút: bị loại sau khi chọn sai, hoặc là đáp án đã giải. */
function stateOf(said: boolean): 'out' | 'right' | null {
  if (view.ruledOut === said) return 'out';
  return view.solved && round.value.truth === said ? 'right' : null;
}
</script>

<template>
  <div class="truefalse" :class="[`age-${settings.ageGroup}`, { little: isLittle(settings.ageGroup) }]">
    <GameHud
      title="Đúng Sai Siêu Tốc"
      :progress="{ value: view.index + 1, fill: view.index, max: game.rounds.length }"
      :replay="finished ? undefined : 'truefalse-replay'"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <template v-if="!finished" #hint>
        <HintButton data-testid="truefalse-hint" :disabled="hintOff" @use="hint" />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="stars"
      :message="`Bạn trả lời ${game.rounds.length} câu, sai ${game.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <template v-else>
      <!-- Vuốt là lối tắt cho cảm ứng / chuột; hai nút bên dưới là lối chính cho bàn phím và trình đọc màn hình. -->
      <div
        :key="view.index"
        class="statement"
        :class="{ dragging: swipe.dx.value !== 0 }"
        :style="cardStyle"
        data-testid="truefalse-card"
        :data-lean="leaning === null ? undefined : keyOf(leaning)"
        @pointerdown="onPointerdown"
        @pointermove="swipe.move"
        @pointerup="swipe.up"
        @pointercancel="swipe.cancel"
      >
        <p class="term" :lang="deck.termLang" data-testid="truefalse-term">{{ round.item.term }}</p>
        <p class="claim" data-testid="truefalse-claim">
          <span class="eq" aria-hidden="true">=</span>
          <span v-if="showEmoji" class="emoji">
            <EmojiIcon :char="round.claim.emoji" :label="showText ? undefined : round.claim.meaningVi" />
          </span>
          <span v-if="showText" class="text">{{ round.claim.meaningVi }}</span>
        </p>
        <p v-if="view.revealed" class="reveal" data-testid="truefalse-reveal" aria-live="polite">
          <span aria-hidden="true">🔦</span>
          <span class="emoji"
            ><EmojiIcon :char="round.item.emoji" :label="showText ? undefined : round.item.meaningVi"
          /></span>
          <span v-if="showText">{{ round.item.meaningVi }}</span>
        </p>
      </div>

      <div class="answers" role="group" aria-label="Câu này đúng hay sai?">
        <AnswerTile
          class="answer no"
          :class="{ lean: leaning === false }"
          :feedback="fb.of('false')"
          :state="stateOf(false)"
          :disabled="view.solved || view.ruledOut === false"
          data-testid="truefalse-false"
          @click="choose(false)"
        >
          <span class="mark" aria-hidden="true">✗</span>
          <span>Sai</span>
        </AnswerTile>
        <AnswerTile
          class="answer yes"
          :class="{ lean: leaning === true }"
          :feedback="fb.of('true')"
          :state="stateOf(true)"
          :disabled="view.solved || view.ruledOut === true"
          data-testid="truefalse-true"
          @click="choose(true)"
        >
          <span class="mark" aria-hidden="true">✓</span>
          <span>Đúng</span>
        </AnswerTile>
      </div>

      <template v-if="view.solved">
        <KnowledgeCard :key="view.index" :deck="deck" :item="round.item" />
        <UiButton variant="primary" class="next" data-testid="truefalse-next" @click="next">Tiếp →</UiButton>
      </template>
    </template>
  </div>
</template>

<style scoped>
.truefalse {
  display: grid;
  gap: var(--space-4);
  padding: var(--space-3) var(--space-4) var(--space-6);
  max-width: 880px;
  margin: 0 auto;
  /* Thẻ đang vuốt đi quá mép màn: cắt ở đây để trang không tràn ngang (điện thoại sẽ thu nhỏ cả trang). `clip` không tạo
     khung cuộn, chiều dọc vẫn như cũ. */
  overflow-x: clip;
}
.statement {
  display: grid;
  justify-items: center;
  gap: var(--space-2);
  padding: var(--space-5) var(--space-4);
  border-radius: var(--radius-card);
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  box-shadow: var(--e1) var(--edge);
  text-align: center;
  /* Vuốt ngang là chọn; vuốt dọc vẫn cuộn trang */
  touch-action: pan-y;
  user-select: none;
  cursor: grab;
  transition: transform var(--dur-appear) ease-out;
}
.statement.dragging {
  cursor: grabbing;
  transition: none;
}
.statement[data-lean='true'] {
  border-color: var(--success);
}
.statement[data-lean='false'] {
  border-color: var(--error-text);
}
.term {
  margin: 0;
  font-size: var(--text-2xl);
  font-weight: 700;
}
.claim,
.reveal {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  font-size: var(--text-xl);
  font-weight: 600;
}
.eq {
  color: var(--ink-soft);
}
.emoji {
  font-size: 2.6rem;
}
.little .claim .emoji {
  font-size: 3.6rem;
}
.reveal {
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-chip);
  background: var(--sun-soft);
  font-size: var(--text-lg);
}
.reveal .emoji {
  font-size: 2rem;
}
.answers {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-3);
  --tile-min: 72px;
  --tile-direction: row;
}
.little .answers {
  --tile-min: 96px;
}
.answer {
  font-weight: 700;
}
.mark {
  font-size: var(--text-2xl);
}
.answer.lean {
  border-color: var(--sea);
  background: var(--sea-50);
}
.next {
  justify-self: center;
}
</style>
