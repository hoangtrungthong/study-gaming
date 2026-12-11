<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import {
  findLetterStrokes,
  isLittle,
  letterById,
  letterItemId,
  letterNameSegment,
  letterSegments,
  loadLetterStrokes,
  phrases,
  viSegment,
  type AlphabetLetter,
  type Deck,
  type Level,
  type SpeechSegment,
  type TraceChar,
} from '@study/content';
import EmojiIcon from '../../components/EmojiIcon.vue';
import GameHud from '../../components/GameHud.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { TRACE_CONFIG } from '../ageConfig';
import type { Point } from '../kana/strokeMatch';
import { levelIdOf, type LevelResult } from '../result';
import TraceBoard from './TraceBoard.vue';
import { TraceGame } from './TraceGame';

/**
 * Tô Chữ (alphabet design §7.1): mỗi chữ của màn tô chữ hoa rồi chữ thường (AB-3). Xong chữ hoa: đọc tên chữ, nhắc tô chữ
 * thường; xong chữ thường: hiện hình từ ví dụ và đọc "B … ball". Sai: Tomo nhắc, vẽ lại nét đó; sai 2 lần một nét thì nét
 * mẫu tự nháy (AB-Q5 (a): không Đèn Pin).
 */
const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

/** Thời gian khen một hình vừa tô xong trước khi sang hình sau. */
const CELEBRATE_MS = 1600;
/** Thời gian nét sai mờ đi. */
const FADE_MS = 500;
/** Mỗi nét trong hoạt ảnh thứ tự nét (cũng là thời gian nét mẫu nháy). */
const STROKE_MS = 700;
/** Sai bấy nhiêu lần ở một nét thì nét mẫu tự hiện. */
const DEMO_AFTER = 2;

const game = shallowRef(new TraceGame<TraceChar>([], 0));
const view = reactive({
  ready: false,
  index: 0,
  strokeIndex: 0,
  finished: false,
  wrongStroke: false,
  celebrating: null as TraceChar | null,
  hintStroke: -1,
  replaying: false,
});
const fading = ref<Point[] | null>(null);

const letterOf = (c: TraceChar | undefined): AlphabetLetter | undefined =>
  c ? letterById(c.char.toUpperCase()) : undefined;
const shown = computed(() => view.celebrating ?? game.value.chars[view.index]);
const shownLetter = computed(() => letterOf(shown.value));
/** Vừa tô xong chữ thường: hiện hình từ ví dụ. */
const showWord = computed(() => view.celebrating !== null && view.celebrating.char === shownLetter.value?.lower);
const busy = computed(() => view.celebrating !== null || view.finished);
const expected = computed(() => (busy.value ? undefined : shown.value?.strokes[view.strokeIndex]));
const showArrow = computed(() => TRACE_CONFIG[settings.ageGroup].arrowsAlways || view.wrongStroke);

let alive = true;
/** Tăng mỗi lần chơi lại / rời màn: lời khen đang chờ của lượt cũ không chuyển hình nữa. */
let turn = 0;
let celebrateTimer: ReturnType<typeof setTimeout> | undefined;
let fadeTimer: ReturnType<typeof setTimeout> | undefined;
let hintTimer: ReturnType<typeof setTimeout> | undefined;
let replayTimer: ReturnType<typeof setTimeout> | undefined;

function clearTimers() {
  clearTimeout(celebrateTimer);
  clearTimeout(fadeTimer);
  clearTimeout(hintTimer);
  clearTimeout(replayTimer);
}

function sync() {
  view.index = game.value.index;
  view.strokeIndex = game.value.strokeIndex;
}

/** Các hình phải tô: mỗi chữ của màn hai hình, hoa rồi thường. */
async function loadChars(): Promise<TraceChar[]> {
  const all = await loadLetterStrokes();
  return (props.level.letters ?? [])
    .map((u) => letterById(u))
    .filter((l): l is AlphabetLetter => l !== undefined)
    .flatMap((l) => [findLetterStrokes(all, l.upper), findLetterStrokes(all, l.lower)])
    .filter((c): c is TraceChar => c !== undefined);
}

function start() {
  turn++;
  clearTimers();
  game.value = new TraceGame(game.value.chars, TRACE_CONFIG[settings.ageGroup].tolerance);
  Object.assign(view, { finished: false, wrongStroke: false, celebrating: null, hintStroke: -1, replaying: false });
  fading.value = null;
  sync();
  const first = letterOf(game.value.current);
  void speaker.say([viSegment(phrases.traceIntro), ...(first ? letterSegments(first) : [])]);
}

function showDemo() {
  view.hintStroke = game.value.hint();
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => (view.hintStroke = -1), STROKE_MS * 2);
}

function submit(points: Point[]) {
  const char = game.value.current!;
  const result = game.value.submitStroke(points);
  if (result === 'wrong') {
    view.wrongStroke = true;
    fading.value = points;
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => (fading.value = null), FADE_MS);
    void speaker.say([viSegment(phrases.traceWrong)]);
    if (game.value.strokeMistakes >= DEMO_AFTER) showDemo();
    return;
  }
  view.wrongStroke = false;
  view.hintStroke = -1;
  if (result === 'ok') return sync();
  const letter = letterOf(char)!;
  const isUpper = char.char === letter.upper;
  // Xong một hình: giữ hình vừa tô trên bảng để khen (xong chữ thường thì hiện hình từ ví dụ), đọc xong lời khen và ít
  // nhất `CELEBRATE_MS` rồi mới sang hình sau / bảng kết quả, để "A … apple" không bị lời của hình sau cắt ngang.
  view.celebrating = char;
  const praise = isUpper ? [letterNameSegment(letter), viSegment(phrases.traceLower)] : letterSegments(letter);
  void celebrate(praise, result === 'done', isUpper);
}

async function celebrate(praise: SpeechSegment[], last: boolean, isUpper: boolean) {
  const mine = turn;
  await Promise.all([
    speaker.say(praise),
    new Promise((resolve) => (celebrateTimer = setTimeout(resolve, CELEBRATE_MS))),
  ]);
  if (!alive || mine !== turn) return;
  view.celebrating = null;
  sync();
  if (last) {
    view.finished = true;
    finish();
    void speaker.say([viSegment(phrases.roundWin)]);
    return;
  }
  // Sang chữ mới (sau chữ thường): đọc chữ đó
  if (!isUpper) void speaker.say(letterSegments(letterOf(game.value.current)!));
}

function replay() {
  view.replaying = true;
  clearTimeout(replayTimer);
  replayTimer = setTimeout(() => (view.replaying = false), STROKE_MS * (shown.value!.strokes.length + 1));
}

/** Kết quả theo chữ (`en-letter-b`): đúng ngay khi cả hoa và thường đều không sai nét nào. */
function finish() {
  const g = game.value;
  const idOf = (c: string) => letterItemId(letterById(c.toUpperCase())!);
  const wrong = [...new Set(g.wrong.map(idOf))];
  const firstTry = [...new Set(g.firstTry.map(idOf))].filter((id) => !wrong.includes(id));
  emit('finish', { ...levelIdOf(props.level), game: 'trace', stars: g.stars(false), firstTry, wrong, usedHint: false });
}

onMounted(async () => {
  const chars = await loadChars();
  if (!alive) return;
  game.value = new TraceGame(chars, 0);
  view.ready = true;
  start();
});
onBeforeUnmount(() => {
  alive = false;
  turn++;
  clearTimers();
  speaker.stop();
});
</script>

<template>
  <div class="trace" :class="{ little: isLittle(settings.ageGroup) }" :data-ready="view.ready">
    <GameHud
      title="Tô Chữ"
      :progress="{ value: Math.min(view.index + 1, game.chars.length), fill: view.index, max: game.chars.length }"
      @exit="$emit('exit')"
    />

    <p v-if="view.ready && game.chars.length === 0" class="empty">Màn này chưa có chữ để tô.</p>

    <ResultPanel
      v-else-if="view.finished"
      :stars="game.stars(false)"
      :message="`Bạn tô xong ${game.chars.length} chữ, vẽ sai ${game.mistakes} nét.`"
      @again="start"
      @exit="$emit('exit')"
    />

    <template v-else-if="shown">
      <div class="tools">
        <p class="char" data-testid="trace-char" lang="en">{{ shown.char }}</p>
        <p v-if="showWord" class="word" data-testid="trace-word" aria-live="polite">
          <span aria-hidden="true"><EmojiIcon :char="shownLetter!.word.emoji" /></span>
          <span lang="en">{{ shownLetter!.word.term }}</span>
        </p>
        <button
          type="button"
          class="tool"
          data-testid="trace-replay"
          :disabled="view.replaying || busy"
          @click="replay"
        >
          🔁 Xem thứ tự nét
        </button>
      </div>

      <TraceBoard
        :char="shown"
        :stroke-index="view.strokeIndex"
        :expected="expected"
        :show-arrow="showArrow"
        :blink="view.wrongStroke"
        :celebrating="view.celebrating !== null"
        :hint-stroke="view.hintStroke"
        :replaying="view.replaying"
        :fading="fading"
        :busy="busy"
        :label="`Bảng tô chữ ${shown.char}, nét ${view.strokeIndex + 1} trên ${shown.strokes.length}`"
        prefix="trace"
        :little="isLittle(settings.ageGroup)"
        @stroke="submit"
      />
      <p v-if="view.celebrating" class="cheer" aria-live="polite">Giỏi lắm!</p>
    </template>
  </div>
</template>

<style scoped>
.trace {
  display: grid;
  gap: 12px;
  padding: 12px 16px 24px;
  max-width: 560px;
  margin: 0 auto;
}
.tools {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.char {
  margin: 0 auto 0 0;
  font-family: var(--font-little-en);
  font-size: 2.6rem;
  font-weight: 700;
}
.word {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 1.4rem;
  font-weight: 700;
}
.word span:first-child {
  font-size: 2.4rem;
}
.tool {
  min-height: 48px;
  padding: 0 14px;
  border-radius: 24px;
  border: 2px solid var(--edge);
  background: var(--paper);
  font: inherit;
  cursor: pointer;
}
.tool:disabled {
  border-style: dashed;
  color: var(--ink-soft);
  cursor: default;
}
.cheer {
  margin: 0;
  text-align: center;
  font-size: 1.4rem;
  font-weight: 700;
  color: var(--success);
}
.empty {
  text-align: center;
}
</style>
