<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { introGreetings, phrases, viSegment, type SpeechSegment } from '@study/content';
import { speaker } from '../audio';
import { activeDoc, updateActiveDoc } from '../progress/store';

// Cảnh mở đầu (CC-7, Yêu cầu 2): khung hình tĩnh bằng emoji (chưa có hình, Q-6), khung đổi theo câu Tomo đang đọc.
// Bỏ qua hay xem hết đều ghi `introSeen` của hồ sơ đang chơi.
const emit = defineEmits<{ done: [] }>();

interface Frame {
  scene: string;
  label: string;
  tone: string;
  lines: SpeechSegment[];
}

const frames: Frame[] = [
  { scene: '🏝️📚🏝️', label: 'Quần đảo Tri Thức', tone: 'sunny', lines: [viSegment(phrases.introIslands)] },
  { scene: '⛈️🌀🔤', label: 'Cơn bão xám', tone: 'storm', lines: [viSegment(phrases.introStorm)] },
  {
    scene: '🏖️🤖❓',
    label: 'Tomo trên bãi biển',
    tone: 'beach',
    lines: [
      viSegment(phrases.introBeach),
      // Câu chào ba thứ tiếng (kịch bản mục 3).
      ...introGreetings,
      viSegment(phrases.introGreeting),
    ],
  },
  { scene: '🤖🗺️⛵', label: 'Lên đường', tone: 'sunny', lines: [viSegment(phrases.introJourney)] },
];
const segments = frames.flatMap((f) => f.lines);
const frameOf = frames.flatMap((f, i) => f.lines.map(() => i));

const current = ref(0);
const finished = ref(false);
const frame = computed(() => frames[frameOf[current.value]!]!);
const line = computed(() => segments[current.value]!);
const startButton = ref<HTMLButtonElement | null>(null);
let closed = false;

function markSeen() {
  if (activeDoc.value && !activeDoc.value.introSeen) void updateActiveDoc((doc) => ({ ...doc, introSeen: true }));
}

function close() {
  closed = true;
  speaker.stop();
  markSeen();
  emit('done');
}

async function play() {
  finished.value = false;
  current.value = 0;
  // `-1` = đọc xong: giữ khung và phụ đề của câu cuối.
  await speaker.say(segments, (i) => {
    if (i >= 0) current.value = i;
  });
  // Bỏ qua (hoặc rời màn) cũng làm `say` kết thúc sớm: chỉ coi là xem hết khi chưa đóng
  if (closed) return;
  finished.value = true;
  markSeen();
  await nextTick();
  startButton.value?.focus();
}

onMounted(() => void play());
onBeforeUnmount(() => {
  closed = true;
  speaker.stop();
});
</script>

<template>
  <main class="intro" :class="`tone-${frame.tone}`">
    <header class="bar">
      <span></span>
      <h2 tabindex="-1">Tomo và Quần đảo Tri Thức</h2>
      <button class="skip" type="button" data-testid="intro-skip" @click="close">Bỏ qua ⏭</button>
    </header>

    <figure class="frame" data-testid="intro-frame" :data-frame="frameOf[current]">
      <div class="scene" role="img" :aria-label="frame.label">{{ frame.scene }}</div>
      <figcaption class="subtitle" aria-live="polite" :lang="line.lang" data-testid="intro-subtitle">
        {{ line.text }}
      </figcaption>
    </figure>

    <ol class="dots" aria-hidden="true">
      <li v-for="(f, i) in frames" :key="f.label" :class="{ on: i === frameOf[current] }"></li>
    </ol>

    <footer class="actions">
      <button v-if="finished" type="button" class="secondary" data-testid="intro-replay" @click="play">
        🔁 Xem lại
      </button>
      <button
        v-if="finished"
        ref="startButton"
        type="button"
        class="primary big"
        data-testid="intro-start"
        @click="close"
      >
        Bắt đầu
      </button>
    </footer>
  </main>
</template>

<style scoped>
.intro {
  max-width: 720px;
  margin: 0 auto;
  padding: 12px 16px 32px;
  display: grid;
  gap: 16px;
}
.skip,
.secondary {
  font: inherit;
  font-weight: 700;
  min-height: 48px;
  padding: 8px 16px;
  border-radius: 999px;
  border: 2px solid var(--sea-200);
  background: var(--paper);
  cursor: pointer;
}
.frame {
  margin: 0;
  border-radius: 28px;
  padding: 24px 16px;
  min-height: 320px;
  display: grid;
  align-content: space-between;
  justify-items: center;
  gap: 16px;
  transition: background 0.4s ease;
}
.tone-sunny .frame {
  background: linear-gradient(170deg, var(--sky-200), var(--sun-soft));
}
.tone-storm .frame {
  background: linear-gradient(170deg, var(--storm), var(--storm-soft));
}
.tone-beach .frame {
  background: linear-gradient(170deg, var(--sea-50), var(--sand));
}
.scene {
  font-size: clamp(3.5rem, 14vw, 6rem);
  letter-spacing: 8px;
  line-height: 1.2;
}
.subtitle {
  background: var(--paper-veil);
  border-radius: 16px;
  padding: 12px 16px;
  font-size: 1.2rem;
  font-weight: 600;
  text-align: center;
  max-width: 560px;
}
.dots {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  justify-content: center;
  gap: 8px;
}
.dots li {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--sea-200);
}
.dots li.on {
  background: var(--sea);
}
.actions {
  display: flex;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
  min-height: 48px;
}
</style>
