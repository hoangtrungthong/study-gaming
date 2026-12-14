<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { isLittle, levelSnippets, phrases, viSegment, type Deck, type Level } from '@study/content';
import AnswerTile from '../../components/AnswerTile.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import TomoBubble from '../../components/TomoBubble.vue';
import UiButton from '../../components/UiButton.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { BUG_CONFIG } from '../ageConfig';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, starsByMistakes, type LevelResult } from '../result';
import { BugGame } from './BugGame';

const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

const snippets = levelSnippets(props.level);
const game = shallowRef(newGame());
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({ index: 0, disabled: [] as number[], solved: false });
const finished = ref(false);
const usedHint = ref(false);
const fb = useFeedback();
const root = ref<HTMLElement | null>(null);
const stars = computed(() => starsByMistakes(game.value.mistakes, game.value.rounds.length, usedHint.value));
const snippet = computed(() => game.value.rounds[view.index]);

function newGame() {
  return new BugGame(snippets, BUG_CONFIG[settings.ageGroup]);
}

function sync() {
  Object.assign(view, { index: game.value.index, disabled: [...game.value.disabled], solved: game.value.solved });
}

function lineState(n: number) {
  if (view.disabled.includes(n)) return 'out';
  return view.solved && n === snippet.value!.bugLine ? 'right' : null;
}

/** Đã tìm ra lỗi thì Nghe lại đọc lời giải thích, chưa thì đọc lại lời dặn. */
function replay() {
  void speaker.say([viSegment(view.solved ? snippet.value!.explainVi : phrases.bugIntro)]);
}

function choose(n: number) {
  const result = game.value.choose(n);
  sync();
  if (result === 'correct') {
    fb.show(String(n), 'right');
    void speaker.say([viSegment(phrases.correct), viSegment(snippet.value!.explainVi)]);
  } else if (result === 'wrong') {
    fb.show(String(n), 'wrong');
    void speaker.say([viSegment(phrases.bugWrong)]);
  }
}

function hint() {
  if (!game.value.canEliminate || !useHint()) return;
  usedHint.value = true;
  game.value.eliminateWrong();
  sync();
}

// Đã giải thì mọi dòng khoá (dòng đang focus cũng vậy): đưa focus sang nút Tiếp sau khi vẽ xong để bàn phím / trình đọc
// màn hình không lạc
watch(
  () => view.solved,
  (solved) => {
    if (solved) root.value?.querySelector<HTMLElement>('[data-testid="bug-next"]')?.focus();
  },
  { flush: 'post' },
);

async function next() {
  if (game.value.done) return finish();
  fb.clear();
  game.value.next();
  sync();
  // Chờ màn cũ gỡ xong rồi mới đọc lời dặn của đề mới.
  await nextTick();
  replay();
}

async function finish() {
  finished.value = true;
  const g = game.value;
  emit('finish', {
    ...levelIdOf(props.level),
    game: 'bug',
    stars: stars.value,
    firstTry: [...g.firstTry],
    wrong: [...g.wrong],
    usedHint: usedHint.value,
  });
  await nextTick();
  void speaker.say([viSegment(phrases.roundWin)]);
}

async function restart() {
  game.value = newGame();
  fb.clear();
  usedHint.value = false;
  finished.value = false;
  sync();
  await nextTick();
  replay();
}

onMounted(() => {
  if (snippet.value) replay();
});
onBeforeUnmount(() => speaker.stop());
</script>

<template>
  <div ref="root" class="bug" :class="[`age-${settings.ageGroup}`, { little: isLittle(settings.ageGroup) }]">
    <GameHud
      title="Săn Bọ"
      :progress="{ value: view.index + 1, fill: view.index, max: game.rounds.length }"
      :replay="finished || !snippet ? undefined : 'bug-replay'"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <template v-if="!finished && snippet" #hint>
        <HintButton data-testid="bug-hint" :disabled="view.solved || !game.canEliminate" @use="hint" />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="stars"
      :message="`Bạn bắt được ${game.rounds.length} con bọ, chạm nhầm ${game.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <!-- Không xảy ra với dữ liệu đã kiểm (màn Săn Bọ phải có đoạn code, LEVEL_CONTENT) -->
    <TomoBubble v-else-if="!snippet" text="Màn này chưa có đoạn code." data-testid="bug-empty" />

    <template v-else>
      <TomoBubble
        :text="view.solved ? snippet.explainVi : phrases.bugIntro"
        :data-testid="view.solved ? 'bug-explain' : 'bug-ask'"
      />

      <!-- Code chỉ hiện thành chữ (nội suy {{ }}, không v-html), không bao giờ chạy -->
      <ol class="code" aria-label="Đoạn code Python" translate="no" data-testid="bug-code">
        <li v-for="(line, i) in snippet.lines" :key="`${view.index}-${i}`">
          <AnswerTile
            v-if="line.trim()"
            class="line"
            :feedback="fb.of(String(i + 1))"
            :state="lineState(i + 1)"
            :disabled="view.solved || view.disabled.includes(i + 1)"
            :aria-label="`Dòng ${i + 1}: ${line.trim()}`"
            :data-testid="`bug-line-${i + 1}`"
            @click="choose(i + 1)"
          >
            <span class="num" aria-hidden="true">{{ i + 1 }}</span>
            <code class="text">{{ line }}</code>
          </AnswerTile>
          <span v-else class="blank" aria-hidden="true"
            ><span class="num">{{ i + 1 }}</span></span
          >
        </li>
      </ol>

      <UiButton v-if="view.solved" variant="primary" class="next" data-testid="bug-next" @click="next">Tiếp →</UiButton>
    </template>
  </div>
</template>

<style scoped>
.bug {
  display: grid;
  gap: 14px;
  padding: 12px 16px 24px;
  max-width: 880px;
  margin: 0 auto;
}
.next {
  justify-self: center;
}
.code {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--space-2);
  min-width: 0;
}
/* Ô đáp án mặc định xếp dọc, căn giữa; dòng code cần xếp ngang, căn trái, giữ thụt lề */
.code .line {
  width: 100%;
  flex-direction: row;
  flex-wrap: nowrap;
  align-items: baseline;
  justify-content: flex-start;
  gap: var(--space-2);
  text-align: left;
  font-family: var(--font-code);
  font-size: calc(var(--text-md) * var(--type-scale));
}
.num {
  flex: none;
  min-width: 2ch;
  text-align: right;
  color: var(--ink-soft);
  font-family: var(--font-code);
  font-size: calc(var(--text-sm) * var(--type-scale));
}
.text {
  flex: 1;
  min-width: 0;
  font: inherit;
  /* Giữ thụt lề; dòng quá dài thì xuống dòng thay vì cuộn ngang trên điện thoại */
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.blank {
  display: flex;
  min-height: var(--space-3);
  padding: 0 calc(var(--space-3) + 2px);
}
</style>
