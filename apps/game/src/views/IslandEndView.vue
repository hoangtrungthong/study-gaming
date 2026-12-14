<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { decks, phrases, viSegment, type Subject } from '@study/content';
import { speaker } from '../audio';

/**
 * Cảnh kết đảo "Bóng Quên làm bạn" (phase-2 P2-Q20, design §5.4; kịch bản mục 3): phát sau lần đầu thắng màn trùm của vùng
 * cuối trong phạm vi giai đoạn 2 (`islandEndDue`). Khung tĩnh bằng emoji như `IntroView` (chưa có hình Bóng Quên, Q-6).
 * Không ghi gì vào gói: "đã xem" là chính bản ghi của màn trùm (`islandEndSeen`).
 */
const props = defineProps<{ subject: Subject }>();
const emit = defineEmits<{ done: [] }>();

type Who = 'tomo' | 'cloud' | null;
interface Line {
  frame: number;
  who: Who;
  text: string;
}
interface Frame {
  scene: string;
  label: string;
  tone: string;
}

const frames: Frame[] = [
  { scene: '☁️🌧️🌸', label: 'Bóng Quên tan thành mưa', tone: 'rain' },
  { scene: '🌈🏝️🤖', label: 'Cầu vồng hiện ra', tone: 'rainbow' },
  { scene: '🤖🤝☁️', label: 'Bóng Quên xin làm bạn', tone: 'rainbow' },
  { scene: '🌈🤖☁️🎉', label: 'Tomo và Bóng Quên là bạn', tone: 'sunny' },
];
// Mọi lời đều do giọng tiếng Việt của Tomo đọc (chưa có giọng riêng cho Bóng Quên); tên người nói hiện trên phụ đề.
const lines: Line[] = [
  { frame: 0, who: null, text: phrases.islandEndRain },
  { frame: 1, who: 'tomo', text: phrases.islandEndRainbow },
  { frame: 2, who: 'cloud', text: phrases.islandEndCloudSorry },
  { frame: 2, who: 'cloud', text: phrases.islandEndCloudAsk },
  { frame: 2, who: 'tomo', text: phrases.islandEndTomoYes },
  { frame: 3, who: 'cloud', text: phrases.islandEndCloudReview },
  { frame: 3, who: 'tomo', text: phrases.islandEndThanks },
];
const WHO_NAME: Record<Exclude<Who, null>, string> = { tomo: 'Tomo', cloud: 'Bóng Quên' };
const segments = lines.map((l) => viSegment(l.text));

const current = ref(0);
const finished = ref(false);
const line = computed(() => lines[current.value]!);
const frame = computed(() => frames[line.value.frame]!);
const island = computed(() => decks[props.subject].titleVi);
const doneButton = ref<HTMLButtonElement | null>(null);
let closed = false;

function close() {
  closed = true;
  speaker.stop();
  emit('done');
}

async function play() {
  finished.value = false;
  current.value = 0;
  // `-1` = đọc xong: giữ khung và phụ đề của câu cuối.
  await speaker.say(segments, (i) => {
    if (i >= 0) current.value = i;
  });
  // Bỏ qua (hoặc rời màn) cũng làm `say` kết thúc sớm
  if (closed) return;
  finished.value = true;
  await nextTick();
  doneButton.value?.focus();
}

onMounted(() => void play());
onBeforeUnmount(() => {
  closed = true;
  speaker.stop();
});
</script>

<template>
  <main class="island-end" :class="`tone-${frame.tone}`" data-testid="island-end">
    <header class="bar">
      <span></span>
      <h2 tabindex="-1">{{ island }}: Bóng Quên làm bạn</h2>
      <button class="skip" type="button" data-testid="island-end-skip" @click="close">Bỏ qua ⏭</button>
    </header>

    <figure class="frame" data-testid="island-end-frame" :data-frame="line.frame">
      <div class="scene" role="img" :aria-label="frame.label">{{ frame.scene }}</div>
      <figcaption class="subtitle" aria-live="polite" lang="vi" data-testid="island-end-subtitle">
        <strong v-if="line.who" class="who" data-testid="island-end-who">{{ WHO_NAME[line.who] }}</strong>
        <span>{{ line.text }}</span>
      </figcaption>
    </figure>

    <ol class="dots" aria-hidden="true">
      <li v-for="(f, i) in frames" :key="f.label" :class="{ on: i === line.frame }"></li>
    </ol>

    <footer class="actions">
      <button v-if="finished" type="button" class="secondary" data-testid="island-end-replay" @click="play">
        🔁 Xem lại
      </button>
      <button
        v-if="finished"
        ref="doneButton"
        type="button"
        class="primary big"
        data-testid="island-end-done"
        @click="close"
      >
        Về đảo
      </button>
    </footer>
  </main>
</template>

<style scoped>
.island-end {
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
.tone-rain .frame {
  background: linear-gradient(170deg, var(--storm-soft), var(--sky-200));
}
.tone-rainbow .frame {
  background: linear-gradient(170deg, var(--sky-200), var(--leaf-soft));
}
.tone-sunny .frame {
  background: linear-gradient(170deg, var(--sky-200), var(--sun-soft));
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
  display: grid;
  gap: 4px;
}
.who {
  color: var(--sea);
  font-size: 1rem;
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
