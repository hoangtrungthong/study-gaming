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
} from '@study/content';
import AnswerTile from '../../components/AnswerTile.vue';
import EmojiIcon from '../../components/EmojiIcon.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { prefersReducedMotion } from '../../theme/motion';
import { LIBRARY_CONFIG } from '../ageConfig';
import { useFeedback } from '../feedback';
import { useHint } from '../hints';
import { levelIdOf, starsByMistakes, type LevelResult } from '../result';
import { LibraryGame, type LibraryBook } from './LibraryGame';

const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

const config = computed(() => LIBRARY_CONFIG[settings.ageGroup]);
const game = shallowRef(newGame());
// Bản phản ứng của trạng thái game để giao diện cập nhật.
const view = reactive({
  index: 0,
  found: [] as string[],
  out: [] as string[],
  lit: null as string | null,
  solved: false,
});
const finished = ref(false);
const usedHint = ref(false);
const fb = useFeedback();
/** Lượt chờ đọc xong từ cuối của lượt (như Điền Chỗ Trống): gỡ màn / chơi lại thì tăng số để lượt đang chờ bỏ cuộc. */
let readBack = 0;
const round = computed(() => (finished.value ? undefined : game.value.rounds[view.index]));
const stars = computed(() => starsByMistakes(game.value.mistakes, game.value.totalTargets, usedHint.value));
/** Giảm chuyển động: sách đứng yên thành hàng (CSS chung chỉ rút ngắn hoạt ảnh, sách bay vòng sẽ nhấp nháy). */
const still = prefersReducedMotion();
const showEmoji = computed(() => config.value.mode !== 'text');
const showTerm = computed(() => config.value.mode !== 'picture');

function newGame() {
  return new LibraryGame(levelItems(props.deck.subject, props.level), LIBRARY_CONFIG[settings.ageGroup]);
}

function sync() {
  const g = game.value;
  Object.assign(view, { index: g.index, found: [...g.found], out: [...g.out], lit: g.lit, solved: g.solved });
}

/** Mỗi hàng bay tối đa 3 cuốn; hàng lẻ bay ngược chiều. Vị trí trong hàng cố định cả lượt để sách không nhảy chỗ. */
const lanes = computed(() => {
  const books = round.value?.books ?? [];
  const count = Math.max(1, Math.ceil(books.length / 3));
  return Array.from({ length: count }, (_, lane) => books.filter((_, i) => i % count === lane));
});

/** Sách trong một hàng cách đều nhau: lùi thời điểm bắt đầu theo vị trí, mỗi hàng lệch thêm một phần khoảng cho khỏi thẳng cột. */
function flight(lane: number, slot: number, size: number) {
  const cross = config.value.crossSeconds;
  const delay = ((slot + lane / lanes.value.length) / size) * cross;
  return { animationDuration: `${cross}s`, animationDelay: `-${delay.toFixed(2)}s` };
}

const prompt = (): SpeechSegment[] =>
  round.value ? [viSegment(phrases.libraryFind), viSegment(TOPICS[round.value.topic])] : [];
const wordOf = (item: LearnItem): SpeechSegment[] => [
  termSegment(props.deck, item),
  translationSegment(item.meaningVi),
];

function replay() {
  void speaker.say(prompt());
}

const sky = ref<HTMLElement>();

/**
 * Dùng bàn phím: sách vừa chạm đúng bị gỡ khỏi trời, focus rơi về đầu trang. Đưa focus sang cuốn còn chạm được đầu tiên để
 * Tab không phải đi lại từ đầu.
 */
async function refocus(had: boolean) {
  if (!had) return;
  await nextTick();
  sky.value?.querySelector<HTMLButtonElement>('.book:not(:disabled)')?.focus();
}

async function tap(book: LibraryBook) {
  const id = book.item.id;
  const result = game.value.tap(id);
  if (result === 'ignored') return;
  const hadFocus = !!sky.value?.contains(document.activeElement);
  sync();
  fb.show(id, result === 'correct' ? 'right' : 'wrong');
  if (result === 'wrong') {
    void speaker.say([viSegment(phrases.libraryWrong), ...wordOf(book.item), ...prompt()]);
    return;
  }
  if (!view.solved) {
    void speaker.say(wordOf(book.item));
    return refocus(hadFocus);
  }
  // Tìm đủ sách của lượt: đọc xong từ cuối rồi tự sang lượt sau.
  const token = ++readBack;
  await speaker.say(wordOf(book.item));
  if (token !== readBack) return;
  if (game.value.done) return finish();
  fb.clear();
  game.value.next();
  sync();
  replay();
  await refocus(hadFocus);
}

const hintOff = computed(() => view.solved || view.lit !== null);

function hint() {
  if (hintOff.value || !useHint()) return;
  usedHint.value = true;
  game.value.hint();
  sync();
}

function finish() {
  finished.value = true;
  const g = game.value;
  const result: LevelResult = {
    ...levelIdOf(props.level),
    game: 'library',
    stars: stars.value,
    firstTry: g.firstTry,
    wrong: g.wrong,
    usedHint: usedHint.value,
  };
  // Như Ghép Đôi: chỉ ghi khi có từ tìm ra nhờ Đèn Pin
  if (g.hinted.length > 0) result.hinted = g.hinted;
  emit('finish', result);
  void speaker.say([viSegment(phrases.roundWin)]);
}

async function restart() {
  readBack++;
  game.value = newGame();
  fb.clear();
  usedHint.value = false;
  finished.value = false;
  sync();
  // Chờ màn kết quả gỡ xong rồi mới đọc.
  await nextTick();
  void speaker.say([viSegment(phrases.libraryIntro), ...prompt()]);
}

onMounted(() => {
  // Từ của màn chưa đủ 2 nhóm chủ đề (dữ liệu thiếu `topic`): về lại, không ghi sao cho màn chưa chơi.
  if (game.value.rounds.length === 0) return emit('exit');
  void speaker.say([viSegment(phrases.libraryIntro), ...prompt()]);
});
onBeforeUnmount(() => {
  readBack++;
  speaker.stop();
});

function stateOf(id: string): 'out' | 'hint' | null {
  if (view.out.includes(id)) return 'out';
  return view.lit === id ? 'hint' : null;
}
</script>

<template>
  <div class="library" :class="{ little: isLittle(settings.ageGroup) }">
    <GameHud
      title="Thư Viện Bay"
      :progress="{ value: view.index + 1, fill: view.index, max: game.rounds.length }"
      :replay="round ? 'library-replay' : undefined"
      :replay-disabled="view.solved"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <template v-if="round" #hint>
        <HintButton data-testid="library-hint" :disabled="hintOff" @use="hint" />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="stars"
      :message="`Bạn tìm đủ sách của ${game.rounds.length} lượt, chạm nhầm ${game.mistakes} lần.`"
      @again="restart"
      @exit="$emit('exit')"
    />

    <div v-else-if="round" class="board">
      <p class="ask" data-testid="library-topic" :data-topic="round.topic" aria-live="polite">
        <span aria-hidden="true">📚</span>
        <span>Tìm sách về nhóm</span>
        <strong class="topic">{{ TOPICS[round.topic] }}</strong>
      </p>

      <ul class="shelf" aria-label="Sách đã tìm" data-testid="library-shelf">
        <li
          v-for="book in round.books.filter((b) => b.target)"
          :key="`${view.index}-${book.item.id}`"
          class="slot"
          :class="[{ filled: view.found.includes(book.item.id) }, fb.classOf(book.item.id)]"
        >
          <template v-if="view.found.includes(book.item.id)">
            <span v-if="showEmoji" class="emoji"><EmojiIcon :char="book.item.emoji" /></span>
            <span :lang="deck.termLang">{{ book.item.term }}</span>
          </template>
          <template v-else>
            <span class="empty" aria-hidden="true">?</span>
            <span class="sr-only">Chỗ trống</span>
          </template>
        </li>
      </ul>

      <div ref="sky" class="sky" :class="{ still }" role="group" aria-label="Sách đang bay" data-testid="library-sky">
        <div v-for="(lane, l) in lanes" :key="`${view.index}-${l}`" class="lane" :class="{ back: l % 2 === 1 }">
          <template v-for="(book, k) in lane" :key="`${view.index}-${book.item.id}`">
            <div
              v-if="!view.found.includes(book.item.id)"
              class="flight"
              :style="still ? undefined : flight(l, k, lane.length)"
            >
              <AnswerTile
                class="book"
                :feedback="fb.of(book.item.id)"
                :state="stateOf(book.item.id)"
                :disabled="view.solved || view.out.includes(book.item.id)"
                :data-testid="`library-book-${book.item.id}`"
                @click="tap(book)"
              >
                <span v-if="showEmoji" class="emoji"
                  ><EmojiIcon :char="book.item.emoji" :label="showTerm ? undefined : book.item.meaningVi"
                /></span>
                <span v-if="showTerm" class="term" :lang="deck.termLang">{{ book.item.term }}</span>
              </AnswerTile>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.library {
  display: grid;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4) var(--space-6);
  max-width: 880px;
  margin: 0 auto;
}
.board {
  display: grid;
  gap: var(--space-4);
}
.ask {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  font-size: var(--text-lg);
  text-align: center;
}
.topic {
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-chip);
  background: var(--sun-soft);
  font-size: var(--text-xl);
}
.shelf {
  list-style: none;
  margin: 0;
  padding: var(--space-2);
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2);
  border-bottom: 6px solid var(--edge);
  border-radius: var(--radius-chip);
  background: var(--paper);
}
.slot {
  min-width: 72px;
  min-height: 56px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-chip);
  border: 2px dashed var(--sea-200);
  font-weight: 700;
}
.slot.filled {
  border-style: solid;
  border-color: var(--success);
  background: var(--leaf-soft);
}
.empty {
  color: var(--ink-soft);
}
.sky {
  display: grid;
  gap: var(--space-3);
  padding: var(--space-3) 0;
  border-radius: var(--radius-card);
  background: var(--sky-50);
  border: 2px solid var(--sky-200);
  /* `clip` (không phải `hidden`): focus vào sách sát mép không cuộn được cả trời sang ngang */
  overflow: clip;
  --tile-min: 72px;
  --book-w: 9rem;
}
.little .sky {
  --tile-min: 96px;
  --book-w: 7rem;
}
.lane {
  position: relative;
  /* Hoạt ảnh chỉ đổi transform (không tính lại bố cục mỗi khung): quãng bay theo chiều ngang hàng, đơn vị cqw */
  container-type: inline-size;
  /* Sách bay nằm tuyệt đối trong hàng: chừa đủ chỗ cho bìa có cả hình và từ */
  min-height: calc(var(--tile-min) + 48px);
}
.flight {
  position: absolute;
  top: 0;
  left: 0;
  width: var(--book-w);
  animation-name: fly;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
}
.lane.back .flight {
  animation-direction: reverse;
}
.book {
  width: 100%;
  border-left-width: 8px;
}
.emoji {
  font-size: 2.2rem;
}
.little .book .emoji {
  font-size: 3rem;
}
.term {
  font-size: var(--text-md);
  font-weight: 700;
  /* Chỉ ngắt khi từ dài hơn cả bìa: không cắt "grandmother" giữa chừng */
  overflow-wrap: break-word;
}
/*
 * Giảm chuyển động, hoặc đang dùng bàn phím (focus thấy được trong trời): sách đứng yên thành hàng, không cuốn nào khuất ngoài
 * mép khi được focus.
 */
.sky.still,
.sky:has(.book:focus-visible) {
  padding: var(--space-3);
}
.sky:has(.book:focus-visible) .lane,
.still .lane {
  min-height: 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-3);
}
.sky:has(.book:focus-visible) .flight,
.still .flight {
  position: static;
  animation: none;
}
@keyframes fly {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(100cqw);
  }
}
</style>
