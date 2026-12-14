<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue';
import {
  FINGER_NAMES_VI,
  QWERTY_ROWS,
  TYPING_LESSONS,
  decks,
  keysUpTo,
  isLittle,
  letterById,
  letterNameSegment,
  lessonWords,
  numberSegments,
  phrases,
  termSegment,
  translationSegment,
  typingLesson,
  viSegment,
  type Deck,
  type Level,
  type SpeechSegment,
} from '@study/content';
import EmojiIcon from '../../components/EmojiIcon.vue';
import GameHud from '../../components/GameHud.vue';
import HintButton from '../../components/HintButton.vue';
import QwertyKeyboard from '../../components/QwertyKeyboard.vue';
import ResultPanel from '../../components/ResultPanel.vue';
import { speaker } from '../../audio';
import { playSfx } from '../../audio/sfx';
import { now } from '../../progress/clock';
import { activeDoc, progress, saveLessonTime } from '../../progress/store';
import { settings } from '../../settings';
import { TYPING_CONFIG } from '../ageConfig';
import { FEEDBACK_MS } from '../feedback';
import { useHint } from '../hints';
import type { LevelResult } from '../result';
import { TypingGame } from './TypingGame';
import { clockText } from './TypingSpeed';

/**
 * Màn một bài Luyện gõ (phase-2 design §2.4): Tomo đọc chữ (tên chữ tiếng Anh, P2-Q6) hoặc từ, trẻ bấm phím thật hoặc phím
 * trên màn. Sai không trừ gì: phím đúng nhấp nháy, Tomo đọc lại chữ (P2-Q8). Phím không phải `LearnItem` nên `finish` có
 * `firstTry` / `wrong` rỗng (không tạo thẻ ôn, Yêu cầu 1.5). `deck` của App không dùng: bài gõ luôn là chữ tiếng Anh.
 */
const props = defineProps<{ deck: Deck; level: Level }>();
const emit = defineEmits<{ exit: []; finish: [result: LevelResult] }>();

const en = decks.en;
const lesson = typingLesson(props.level.id) ?? TYPING_LESSONS[0]!;
/** Phím chưa học vẫn hiện để trẻ thấy vị trí, nhưng không bấm được. */
const learned = new Set(keysUpTo(lesson.id));
const locked = QWERTY_ROWS.flat().filter((k) => !learned.has(k));

/** Từ người chơi đã gặp ở đảo (id thẻ có bộ đếm) đứng trước trong bài từ (P2-Q7). */
function seenItems(): Set<string> {
  const doc = activeDoc.value;
  return new Set(doc ? Object.values(doc.byDevice).flatMap((c) => Object.keys(c.items)) : []);
}

function newGame(): TypingGame {
  const words = lessonWords(lesson, en, seenItems());
  return new TypingGame(lesson, words, TYPING_CONFIG[settings.ageGroup], Math.random, () => now().getTime());
}

/**
 * Đồng hồ của Chồi (design §2.5, A-3): bật ở góc Luyện Gõ; chỉ hiện thời gian và kỷ lục giờ của bài, sao vẫn theo lỗi.
 * Đọc một lần lúc vào bài.
 */
const clockOn = settings.ageGroup === 'choi' && progress.typingClock.on;
const CLOCK_TICK_MS = 250;
const clockBest = ref<number | null>(progress.typingClock.best[lesson.id] ?? null);
const elapsed = ref(0);
const newRecord = ref(false);
let clockTimer: ReturnType<typeof setInterval> | undefined;

function startClock() {
  elapsed.value = 0;
  if (clockOn) clockTimer = setInterval(() => (elapsed.value = game.value.elapsedMs()), CLOCK_TICK_MS);
}

/** Dừng đồng hồ và ghi kỷ lục giờ của bài; trả lời đọc thời gian (đồng hồ tắt thì rỗng). */
function stopClock(): SpeechSegment[] {
  clearInterval(clockTimer);
  if (!clockOn) return [];
  const ms = game.value.elapsedMs();
  elapsed.value = ms;
  newRecord.value = saveLessonTime(lesson.id, ms);
  if (newRecord.value) clockBest.value = ms;
  return [
    viSegment(phrases.typingTimeIs),
    ...numberSegments(Math.round(ms / 1000)),
    viSegment(phrases.typingSeconds),
    ...(newRecord.value ? [viSegment(phrases.typingTimeRecord)] : []),
  ];
}

const game = shallowRef(newGame());
// Bản phản ứng của trạng thái bài để giao diện cập nhật.
const view = reactive({ turnIndex: 0, charIndex: 0, hinted: null as string | null });
const finished = ref(false);
/** Phím đúng đang được chỉ sau một lần gõ sai (bài từ): sáng tới khi gõ đúng. */
const shown = ref<string | null>(null);
/** Phím sáng đang nhấp nháy (vừa gõ sai). */
const blinking = ref(false);
let blinkTimer: ReturnType<typeof setTimeout> | undefined;

/** Bài có từ (bài 'words' có từ trong vùng đã duyệt); bài từ chưa có từ nào thì chơi như bài phím. */
const wordMode = computed(() => game.value.turns[0]?.item !== undefined);
const turn = computed(() => game.value.turns[view.turnIndex] ?? null);
const target = computed(() => turn.value?.text[view.charIndex] ?? null);
/**
 * Phím sáng: bài phím luôn sáng phím cần gõ (Yêu cầu 2.1). Bài từ là phần phải nhớ: chỉ sáng khi dùng Đèn Pin hoặc vừa gõ
 * sai (phase-2 design §2.4).
 */
const highlight = computed(() => (wordMode.value ? (view.hinted ?? shown.value) : target.value));

function sync() {
  const g = game.value;
  Object.assign(view, { turnIndex: g.turnIndex, charIndex: g.charIndex, hinted: g.hinted });
}

/** Tên chữ tiếng Anh theo giọng đang chọn (âm thanh của góc chữ cái, P2-Q6). */
function letterName(key: string): SpeechSegment {
  return letterNameSegment(letterById(key.toUpperCase())!);
}

/** Lời của lượt đang gõ: bài phím đọc tên chữ (lần đầu gặp thêm "Tìm phím" và ngón); bài từ đọc từ và nghĩa. */
function prompt(): SpeechSegment[] {
  const t = turn.value;
  if (!t) return [];
  if (t.item) return [termSegment(en, t.item), translationSegment(t.item.meaningVi)];
  if (!t.firstMeet) return [letterName(t.text)];
  return [viSegment(phrases.typingFindKey), letterName(t.text), viSegment(FINGER_NAMES_VI[game.value.finger()!])];
}

const intro = () => viSegment(wordMode.value ? phrases.typingWordsIntro : phrases.typingIntro);

function replay() {
  void speaker.say(prompt());
}

function blink() {
  blinking.value = true;
  clearTimeout(blinkTimer);
  blinkTimer = setTimeout(() => (blinking.value = false), FEEDBACK_MS);
}

async function press(key: string) {
  const before = game.value.turnIndex;
  const wanted = target.value!;
  const result = game.value.press(key);
  sync();
  if (result === 'wrong') {
    shown.value = wanted;
    blink();
    playSfx('wrong');
    void speaker.say([viSegment(phrases.typingFindKey), letterName(wanted)]);
    return;
  }
  shown.value = null;
  if (game.value.turnIndex === before) return;
  playSfx('correct');
  if (game.value.over) return finish();
  // Chờ phím vừa bấm nảy xong một nhịp vẽ rồi đọc lượt mới
  await nextTick();
  replay();
}

function hint() {
  if (!target.value || !useHint()) return;
  game.value.showHint();
  sync();
}

async function finish() {
  finished.value = true;
  const time = stopClock();
  const g = game.value;
  // Phím không phải `LearnItem`, từ của bài gõ không tạo thẻ ôn (Yêu cầu 1.5)
  const result: LevelResult = {
    // Mã bài thật (không phải mã đã nhận): mã lạ chơi bài 1 thì cũng ghi vào bài 1, không thêm khoá lạ vào gói đồng bộ
    levelId: lesson.id,
    game: 'typing',
    stars: g.stars(),
    firstTry: [],
    wrong: [],
    usedHint: g.usedHint,
  };
  emit('finish', result);
  await nextTick();
  void speaker.say([viSegment(phrases.roundWin), ...time]);
}

async function restart() {
  game.value = newGame();
  shown.value = null;
  finished.value = false;
  newRecord.value = false;
  startClock();
  sync();
  await nextTick();
  void speaker.say([intro(), ...prompt()]);
}

onMounted(() => {
  startClock();
  void speaker.say([intro(), ...prompt()]);
});
onBeforeUnmount(() => {
  clearTimeout(blinkTimer);
  clearInterval(clockTimer);
  speaker.stop();
});
</script>

<template>
  <div class="typing-view" :class="{ little: isLittle(settings.ageGroup) }">
    <GameHud
      title="Luyện Gõ"
      back-label="← Luyện Gõ"
      :progress="{
        value: Math.min(view.turnIndex + 1, game.turns.length),
        fill: view.turnIndex,
        max: game.turns.length,
      }"
      :replay="finished ? undefined : 'typing-replay'"
      @exit="$emit('exit')"
      @replay="replay"
    >
      <!-- Bài phím: phím cần gõ đã sáng sẵn nên không có Đèn Pin -->
      <template v-if="!finished && wordMode" #hint>
        <HintButton data-testid="typing-hint" :disabled="highlight !== null" @use="hint" />
      </template>
    </GameHud>

    <ResultPanel
      v-if="finished"
      :stars="game.stars()"
      :message="`Bạn gõ đúng ${game.total} chữ, sai ${game.mistakes} lần.`"
      exit-label="Về Luyện Gõ"
      @again="restart"
      @exit="$emit('exit')"
    >
      <p v-if="clockOn" class="time" data-testid="typing-time">
        ⏱️ Thời gian {{ clockText(elapsed) }}
        <strong v-if="newRecord" data-testid="typing-time-record">· Kỷ lục mới!</strong>
      </p>
    </ResultPanel>

    <template v-else-if="turn">
      <!-- Đồng hồ của Chồi: thời gian chạy từ phím đầu, kèm kỷ lục giờ của bài (A-3) -->
      <p v-if="clockOn" class="clock" data-testid="typing-clock">
        <span aria-hidden="true">⏱️</span> {{ clockText(elapsed) }}
        <span v-if="clockBest !== null" class="best" data-testid="typing-clock-best"
          >· Kỷ lục {{ clockText(clockBest) }}</span
        >
      </p>
      <section class="prompt" aria-live="polite" data-testid="typing-prompt">
        <template v-if="turn.item">
          <span class="emoji" aria-hidden="true"><EmojiIcon :char="turn.item.emoji" /></span>
          <p class="word" lang="en" :data-word="turn.text" data-testid="typing-word">
            <span class="sr-only">{{ turn.text }}</span>
            <span
              v-for="(c, i) in turn.text"
              :key="i"
              class="char"
              :class="{ done: i < view.charIndex, now: i === view.charIndex }"
              aria-hidden="true"
              >{{ c }}</span
            >
          </p>
          <p v-if="settings.showVietnamese" class="meaning">{{ turn.item.meaningVi }}</p>
        </template>
        <p v-else class="letter" lang="en" data-testid="typing-letter">{{ turn.text.toUpperCase() }}</p>
      </section>

      <div class="keys" :class="{ blink: blinking }" data-testid="typing-keys">
        <QwertyKeyboard :highlight="highlight" fingers :disabled="locked" @press="press" />
      </div>
    </template>
  </div>
</template>

<style scoped>
.typing-view {
  display: grid;
  gap: var(--space-3);
  padding: 12px 16px 24px;
  max-width: 880px;
  margin: 0 auto;
}
.prompt {
  display: grid;
  justify-items: center;
  gap: var(--space-2);
  min-height: 120px;
  align-content: center;
}
.letter {
  margin: 0;
  font-family: var(--font-little-en);
  font-size: 4.5rem;
  font-weight: 800;
  line-height: 1;
}
.emoji {
  font-size: 3rem;
}
.word {
  margin: 0;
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
.meaning {
  margin: 0;
  color: var(--ink-soft);
}
.clock {
  margin: 0;
  justify-self: center;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.clock .best,
.time {
  color: var(--ink-soft);
  font-weight: 700;
}
.time {
  margin: 0;
}
/* Vừa gõ sai: phím đúng (đang sáng) nhấp nháy (P2-Q8) */
.keys.blink :deep(.key.lit) {
  animation: key-blink calc(var(--dur-appear) * 1.5) ease-in-out 3;
}
@keyframes key-blink {
  50% {
    opacity: 0.35;
  }
}
@media (prefers-reduced-motion: reduce) {
  .keys.blink :deep(.key.lit) {
    animation: none;
    outline: 4px solid var(--sun);
  }
}
</style>
