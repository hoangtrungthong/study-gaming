<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import {
  isLittle,
  levelStory,
  phrases,
  storyChoiceSegments,
  storyNodeSegments,
  storyTitleSegments,
  viSegment,
  type Deck,
  type Level,
  type Story,
} from '@study/content';
import AnswerTile from '../../components/AnswerTile.vue';
import EmojiIcon from '../../components/EmojiIcon.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import TomoBubble from '../../components/TomoBubble.vue';
import UiButton from '../../components/UiButton.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { STORY_CONFIG } from '../ageConfig';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, starsByMistakes, type LevelResult } from '../result';
import { StoryGame } from './StoryGame';

const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

const story: Story | undefined = levelStory(props.level);
const game = shallowRef(story ? new StoryGame(story) : undefined);
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({ step: 0, nodeId: '', out: [] as number[], solved: false, hinted: false });
const finished = ref(false);
const usedHint = ref(false);
const fb = useFeedback();
const root = ref<HTMLElement | null>(null);
const config = computed(() => STORY_CONFIG[settings.ageGroup]);
const node = computed(() => (view.nodeId ? game.value!.node : undefined));
// Hàm thường, không `computed`: số lỗi nằm trong class (không phản ứng)
const stars = () => starsByMistakes(game.value!.mistakes, game.value!.forks, usedHint.value);

function sync() {
  const g = game.value;
  if (!g) return;
  Object.assign(view, { nodeId: g.node.id, out: [...g.out], solved: g.solved, hinted: g.hinted });
}
sync();

function tileState(i: number) {
  const g = game.value!;
  if (view.out.includes(i)) return 'out';
  if (i !== g.correctIndex) return null;
  if (view.solved) return 'right';
  return view.hinted ? 'hint' : null;
}

/** Nghe lại đoạn đang ở (kèm câu hỏi của Tomo khi là chỗ rẽ). */
function replay() {
  void speaker.say(storyNodeSegments(game.value!.node));
}

function choose(i: number) {
  const g = game.value!;
  const choice = g.choices[i]!;
  const result = g.choose(i);
  sync();
  if (result === 'correct') {
    fb.show(String(i), 'right');
    void speaker.say([viSegment(phrases.correct), ...storyChoiceSegments(choice)]);
  } else if (result === 'wrong') {
    // Nhân vật hỏi lại: quay về chỗ rẽ, đọc lại đoạn và câu hỏi (P2-Q14 (a))
    fb.show(String(i), 'wrong');
    void speaker.say([viSegment(phrases.storyWrong), ...storyNodeSegments(g.node)]);
  }
}

function hint() {
  if (!game.value!.canHint || !useHint()) return;
  usedHint.value = true;
  game.value!.hint();
  sync();
}

// Đã chọn đúng thì hai ô khoá: đưa focus sang nút Tiếp để bàn phím / trình đọc màn hình không lạc
watch(
  () => view.solved,
  (solved) => {
    if (solved) root.value?.querySelector<HTMLElement>('[data-testid="story-next"]')?.focus();
  },
  { flush: 'post' },
);

async function next() {
  const g = game.value!;
  fb.clear();
  g.next();
  view.step++;
  sync();
  // Chờ đoạn cũ gỡ xong rồi mới đọc đoạn mới; nút Tiếp vừa gỡ nên đưa focus sang ô đầu (hoặc nút Xong ở đoạn kết)
  await nextTick();
  root.value?.querySelector<HTMLElement>('[data-testid="story-choice-0"], [data-testid="story-finish"]')?.focus();
  void speaker.say([...storyNodeSegments(g.node), ...(g.done ? [viSegment(phrases.storyEnd)] : [])]);
}

async function finish() {
  finished.value = true;
  const g = game.value!;
  emit('finish', {
    ...levelIdOf(props.level),
    game: 'story',
    stars: stars(),
    firstTry: [...g.firstTry],
    wrong: [...g.wrong],
    usedHint: usedHint.value,
    ...(g.hintedIds.length ? { hinted: [...g.hintedIds] } : {}),
  });
  await nextTick();
  void speaker.say([viSegment(phrases.roundWin)]);
}

function intro() {
  void speaker.say([
    viSegment(phrases.storyIntro),
    ...storyTitleSegments(story!),
    ...storyNodeSegments(game.value!.node),
  ]);
}

async function restart() {
  game.value = new StoryGame(story!);
  fb.clear();
  usedHint.value = false;
  finished.value = false;
  view.step = 0;
  sync();
  await nextTick();
  intro();
}

onMounted(() => {
  if (story) intro();
});
onBeforeUnmount(() => speaker.stop());
</script>

<template>
  <div ref="root" class="story" :class="[`age-${settings.ageGroup}`, { little: isLittle(settings.ageGroup) }]">
    <GameHud
      title="Truyện Nghe Chọn Nhánh"
      :progress="game ? { value: Math.min(view.step + 1, game.forks), fill: view.step, max: game.forks } : undefined"
      :replay="finished || !node ? undefined : 'story-replay'"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <template v-if="!finished && node" #hint>
        <HintButton
          data-testid="story-hint"
          :disabled="view.solved || view.hinted || view.out.length > 0 || !game!.isFork"
          @use="hint"
        />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="stars()"
      :message="`Bạn nghe hết truyện, chọn nhầm ${game!.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <!-- File truyện còn draft (ngoài bản xem trước) hoặc màn không có truyện: không xảy ra với dữ liệu đã kiểm -->
    <TomoBubble v-else-if="!node" text="Màn này chưa có truyện." data-testid="story-empty" />

    <template v-else>
      <section class="page" :aria-label="story!.titleVi" data-testid="story-page">
        <p class="title" lang="en" data-testid="story-title">{{ story!.title }}</p>
        <p class="text" lang="en" data-testid="story-text">{{ node.text }}</p>
        <p v-if="settings.showVietnamese" class="vi" data-testid="story-vi">{{ node.textVi }}</p>
      </section>

      <template v-if="game!.isFork">
        <TomoBubble :text="node.askVi" data-testid="story-ask" />
        <div class="choices" :class="`mode-${config.choices}`" role="group" aria-label="Lựa chọn">
          <AnswerTile
            v-for="(choice, i) in game!.choices"
            :key="`${view.nodeId}-${i}`"
            class="choice"
            :feedback="fb.of(String(i))"
            :state="tileState(i)"
            :disabled="view.solved || view.out.includes(i)"
            :aria-label="config.choices === 'picture' ? `Hình ${i + 1}: ${choice.textVi}` : undefined"
            :data-testid="`story-choice-${i}`"
            @click="choose(i)"
          >
            <span v-if="config.choices === 'picture'" class="emoji" aria-hidden="true"
              ><EmojiIcon :char="choice.emoji ?? ''"
            /></span>
            <span v-else class="choice-text" lang="en">{{ choice.text }}</span>
          </AnswerTile>
        </div>
        <UiButton v-if="view.solved" variant="primary" class="next" data-testid="story-next" @click="next"
          >Tiếp →</UiButton
        >
      </template>
      <UiButton v-else variant="primary" class="next" data-testid="story-finish" @click="finish">Xong ✓</UiButton>
    </template>
  </div>
</template>

<style scoped>
.story {
  display: grid;
  gap: 14px;
  padding: 12px 16px 24px;
  max-width: 880px;
  margin: 0 auto;
}
.page {
  display: grid;
  gap: var(--space-2);
  padding: var(--space-4);
  border-radius: var(--radius-card);
  background: var(--paper);
  box-shadow: var(--e1);
}
.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: calc(var(--text-md) * var(--type-scale));
  color: var(--ink-soft);
}
.text {
  margin: 0;
  font-size: calc(var(--text-lg) * var(--type-scale));
  font-weight: 600;
  line-height: 1.5;
}
.little .text {
  font-family: var(--font-little-en);
}
.vi {
  margin: 0;
  font-size: calc(var(--text-md) * var(--type-scale));
  color: var(--ink-soft);
}
.choices {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  --tile-min: 88px;
}
.mode-picture {
  --tile-min: 120px;
}
.emoji {
  font-size: 3.6rem;
}
.choice-text {
  font-weight: 600;
}
.next {
  justify-self: center;
}
</style>
