<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import {
  isLittle,
  findKana,
  kanaSegment,
  loadKanaStrokes,
  phrases,
  termSegment,
  translationSegment,
  viSegment,
  type Deck,
  type KanaStrokes,
  type Level,
  type SpeechSegment,
} from '@study/content';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import { speaker } from '../../audio';
import { settings } from '../../settings';
import { KANA_CONFIG } from '../ageConfig';
import { useHint } from '../hints';
import { levelIdOf, type LevelResult } from '../result';
import { exampleWord } from './exampleWord';
import TraceBoard from '../trace/TraceBoard.vue';
import { KanaTrace } from './KanaTrace';
import type { Point } from './strokeMatch';

const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

/** Thời gian khen một chữ vừa tô xong trước khi sang chữ sau. */
const CELEBRATE_MS = 1200;
/** Thời gian nét mờ đi sau khi vẽ sai. */
const FADE_MS = 500;
/** Mỗi nét trong hoạt ảnh thứ tự nét (cũng là thời gian hiện nét mẫu của Đèn Pin). */
const STROKE_MS = 700;

let chars: KanaStrokes[] = [];
const game = shallowRef(new KanaTrace([], 0));
const view = reactive({
  ready: false,
  index: 0,
  strokeIndex: 0,
  finished: false,
  usedHint: false,
  /** Nét vừa sai: mũi tên nhấp nháy (nhóm Cây: mũi tên chỉ hiện sau khi sai). */
  wrongStroke: false,
  /** Chữ vừa tô xong, đang khen. */
  celebrating: null as KanaStrokes | null,
  /** Nét đang hiện lại theo Đèn Pin. */
  hintStroke: -1,
  /** Đang chạy hoạt ảnh cả chữ theo thứ tự nét. */
  replaying: false,
});
const fading = ref<Point[] | null>(null);

const shown = computed(() => view.celebrating ?? game.value.chars[view.index]);
const busy = computed(() => view.celebrating !== null || view.finished);
const expected = computed(() => (busy.value ? undefined : shown.value?.strokes[view.strokeIndex]));
const showArrow = computed(() => KANA_CONFIG[settings.ageGroup].arrowsAlways || view.wrongStroke);

let alive = true;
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

/** Lời đọc khi vào một chữ: tên chữ, rồi một từ ví dụ bắt đầu bằng chữ đó (nếu bộ từ có) cùng nghĩa của từ. */
function charSegments(char: string): SpeechSegment[] {
  const word = exampleWord(props.deck.items, char);
  return [kanaSegment(char), ...(word ? [termSegment(props.deck, word), translationSegment(word.meaningVi)] : [])];
}

function start() {
  clearTimers();
  game.value = new KanaTrace(chars, KANA_CONFIG[settings.ageGroup].tolerance);
  Object.assign(view, {
    finished: false,
    usedHint: false,
    wrongStroke: false,
    celebrating: null,
    hintStroke: -1,
    replaying: false,
  });
  fading.value = null;
  sync();
  const first = game.value.current;
  void speaker.say([viSegment(phrases.kanaIntro), ...(first ? charSegments(first.char) : [])]);
}

function submit(points: Point[]) {
  const char = game.value.current!;
  const result = game.value.submitStroke(points);
  if (result === 'wrong') {
    view.wrongStroke = true;
    fading.value = points;
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => (fading.value = null), FADE_MS);
    void speaker.say([viSegment(phrases.kanaStrokeWrong)]);
    return;
  }
  view.wrongStroke = false;
  view.hintStroke = -1;
  if (result === 'ok') return sync();
  if (result === 'done') {
    sync();
    view.finished = true;
    void speaker.say([kanaSegment(char.char), viSegment(phrases.kanaDone)]);
    finish();
    return;
  }
  // Xong một chữ: giữ chữ vừa tô trên bảng để khen, rồi mới sang chữ sau.
  view.celebrating = char;
  void speaker.say([kanaSegment(char.char)]);
  celebrateTimer = setTimeout(() => {
    view.celebrating = null;
    sync();
    void speaker.say(charSegments(game.value.current!.char));
  }, CELEBRATE_MS);
}

function hint() {
  if (!useHint()) return;
  view.usedHint = true;
  view.hintStroke = game.value.hint();
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => (view.hintStroke = -1), STROKE_MS * 2);
}

function replay() {
  view.replaying = true;
  clearTimeout(replayTimer);
  replayTimer = setTimeout(() => (view.replaying = false), STROKE_MS * (shown.value!.strokes.length + 1));
}

function finish() {
  const g = game.value;
  emit('finish', {
    ...levelIdOf(props.level),
    game: 'kana',
    stars: g.stars(view.usedHint),
    firstTry: [...g.firstTry],
    wrong: [...g.wrong],
    usedHint: view.usedHint,
  });
}

onMounted(async () => {
  const all = await loadKanaStrokes();
  if (!alive) return;
  chars = (props.level.kana ?? []).map((c) => findKana(all, c)).filter((k): k is KanaStrokes => k !== undefined);
  view.ready = true;
  start();
});
onBeforeUnmount(() => {
  alive = false;
  clearTimers();
  speaker.stop();
});
</script>

<template>
  <div class="kana" :class="[settings.ageGroup, { little: isLittle(settings.ageGroup) }]" :data-ready="view.ready">
    <GameHud
      title="Vẽ Kana"
      :progress="{ value: Math.min(view.index + 1, game.chars.length), fill: view.index, max: game.chars.length }"
      @exit="$emit('exit')"
    >
      <template v-if="shown && !view.finished" #hint>
        <HintButton data-testid="kana-hint" :disabled="busy || view.hintStroke >= 0" @use="hint" />
      </template>
    </GameHud>

    <p v-if="view.ready && game.chars.length === 0" class="empty">Màn này chưa có chữ để tô.</p>

    <ResultPanel
      v-else-if="view.finished"
      :stars="game.stars(view.usedHint)"
      :message="`Bạn tô xong ${game.chars.length} chữ, vẽ sai ${game.mistakes} nét.`"
      @again="start"
      @exit="$emit('exit')"
    />

    <template v-else-if="shown">
      <div class="tools">
        <p class="char" data-testid="kana-char" lang="ja">
          {{ shown.char }} <small>{{ shown.romaji }}</small>
        </p>
        <button type="button" class="tool" data-testid="kana-replay" :disabled="view.replaying" @click="replay">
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
        prefix="kana"
        :little="isLittle(settings.ageGroup)"
        @stroke="submit"
      />
      <p v-if="view.celebrating" class="cheer" aria-live="polite">Giỏi lắm!</p>
    </template>
  </div>
</template>

<style scoped>
.kana {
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
  font-size: 2.2rem;
  font-weight: 700;
}
.char small {
  font-size: 1rem;
  color: var(--ink-soft);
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
