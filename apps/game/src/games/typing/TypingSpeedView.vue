<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import {
  QWERTY_ROWS,
  TYPING_LESSONS,
  TYPING_SPEED_ID,
  decks,
  learnedTypingKeys,
  letterById,
  letterNameSegment,
  numberSegments,
  phrases,
  termSegment,
  typingWords,
  validTypingBest,
  viSegment,
  type Deck,
  type LearnItem,
  type Level,
  type SpeechSegment,
} from '@study/content';
import GameHud from '../../components/GameHud.vue';
import QwertyKeyboard from '../../components/QwertyKeyboard.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import { speaker } from '../../audio';
import { playSfx } from '../../audio/sfx';
import { now } from '../../progress/clock';
import { activeDoc, saveTypingBest } from '../../progress/store';
import { gamePaused } from '../pause';
import type { LevelResult } from '../result';
import { SPEED_DURATION_MS, TypingSpeed, clockText } from './TypingSpeed';

/**
 * Thử thách tốc độ của Cây (phase-2 design §2.5): 60 giây gõ các từ chỉ gồm phím đã học, đo từ / phút và độ chính xác, kỷ
 * lục lưu trong gói (`typingBest`, gộp lấy số cao hơn). Không có sao, mã `typing-speed` không vào `levels`. `deck` / `level`
 * của App không dùng: thử thách luôn là chữ tiếng Anh.
 */
defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

const en = decks.en;
/** Phím đã học; App chỉ mở thử thách khi đã xong bài 1, vào thẳng (mã lạ) thì dùng phím của bài 1. */
const learned = learnedTypingKeys(activeDoc.value ?? { levels: {} });
const keys = learned.length > 0 ? learned : TYPING_LESSONS[0]!.newKeys;
const keySet = new Set(keys);
const locked = QWERTY_ROWS.flat().filter((k) => !keySet.has(k));

/** Từ của thử thách: từ đã duyệt chỉ gồm phím đã học; chưa có từ nào (mới học vài phím) thì gõ từng chữ. */
const items: LearnItem[] = typingWords(keys, en);
const byTerm = new Map(items.map((i) => [i.term, i]));
const pool = items.length > 0 ? items.map((i) => i.term) : keys;

const newGame = () => new TypingSpeed(pool, Math.random, () => now().getTime());
const game = shallowRef(newGame());
// Bản phản ứng của trạng thái để giao diện cập nhật
const view = reactive({ word: game.value.word, charIndex: 0, elapsed: 0, wpm: 0, started: false });
const finished = ref(false);
const newRecord = ref(false);
/** Kỷ lục đang có; số hỏng (ngoài khoảng) coi như chưa có, lần gộp sau cũng bỏ nó. */
const best = computed(() => {
  const b = activeDoc.value?.typingBest;
  return b && validTypingBest(b) ? b : null;
});
const TICK_MS = 250;
/** Từ / phút trên thanh đầu chỉ hiện sau chừng này (đầu lượt số nhảy rất cao vì thời gian còn ngắn). */
const LIVE_WPM_AFTER_MS = 5000;
let timer: ReturnType<typeof setInterval> | undefined;

const percent = (accuracy: number) => Math.round(accuracy * 100);

function sync() {
  const g = game.value;
  Object.assign(view, {
    word: g.word,
    charIndex: g.charIndex,
    elapsed: g.elapsedMs(),
    wpm: g.wpm(),
    started: g.startedAt !== null,
  });
}

/** Lời đọc của từ đang gõ: từ (kèm nghĩa) hoặc tên chữ khi chưa có từ. */
function wordSpeech(): SpeechSegment[] {
  const item = byTerm.get(view.word);
  return item ? [termSegment(en, item)] : [letterNameSegment(letterById(view.word.toUpperCase())!)];
}

const replay = () => void speaker.say(wordSpeech());

function tick() {
  sync();
  if (game.value.over) void finish();
}

function press(key: string) {
  if (finished.value || gamePaused.value) return;
  const result = game.value.press(key);
  if (result === null) return void finish();
  if (result === 'wrong') playSfx('wrong');
  sync();
}

async function finish() {
  if (finished.value) return;
  finished.value = true;
  clearInterval(timer);
  sync();
  const g = game.value;
  const result = g.result(now());
  // Không gõ đúng chữ nào (chỉ bấm sai, hoặc bấm một phím rồi để đó) thì không phải kỷ lục
  newRecord.value = g.correct > 0 && saveTypingBest(result);
  // Không có sao: App chỉ ghi ngày học (mã `typing-speed` không vào `levels`, `isStarLevel`)
  emit('finish', { levelId: TYPING_SPEED_ID, game: 'typing', stars: 0, firstTry: [], wrong: [], usedHint: false });
  await nextTick();
  void speaker.say([
    viSegment(phrases.typingSpeedTimeUp),
    viSegment(phrases.typingSpeedIs),
    ...numberSegments(result.wpm),
    viSegment(phrases.typingSpeedWpm),
    viSegment(phrases.typingSpeedAccuracy),
    ...numberSegments(percent(result.accuracy)),
    viSegment(phrases.typingSpeedPercent),
    ...(newRecord.value ? [viSegment(phrases.typingSpeedRecord)] : []),
  ]);
}

function begin() {
  timer = setInterval(tick, TICK_MS);
  void speaker.say([viSegment(phrases.typingSpeedIntro), ...wordSpeech()]);
}

async function restart() {
  game.value = newGame();
  finished.value = false;
  newRecord.value = false;
  sync();
  await nextTick();
  begin();
}

// App giữ trò (hỏi "Thoát ván này?", app bị ẩn) hoặc lớp nghỉ: đồng hồ dừng, không hết giờ sau lớp phủ
watch(gamePaused, (paused) => (paused ? game.value.pause() : game.value.resume()));

onMounted(begin);
onBeforeUnmount(() => {
  clearInterval(timer);
  speaker.stop();
});
</script>

<template>
  <div class="speed-view">
    <GameHud
      title="Thử thách tốc độ"
      back-label="← Luyện Gõ"
      :progress="{
        value: Math.round(view.elapsed / 1000),
        max: SPEED_DURATION_MS / 1000,
        text: clockText(SPEED_DURATION_MS - view.elapsed),
      }"
      :replay="finished ? undefined : 'typing-speed-replay'"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <template #stats>
        <p class="wpm" data-testid="typing-speed-wpm">
          {{ view.elapsed < LIVE_WPM_AFTER_MS ? '–' : view.wpm }} từ / phút
        </p>
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :message="`Bạn gõ ${game.wpm()} từ / phút, đúng ${percent(game.accuracy())}%.`"
      exit-label="Về Luyện Gõ"
      @again="restart"
      @exit="$emit('exit')"
    >
      <p v-if="newRecord" class="record" data-testid="typing-speed-record">🏆 Kỷ lục mới!</p>
      <p v-else-if="best" class="record" data-testid="typing-speed-best">
        Kỷ lục: {{ best.wpm }} từ / phút, đúng {{ percent(best.accuracy) }}%
      </p>
    </ResultPanel>

    <template v-else>
      <p v-if="!view.started" class="start" data-testid="typing-speed-start">Bấm phím đầu tiên là đồng hồ chạy.</p>
      <p class="word" lang="en" :data-word="view.word" data-testid="typing-speed-word">
        <span class="sr-only">{{ view.word }}</span>
        <span
          v-for="(c, i) in view.word"
          :key="i"
          class="char"
          :class="{ done: i < view.charIndex, now: i === view.charIndex }"
          aria-hidden="true"
          >{{ c }}</span
        >
      </p>
      <QwertyKeyboard :highlight="null" :disabled="locked" @press="press" />
    </template>
  </div>
</template>

<style scoped>
.speed-view {
  display: grid;
  gap: var(--space-3);
  padding: 12px 16px 24px;
  max-width: 880px;
  margin: 0 auto;
}
.wpm {
  margin: 0;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.start {
  margin: 0;
  text-align: center;
  color: var(--ink-soft);
}
.word {
  margin: 0;
  min-height: 120px;
  display: flex;
  justify-content: center;
  align-items: center;
  font-family: var(--font-little-en);
  font-size: 2.6rem;
  font-weight: 800;
  letter-spacing: 0.08em;
}
.char {
  color: var(--ink-soft);
}
.char.done {
  color: var(--success);
}
.char.now {
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 6px;
}
.record {
  margin: 0;
  font-weight: 800;
}
</style>
