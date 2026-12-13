<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import {
  BAKERY_GREETING,
  BAKERY_THANKS,
  bakeryLineSegments,
  bakeryShop,
  isLittle,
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
import UiButton from '../../components/UiButton.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { BAKERY_CONFIG } from '../ageConfig';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, starsByMistakes, type LevelResult } from '../result';
import { BakeryGame, type OrderLine } from './BakeryGame';

const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

/** Khách lần lượt vào tiệm (chỉ để trang trí). */
const CUSTOMERS = ['🐰', '🐻', '🐱', '🐼', '🦊', '🐶'];

const shop = bakeryShop(props.deck);
const config = computed(() => BAKERY_CONFIG[settings.ageGroup]);
const game = shallowRef(newGame());
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({ index: 0, solved: false, hinted: false, tray: [] as [string, number][] });
const finished = ref(false);
const usedHint = ref(false);
/** Đang chạm giữ nút "xem phụ đề" (từ khách thứ 3, kịch bản §8). */
const peeking = ref(false);
const fb = useFeedback();

const playable = computed(() => game.value !== null && game.value.orders.length > 0);
const stars = computed(() => starsByMistakes(game.value!.mistakes, game.value!.orders.length, usedHint.value));
const order = computed(() => game.value!.orders[view.index]!);
const customer = computed(() => CUSTOMERS[view.index % CUSTOMERS.length]);
/** Phụ đề luôn hiện: 2 khách đầu, hoặc đã dùng Đèn Pin cho khách này. Không thì chạm giữ nút để xem. */
const fixedSubtitle = computed(() => view.index < config.value.subtitles || view.hinted);
const subtitled = computed(() => fixedSubtitle.value || peeking.value);
const ordered = (food: LearnItem) => order.value.some((line) => line.food.id === food.id);
const foodOf = (id: string) => game.value!.shelf.find((f) => f.id === id)!;

function newGame(): BakeryGame | null {
  if (!shop) return null;
  return new BakeryGame(shop, BAKERY_CONFIG[settings.ageGroup]);
}

function sync() {
  const g = game.value!;
  Object.assign(view, { index: g.index, solved: g.solved, hinted: g.hintedOrder, tray: [...g.tray.entries()] });
}

const say = (segments: SpeechSegment[]) => void speaker.say(segments);
const lineSegments = (line: OrderLine) => bakeryLineSegments(line.food, line.counter, line.count);
/** Câu khách (giọng Nhật); kèm dòng dịch khi đang có phụ đề. */
const orderSegments = (withSubtitle = subtitled.value) =>
  order.value.flatMap((line) => lineSegments(line).slice(0, withSubtitle ? 2 : 1));

function replay() {
  say(orderSegments());
}

function add(food: LearnItem) {
  if (!game.value!.add(food.id)) return;
  sync();
  say([termSegment(props.deck, food)]);
}

function remove(id: string) {
  game.value!.remove(id);
  sync();
}

function serve() {
  const g = game.value!;
  const result = g.serve();
  if (result === 'ignored') return;
  sync();
  if (result === 'empty') return say([viSegment(phrases.bakeryEmptyTray)]);
  fb.show('tray', result === 'correct' ? 'right' : 'wrong');
  if (result === 'correct') return say([viSegment(phrases.correct)]);
  if (result === 'wrong-food') return say([viSegment(phrases.bakeryWrongFood), ...orderSegments(false)]);
  // Đúng món, sai số: Tomo nói số khách muốn ("ふたつ là hai cái đó!", kịch bản §8)
  say([
    viSegment(phrases.bakeryWrongCount),
    ...g.lastMisses.flatMap((line) => [
      termSegment(props.deck, line.counter),
      translationSegment(line.counter.meaningVi),
    ]),
  ]);
}

function hint() {
  const g = game.value!;
  if (g.solved || g.hintedOrder || !useHint()) return;
  g.hint();
  usedHint.value = true;
  peeking.value = false;
  sync();
  // Đọc lại câu Đèn Pin trong cùng lượt để không cắt mất câu của useHint; kèm câu khách và dòng dịch.
  say([viSegment(phrases.hint), ...orderSegments(true)]);
}

/** Chạm giữ để xem phụ đề: hiện chữ và đọc dòng dịch (nghe thay vì đọc). */
function peek(on: boolean) {
  if (peeking.value === on) return;
  peeking.value = on;
  if (on) say(order.value.map((line) => lineSegments(line)[1]!));
}

async function next() {
  if (game.value!.done) return finish();
  fb.clear();
  // Nút xem phụ đề có thể bị gỡ khi đang giữ (không nhận được lúc thả tay): khách mới luôn bắt đầu không phụ đề
  peeking.value = false;
  game.value!.next();
  sync();
  await nextTick();
  replay();
}

async function finish() {
  finished.value = true;
  const g = game.value!;
  emit('finish', {
    ...levelIdOf(props.level),
    game: 'bakery',
    stars: stars.value,
    firstTry: [...g.firstTry],
    wrong: [...g.wrong],
    usedHint: usedHint.value,
    hinted: [...g.hinted],
  });
  // Chờ khung kết quả gắn xong rồi mới cảm ơn.
  await nextTick();
  say([BAKERY_THANKS, viSegment(phrases.bakeryThanks)]);
}

const intro = () => [
  BAKERY_GREETING,
  viSegment(phrases.bakeryIntro),
  viSegment(phrases.bakeryHowTo),
  ...orderSegments(),
];

async function restart() {
  game.value = newGame();
  fb.clear();
  usedHint.value = false;
  finished.value = false;
  peeking.value = false;
  sync();
  await nextTick();
  say(intro());
}

onMounted(() => {
  if (playable.value) say(intro());
});
onBeforeUnmount(() => speaker.stop());
</script>

<template>
  <div class="bakery" :class="[`age-${settings.ageGroup}`, { little: isLittle(settings.ageGroup) }]">
    <GameHud
      title="Tiệm Bánh Ông Haru"
      :progress="playable ? { value: view.index + 1, fill: view.index, max: game!.orders.length } : undefined"
      :replay="playable && !finished ? 'bakery-replay' : undefined"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <template v-if="playable && !finished" #hint>
        <HintButton data-testid="bakery-hint" :disabled="view.solved || view.hinted" @use="hint" />
      </template>
    </GameHud>

    <p v-if="!playable" class="empty" data-testid="bakery-empty">Tiệm bánh chưa mở cửa. Bạn quay lại đảo nhé!</p>

    <ResultPanel
      v-else-if="finished"
      :stars="stars"
      :message="`Bạn bán bánh cho ${game!.orders.length} khách, sai ${game!.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <template v-else>
      <section class="counter" aria-label="Khách gọi món" data-testid="bakery-customer">
        <span class="guest" aria-hidden="true">{{ customer }}</span>
        <div class="bubble" data-testid="bakery-bubble">
          <template v-if="subtitled">
            <p v-for="line in order" :key="line.food.id" class="line">
              <span lang="ja" class="ja">{{ lineSegments(line)[0]!.text }}</span>
              <span v-if="settings.showVietnamese" class="vi">{{ lineSegments(line)[1]!.text }}</span>
            </p>
          </template>
          <p v-else class="line listen" aria-hidden="true">🗣️ …</p>
          <UiButton
            v-if="!fixedSubtitle"
            variant="ghost"
            class="peek"
            data-testid="bakery-peek"
            aria-label="Giữ để xem phụ đề"
            @pointerdown="peek(true)"
            @pointerup="peek(false)"
            @pointerleave="peek(false)"
            @pointercancel="peek(false)"
            @keydown.space.prevent="peek(true)"
            @keydown.enter.prevent="peek(true)"
            @keyup="peek(false)"
            @blur="peek(false)"
            >👀 Giữ để xem phụ đề</UiButton
          >
        </div>
      </section>

      <div class="tray" :class="fb.classOf('tray')" role="group" aria-label="Khay bánh" data-testid="bakery-tray">
        <p v-if="view.tray.length === 0" class="tray-empty">Khay còn trống</p>
        <div v-for="[id, count] in view.tray" :key="id" class="tray-row" :data-testid="`bakery-tray-${id}`">
          <span class="pile" role="img" :aria-label="`${count} ${foodOf(id).meaningVi}`">
            <EmojiIcon v-for="n in count" :key="n" :char="foodOf(id).emoji" />
          </span>
          <UiButton
            class="remove"
            :disabled="view.solved"
            :aria-label="`Bỏ bớt một ${foodOf(id).meaningVi}`"
            :data-testid="`bakery-remove-${id}`"
            @click="remove(id)"
            >−</UiButton
          >
        </div>
      </div>

      <div class="shelf" role="group" aria-label="Kệ bánh">
        <AnswerTile
          v-for="food in game!.shelf"
          :key="food.id"
          class="food"
          :state="view.hinted && ordered(food) ? 'hint' : null"
          :disabled="view.solved"
          :aria-label="`Thêm một ${food.meaningVi}`"
          :data-testid="`bakery-food-${food.id}`"
          @click="add(food)"
        >
          <span class="emoji" aria-hidden="true"><EmojiIcon :char="food.emoji" /></span>
          <span v-if="config.showTerm" class="term" lang="ja">{{ food.term }}</span>
        </AnswerTile>
      </div>

      <UiButton v-if="!view.solved" variant="primary" class="serve" data-testid="bakery-serve" @click="serve"
        >Giao bánh</UiButton
      >
      <UiButton v-else variant="primary" class="serve" data-testid="bakery-next" @click="next">{{
        game!.done ? 'Xong →' : 'Khách tiếp theo →'
      }}</UiButton>
    </template>
  </div>
</template>

<style scoped>
.bakery {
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
.counter {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}
.guest {
  font-size: var(--text-3xl);
}
.bubble {
  flex: 1;
  display: grid;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-card);
  background: var(--paper);
  border: 2px solid var(--sea-200);
}
.line {
  display: grid;
  gap: var(--space-1);
  margin: 0;
}
.ja {
  font-size: var(--text-xl);
  font-weight: 700;
}
.vi {
  font-size: var(--text-md);
  color: var(--ink-soft);
}
.listen {
  font-size: var(--text-xl);
}
.peek {
  justify-self: start;
  touch-action: none;
  user-select: none;
}
.tray {
  display: grid;
  gap: var(--space-2);
  min-height: var(--touch);
  padding: var(--space-3);
  border-radius: var(--radius-card);
  background: var(--sun-soft);
}
.tray-empty {
  margin: 0;
  color: var(--ink-soft);
  text-align: center;
}
.tray-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}
.pile {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  font-size: var(--text-2xl);
}
.shelf {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 12px;
  --tile-min: 96px;
}
.little .shelf {
  grid-template-columns: repeat(3, 1fr);
  --tile-min: 120px;
}
.emoji {
  font-size: 2.6rem;
}
.term {
  font-weight: 700;
}
.serve {
  justify-self: center;
}
</style>
