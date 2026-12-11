<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import {
  FIND,
  isLittle,
  learnedLetters,
  letterById,
  letterIntroSegments,
  letterItemId,
  letterNameSegment,
  letterSegments,
  phrases,
  translationSegment,
  viSegment,
  type AlphabetLetter,
  type Deck,
  type Level,
  type SpeechSegment,
} from '@study/content';
import FeedbackMark from '../../components/FeedbackMark.vue';
import EmojiIcon from '../../components/EmojiIcon.vue';
import GameHud from '../../components/GameHud.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { FIND_CONFIG, PICTURE_CONFIG } from '../ageConfig';
import { FEEDBACK_MS, useFeedback } from '../feedback';
import { levelIdOf, type LevelResult } from '../result';
import { LetterChoiceGame } from './LetterChoiceGame';

/**
 * Màn chung của Tìm Chữ (`find`: nghe "Find B!", chạm chữ) và Chữ và Hình (`picture`: thấy chữ to, nghe "B is for ball",
 * chạm hình), alphabet design §7.2, §7.3. Ô ≥ 80 px, ✓ / ✗ + nảy / lắc, sai 2 lần thì chữ / hình đúng sáng lên.
 */
const props = defineProps<{ deck: Deck; level: Level; mode: 'find' | 'picture' }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

const letters = computed(() => (props.level.letters ?? []).filter((u) => letterById(u)));
const lower = computed(() => props.mode === 'find' && props.level.letterCase === 'lower');
const testid = computed(() => props.mode);
const title = computed(() => (props.mode === 'find' ? 'Tìm Chữ' : 'Chữ và Hình'));

function newGame() {
  const config = (props.mode === 'find' ? FIND_CONFIG : PICTURE_CONFIG)[settings.ageGroup];
  return new LetterChoiceGame(letters.value, learnedLetters(props.level.id, letters.value), config);
}

const game = shallowRef(newGame());
const view = reactive({ index: 0, disabled: [] as string[], solved: false, revealed: false });
const finished = ref(false);
const fb = useFeedback();
const answer = computed(() => letterById(game.value.rounds[view.index]?.answer ?? '') as AlphabetLetter | undefined);
let alive = true;

/** Chữ hiện trên ô / chữ to: hoa, hoặc thường ở lượt Tìm Chữ chữ thường (AB-Q4). */
const shown = (l: AlphabetLetter) => (lower.value ? l.lower : l.upper);

function sync() {
  const g = game.value;
  Object.assign(view, { index: g.index, disabled: [...g.disabled], solved: g.solved, revealed: g.revealed });
}

/** Lời mời của lượt: "Find B!" + dòng dịch, hoặc "B is for ball" + dòng dịch (AB-Q7). */
function prompt(): SpeechSegment[] {
  const l = answer.value!;
  return props.mode === 'find'
    ? [FIND, letterNameSegment(l), translationSegment(phrases.findIntro)]
    : [...letterIntroSegments(l), translationSegment(phrases.pictureIntro)];
}

function replay() {
  if (answer.value) void speaker.say(prompt());
}

async function choose(upper: string) {
  const index = view.index;
  const result = game.value.choose(upper);
  sync();
  if (result === 'ignored') return;
  fb.show(upper, result === 'correct' ? 'right' : 'wrong');
  if (result === 'wrong') {
    void speaker.say([viSegment(phrases.wrong), ...prompt()]);
    return;
  }
  // Đúng: khen bằng cách đọc chữ "B … ball"; đọc xong (và ✓ hiện đủ lâu, kể cả khi tắt tiếng) mới sang lượt sau
  await Promise.all([
    speaker.say(letterSegments(answer.value!)),
    new Promise((resolve) => setTimeout(resolve, FEEDBACK_MS)),
  ]);
  if (!alive || finished.value || view.index !== index) return;
  if (game.value.done) return finish();
  fb.clear();
  game.value.next();
  sync();
  replay();
}

function finish() {
  finished.value = true;
  const g = game.value;
  const ids = (list: string[]) => list.map((u) => letterItemId(letterById(u)!));
  emit('finish', {
    ...levelIdOf(props.level),
    game: props.mode,
    stars: g.stars(),
    firstTry: ids(g.firstTry),
    wrong: ids(g.wrong),
    usedHint: false,
  });
  void speaker.say([viSegment(phrases.roundWin)]);
}

function restart() {
  game.value = newGame();
  fb.clear();
  finished.value = false;
  sync();
  start();
}

function start() {
  if (answer.value) void speaker.say(prompt());
}

onMounted(start);
onBeforeUnmount(() => {
  alive = false;
  speaker.stop();
});
</script>

<template>
  <div class="letter-choice" :class="[mode, { little: isLittle(settings.ageGroup) }]">
    <GameHud
      :title="title"
      :progress="{ value: view.index + 1, fill: view.index, max: game.rounds.length }"
      :replay="finished || !answer ? undefined : `${testid}-replay`"
      :replay-disabled="view.solved"
      @exit="$emit('exit')"
      @replay="replay"
    />

    <p v-if="!answer" class="empty">Màn này chưa có chữ.</p>

    <ResultPanel
      v-else-if="finished"
      :stars="game.stars()"
      :message="`Bạn chọn đúng ${game.rounds.length} lần, sai ${game.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <template v-else>
      <p v-if="mode === 'picture'" class="big" lang="en" :data-testid="`${testid}-letter`">
        {{ answer.upper }}{{ answer.lower }}
      </p>
      <div class="options" aria-label="Lựa chọn">
        <button
          v-for="opt in game.rounds[view.index]!.options.map((u) => letterById(u)!)"
          :key="`${view.index}-${opt.upper}`"
          type="button"
          class="option"
          :class="[
            {
              out: view.disabled.includes(opt.upper),
              right: view.solved && opt.upper === answer.upper,
              reveal: view.revealed && !view.solved && opt.upper === answer.upper,
            },
            fb.classOf(opt.upper),
          ]"
          :disabled="view.solved || view.disabled.includes(opt.upper)"
          :aria-label="mode === 'picture' ? opt.word.meaningVi : undefined"
          :data-testid="`${testid}-option-${opt.upper}`"
          @click="choose(opt.upper)"
        >
          <span v-if="mode === 'find'" class="glyph" lang="en">{{ shown(opt) }}</span>
          <span v-else class="emoji" aria-hidden="true"><EmojiIcon :char="opt.word.emoji" /></span>
          <FeedbackMark :kind="fb.of(opt.upper) ?? (view.solved && opt.upper === answer.upper ? 'right' : null)" />
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.letter-choice {
  display: grid;
  gap: 14px;
  padding: 12px 16px 24px;
  max-width: 720px;
  margin: 0 auto;
}
.big {
  margin: 0;
  text-align: center;
  font-family: var(--font-little-en);
  font-size: 5rem;
  font-weight: 700;
  line-height: 1.1;
}
.options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: 14px;
}
.option {
  position: relative;
  min-height: 112px;
  min-width: 80px;
  border-radius: 22px;
  border: 3px solid var(--edge);
  background: var(--paper);
  font: inherit;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px;
  cursor: pointer;
  box-shadow: 0 4px 0 var(--edge);
  transition:
    transform 0.12s ease,
    opacity 0.2s ease;
}
.option:active {
  transform: translateY(2px);
}
.option:disabled {
  cursor: default;
}
.option.out {
  opacity: 0.3;
  box-shadow: none;
}
.option.out.fb-shake {
  opacity: 1;
}
.option.right {
  background: var(--leaf-soft);
  border-color: var(--success);
}
/* Sai 2 lần: chữ / hình đúng sáng lên (Tomo chỉ, AB-Q5 (a)) */
.option.reveal {
  border-color: var(--sun);
  box-shadow: 0 0 0 4px var(--sun);
  animation: glow 1s ease-in-out infinite alternate;
}
.glyph {
  font-family: var(--font-little-en);
  font-size: 4rem;
  font-weight: 700;
  line-height: 1;
}
.emoji {
  font-size: 4rem;
}
.little .option {
  min-height: 140px;
}
.empty {
  text-align: center;
}
@keyframes glow {
  to {
    transform: scale(1.05);
  }
}
@media (prefers-reduced-motion: reduce) {
  .option.reveal {
    animation: none;
  }
}
</style>
