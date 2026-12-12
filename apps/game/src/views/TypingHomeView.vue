<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import {
  TYPING_LESSONS,
  isLittle,
  learnedTypingKeys,
  validTypingBest,
  nextTypingLesson,
  numberSegments,
  phrases,
  typingStates,
  viSegment,
  type SpeechSegment,
  type TypingLessonInfo,
} from '@study/content';
import { speaker } from '../audio';
import UiButton from '../components/UiButton.vue';
import { readLabel } from '../components/readLabel';
import { activeDoc, progress, setTypingClock } from '../progress/store';
import { settings } from '../settings';

/**
 * Góc Luyện Gõ (phase-2 design §2.1): Tomo, nút "Chơi" vào bài kế tiếp, dải bài theo thứ tự (bài xong có sao, bài kế tiếp
 * mở, bài sau khoá; bài đã xong chơi lại được). Nhóm Mầm nghe tên nút rồi mới chuyển (Yêu cầu 11.2, như trang chủ).
 * Tốc độ (design §2.5, P2-Q8): Chồi có công tắc "Đếm giờ" (mặc định tắt); Cây có "Thử thách tốc độ" kèm kỷ lục; Mầm không
 * có đồng hồ.
 */
const emit = defineEmits<{ play: [lessonId: string]; speed: []; back: [] }>();

/** Chờ tối đa chừng này cho lời đọc tên nút, để giọng hỏng không giữ bé. */
const LABEL_MAX_MS = 1500;

const states = computed(() => typingStates(activeDoc.value ?? { levels: {} }));
const next = computed(() => nextTypingLesson(activeDoc.value ?? { levels: {} }));
/** Kỷ lục đang có; số hỏng (ngoài khoảng) coi như chưa có. */
const best = computed(() => {
  const b = activeDoc.value?.typingBest;
  return b && validTypingBest(b) ? b : null;
});

let leaving = false;
let alive = true;

/** Mầm nghe `label` rồi mới `act`; bấm lại trong lúc đọc thì bỏ qua. Nhóm khác làm ngay. */
async function readThen(label: SpeechSegment[], act: () => void): Promise<void> {
  if (!isLittle(settings.ageGroup)) {
    act();
    return;
  }
  if (leaving) return;
  leaving = true;
  const heard = await readLabel(() => speaker.say(label), LABEL_MAX_MS);
  leaving = false;
  if (alive && heard) act();
}

/** "Chơi": bài kế tiếp; xong hết thì gõ lại bài tổng hợp (bài cuối). */
function play() {
  const id = next.value;
  if (id) void readThen([viSegment(phrases.buttonPlay)], () => emit('play', id));
  else void readThen([viSegment(phrases.typingAllDone)], () => emit('play', TYPING_LESSONS.at(-1)!.id));
}

const back = () => void readThen([viSegment(phrases.buttonBack)], () => emit('back'));

const lessonNumber = (info: TypingLessonInfo) => TYPING_LESSONS.indexOf(info.lesson) + 1;

function openLesson(info: TypingLessonInfo) {
  // Bài khoá vẫn chạm được để Tomo nói vì sao (như màn khoá trên bản đồ), không mở
  if (info.state === 'locked') {
    void speaker.say([viSegment(phrases.typingLocked)]);
    return;
  }
  void readThen([viSegment(phrases.typingLesson), ...numberSegments(lessonNumber(info))], () =>
    emit('play', info.lesson.id),
  );
}

const keysText = (info: TypingLessonInfo) =>
  info.lesson.kind === 'words' ? 'Từ' : info.lesson.newKeys.map((k) => k.toUpperCase()).join(' ');

function ariaOf(info: TypingLessonInfo): string {
  const what =
    info.lesson.kind === 'words' ? 'gõ từ' : `phím ${info.lesson.newKeys.map((k) => k.toUpperCase()).join(', ')}`;
  const tail = info.state === 'locked' ? 'khoá' : info.state === 'done' ? `${info.stars} sao` : 'bài kế tiếp';
  return `Bài ${lessonNumber(info)}: ${what}, ${tail}`;
}

function toggleClock() {
  // Chưa có hồ sơ thì không có chỗ lưu công tắc
  if (progress.activeProfileId === null) return;
  const on = !progress.typingClock.on;
  setTypingClock(on);
  void speaker.say([viSegment(on ? phrases.typingClockOn : phrases.typingClockOff)]);
}

/** Thử thách dùng từ của phím đã học: chưa xong bài nào thì Tomo nói vì sao, không mở. */
function speed() {
  if (learnedTypingKeys(activeDoc.value ?? { levels: {} }).length === 0) {
    void speaker.say([viSegment(phrases.typingSpeedLocked)]);
    return;
  }
  emit('speed');
}

onMounted(() => void speaker.say([viSegment(phrases.typingHello)]));
onBeforeUnmount(() => {
  alive = false;
  speaker.stop();
});
</script>

<template>
  <main class="typing-home">
    <header class="hero">
      <button class="back" type="button" data-testid="typing-home-back" @click="back">
        ← {{ phrases.buttonBack }}
      </button>
      <h1 tabindex="-1">Luyện Gõ</h1>
      <button
        class="tomo"
        type="button"
        aria-label="Tomo chào bạn"
        @click="speaker.say([viSegment(phrases.typingHello)])"
      >
        🤖
      </button>
    </header>

    <UiButton variant="primary" big class="play" data-testid="typing-play" @click="play">
      <span aria-hidden="true">▶</span> {{ phrases.buttonPlay }}
    </UiButton>

    <button
      v-if="settings.ageGroup === 'choi'"
      type="button"
      class="clock-switch"
      role="switch"
      :aria-checked="progress.typingClock.on ? 'true' : 'false'"
      data-testid="typing-clock-switch"
      @click="toggleClock"
    >
      <span aria-hidden="true">⏱️</span> Đếm giờ
      <span class="state" aria-hidden="true">{{ progress.typingClock.on ? 'Bật' : 'Tắt' }}</span>
    </button>

    <section v-if="settings.ageGroup === 'cay'" class="speed" aria-label="Thử thách tốc độ">
      <UiButton variant="secondary" data-testid="typing-speed" @click="speed">
        <span aria-hidden="true">⏱️</span> Thử thách tốc độ
      </UiButton>
      <p class="best" data-testid="typing-speed-best">
        <template v-if="best">Kỷ lục: {{ best.wpm }} từ / phút, đúng {{ Math.round(best.accuracy * 100) }}%</template>
        <template v-else>Chưa có kỷ lục</template>
      </p>
    </section>

    <ol class="lessons" aria-label="Các bài gõ">
      <li v-for="info in states" :key="info.lesson.id">
        <button
          type="button"
          class="lesson"
          :class="info.state"
          :aria-disabled="info.state === 'locked' ? 'true' : undefined"
          :aria-label="ariaOf(info)"
          :data-testid="`typing-lesson-${info.lesson.id}`"
          :data-state="info.state"
          @click="openLesson(info)"
        >
          <span class="num" aria-hidden="true">{{ lessonNumber(info) }}</span>
          <span class="keys" lang="en" aria-hidden="true">{{ keysText(info) }}</span>
          <span class="stars" aria-hidden="true">
            <template v-if="info.state === 'locked'">🔒</template>
            <template v-else>
              <span v-for="n in 3" :key="n" :class="{ on: n <= info.stars }">★</span>
            </template>
          </span>
        </button>
      </li>
    </ol>
  </main>
</template>

<style scoped>
.typing-home {
  max-width: 880px;
  margin: 0 auto;
  padding: 16px 16px 32px;
  display: grid;
  gap: var(--space-5);
}
.hero {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: var(--space-3);
}
/* Nút quay lại của trẻ nhỏ: lớn hơn cỡ chung 44 px (như IslandView) */
.back {
  min-height: 48px;
}
h1 {
  margin: 0;
  font-size: clamp(1.4rem, 4vw, 2.2rem);
  text-align: center;
}
.tomo {
  font-size: 2.6rem;
  width: 68px;
  height: 68px;
  border-radius: 22px;
  border: none;
  background: var(--sun-soft);
  cursor: pointer;
}
.play {
  justify-self: center;
  min-width: min(100%, 300px);
}
.clock-switch {
  justify-self: center;
  min-height: var(--touch);
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: 0 var(--space-4);
  border-radius: var(--radius-card);
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.clock-switch[aria-checked='true'] {
  background: var(--sun-soft);
  border-color: var(--sun);
}
.clock-switch .state {
  color: var(--ink-soft);
}
.speed {
  display: grid;
  justify-items: center;
  gap: var(--space-2);
}
.speed .best {
  margin: 0;
  color: var(--ink-soft);
}
.lessons {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: var(--space-3);
}
.lesson {
  width: 100%;
  min-height: var(--touch);
  display: grid;
  justify-items: center;
  gap: 2px;
  padding: var(--space-2);
  border-radius: var(--radius-card);
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}
.lesson.done {
  background: var(--sun-soft);
  border-color: var(--sun);
}
.lesson.open {
  border-color: var(--sea);
  border-width: 3px;
}
.lesson.locked {
  color: var(--ink-soft);
  cursor: default;
}
.num {
  font-size: 0.9rem;
  font-weight: 700;
}
.keys {
  font-family: var(--font-little-en);
  font-size: 1.4rem;
  font-weight: 800;
}
.stars {
  color: var(--ink-soft);
}
.stars .on {
  color: var(--sun);
}
</style>
