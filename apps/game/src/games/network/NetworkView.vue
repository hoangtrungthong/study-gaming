<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import {
  isLittle,
  levelNetwork,
  phrases,
  termSegment,
  translationSegment,
  viSegment,
  type Deck,
  type LearnItem,
  type Level,
  type SpeechSegment,
} from '@study/content';
import AnswerTile from '../../components/AnswerTile.vue';
import EmojiIcon from '../../components/EmojiIcon.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { NETWORK_CONFIG } from '../ageConfig';
import { useDrag } from '../drag';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, starsByMistakes, type LevelResult } from '../result';
import { NetworkGame, type NetworkStop } from './NetworkGame';

const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

const map = levelNetwork(props.level);
const config = computed(() => NETWORK_CONFIG[settings.ageGroup]);
const game = shallowRef(newGame());
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({ step: 0, disabled: [] as string[], hinted: null as string | null });
const finished = ref(false);
const usedHint = ref(false);
const fb = useFeedback();
const drag = useDrag<'letter'>({ onDrop: (_, target) => send(target), onTap: () => replay() });

const playable = computed(() => game.value !== null && game.value.hops > 0);
const stars = computed(() => starsByMistakes(game.value!.mistakes, game.value!.hops, usedHint.value));
const visited = computed(() => game.value!.path.slice(0, view.step + 1));
const current = computed(() => game.value!.stop(game.value!.path[view.step]!)!);
const goal = computed(() => game.value!.stop(game.value!.path.at(-1)!)!);

function newGame(): NetworkGame | null {
  if (!map) return null;
  return new NetworkGame(map, props.deck.items, NETWORK_CONFIG[settings.ageGroup]);
}

function sync() {
  const g = game.value!;
  Object.assign(view, { step: g.step, disabled: [...g.disabled], hinted: g.hintedStop });
}

/** Tên đọc trên ô / cho trình đọc màn hình: thuật ngữ + nghĩa tiếng Việt. */
const label = (item: LearnItem) => `${item.term}: ${item.meaningVi}`;

function stateOf(stop: NetworkStop): 'done' | 'out' | 'hint' | null {
  if (visited.value.includes(stop.id)) return 'done';
  if (view.disabled.includes(stop.id)) return 'out';
  return view.hinted === stop.id ? 'hint' : null;
}

const say = (segments: SpeechSegment[]) => void speaker.say(segments);
const goalSegments = () => [
  viSegment(phrases.networkGoal),
  termSegment(props.deck, goal.value.item),
  translationSegment(goal.value.item.meaningVi),
];

function replay() {
  say(goalSegments());
}

function send(id: string) {
  const g = game.value!;
  const result = g.send(id);
  if (result === 'ignored') return;
  sync();
  fb.show(id, result === 'wrong' ? 'wrong' : 'right');
  if (result === 'wrong') return say([viSegment(phrases.networkWrong)]);
  const { item } = g.stop(id)!;
  if (result === 'arrived') return void finish();
  say([termSegment(props.deck, item), translationSegment(item.explainVi ?? item.meaningVi)]);
}

function hint() {
  const g = game.value!;
  if (g.done || g.hintedStop || !useHint()) return;
  usedHint.value = true;
  const { item } = g.stop(g.hint()!)!;
  sync();
  // Đọc lại câu Đèn Pin trong cùng lượt để không cắt mất câu của useHint; nói tên nút cho trẻ chưa đọc được chữ.
  say([viSegment(phrases.hint), termSegment(props.deck, item), translationSegment(item.meaningVi)]);
}

async function finish() {
  finished.value = true;
  const g = game.value!;
  emit('finish', {
    ...levelIdOf(props.level),
    game: 'network',
    stars: stars.value,
    firstTry: [...g.firstTry],
    wrong: [...g.wrong],
    usedHint: usedHint.value,
    hinted: [...g.hinted],
  });
  // Chờ khung kết quả gắn xong rồi mới khen.
  await nextTick();
  say([viSegment(phrases.networkArrived), termSegment(props.deck, goal.value.item)]);
}

async function restart() {
  game.value = newGame();
  fb.clear();
  usedHint.value = false;
  finished.value = false;
  sync();
  await nextTick();
  say([viSegment(phrases.networkIntro), ...goalSegments()]);
}

onMounted(() => {
  if (playable.value) say([viSegment(phrases.networkIntro), ...goalSegments()]);
});
onBeforeUnmount(() => speaker.stop());
</script>

<template>
  <div class="network" :class="[`age-${settings.ageGroup}`, { little: isLittle(settings.ageGroup) }]">
    <GameHud
      title="Gửi Thư Qua Mạng"
      :progress="
        playable ? { value: Math.min(view.step + 1, game!.hops), fill: view.step, max: game!.hops } : undefined
      "
      :replay="playable && !finished ? 'network-replay' : undefined"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <template v-if="playable && !finished" #hint>
        <HintButton data-testid="network-hint" :disabled="view.hinted !== null" @use="hint" />
      </template>
    </GameHud>

    <p v-if="!playable" class="empty" data-testid="network-empty">Màn này chưa có bản đồ mạng. Bạn quay lại đảo nhé!</p>

    <ResultPanel
      v-else-if="finished"
      :stars="stars"
      :message="`Thư đã tới nơi sau ${game!.hops} chặng, sai ${game!.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <template v-else>
      <div class="route">
        <ol class="trail" aria-label="Đường thư đã đi" data-testid="network-trail">
          <li v-for="id in visited" :key="id" class="hop">
            <EmojiIcon :char="game!.stop(id)!.item.emoji" :label="game!.stop(id)!.item.meaningVi" />
          </li>
        </ol>
        <p class="goal" data-testid="network-goal">
          <span aria-hidden="true">🏁</span>
          <EmojiIcon :char="goal.item.emoji" :label="goal.item.meaningVi" />
          <span v-if="config.showTerm" lang="en">{{ goal.item.term }}</span>
          <span v-if="settings.showVietnamese" class="vi">{{ goal.item.meaningVi }}</span>
        </p>
      </div>

      <button
        type="button"
        class="letter"
        data-testid="network-letter"
        :aria-label="`Lá thư đang ở ${label(current.item)}. Kéo lá thư thả vào nút tiếp theo, hoặc chạm nút đó.`"
        @pointerdown="drag.start($event, 'letter')"
        @keydown.enter.prevent="replay"
        @keydown.space.prevent="replay"
      >
        <span aria-hidden="true">✉️</span>
        <EmojiIcon :char="current.item.emoji" :label="current.item.meaningVi" />
      </button>

      <div class="board" aria-label="Các nút mạng">
        <AnswerTile
          v-for="stop in game!.stops"
          :key="stop.id"
          class="node"
          :data-drop="stop.id"
          :feedback="fb.of(stop.id)"
          :state="stateOf(stop)"
          :disabled="stateOf(stop) === 'done' || stateOf(stop) === 'out'"
          :aria-label="label(stop.item)"
          :data-testid="`network-node-${stop.id}`"
          @click="send(stop.id)"
        >
          <span v-if="stop.id === current.id" class="here" aria-hidden="true">✉️</span>
          <span class="emoji" aria-hidden="true"><EmojiIcon :char="stop.item.emoji" /></span>
          <span v-if="config.showTerm" class="term" lang="en">{{ stop.item.term }}</span>
          <span v-if="settings.showVietnamese" class="vi">{{ stop.item.meaningVi }}</span>
        </AnswerTile>
      </div>

      <span
        v-if="drag.dragging.value"
        class="floating"
        aria-hidden="true"
        :style="{ left: `${drag.dragging.value.x}px`, top: `${drag.dragging.value.y}px` }"
        >✉️</span
      >
    </template>
  </div>
</template>

<style scoped>
.network {
  display: grid;
  gap: var(--space-4);
  padding: 12px 16px 24px;
  max-width: 880px;
  margin: 0 auto;
}
.empty {
  text-align: center;
  font-size: var(--text-lg);
}
.route {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}
.trail {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--text-2xl);
}
.hop + .hop::before {
  content: '→';
  margin-right: var(--space-2);
  color: var(--ink-soft);
  font-size: var(--text-lg);
}
.goal {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-chip);
  background: var(--sun-soft);
  font-size: var(--text-lg);
  font-weight: 700;
}
.letter {
  justify-self: center;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--touch);
  padding: 0 var(--space-5);
  border-radius: var(--radius-round);
  border: 2px solid var(--sea);
  background: var(--paper);
  color: var(--ink);
  font-size: var(--text-2xl);
  cursor: grab;
  touch-action: none;
}
.board {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 12px;
  --tile-min: 96px;
}
.little .board {
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  --tile-min: 120px;
}
.here {
  position: absolute;
  top: var(--space-1);
  left: var(--space-2);
}
.emoji {
  font-size: 2.6rem;
}
.term {
  font-weight: 700;
}
.vi {
  font-size: var(--text-md);
  color: var(--ink-soft);
}
.floating {
  position: fixed;
  transform: translate(-50%, -50%);
  pointer-events: none;
  z-index: 10;
  font-size: var(--text-3xl);
}
</style>
