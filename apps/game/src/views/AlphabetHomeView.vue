<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  alphabet,
  alphabetStates,
  letterSegments,
  nextAlphabetLevel,
  phrases,
  viSegment,
  type AlphabetLetter,
} from '@study/content';
import { speaker } from '../audio';
import { avatarOf } from '../components/avatars';
import GoalRing from '../components/GoalRing.vue';
import { readLabel } from '../components/readLabel';
import { newContentSegments, onHomeShown } from '../packs/manager';
import { activeDoc, progress } from '../progress/store';

/**
 * Góc chữ cái của hồ sơ Hạt (alphabet AB-Q1 (a), design §8.1): Tomo, một nút "Chơi" lớn mở màn chữ cái tiếp theo, dải 26
 * chữ (chữ của màn đã xong sáng màu, chạm thì Tomo đọc "B … ball"), nút đổi hồ sơ và Cài đặt. Mọi nút đọc tên trước khi
 * chuyển (trẻ nhỏ, như trang chủ). Xong hết màn: "Chơi" chơi lại một màn đã xong ngẫu nhiên (AB-Q6 (a)).
 */
const props = withDefaults(defineProps<{ rng?: () => number }>(), { rng: () => Math.random() });
const emit = defineEmits<{ playLevel: [levelId: string]; settings: []; switchProfile: []; weekBoard: [] }>();

/** Chờ tối đa chừng này cho lời đọc tên nút, để giọng hỏng không giữ bé. */
const LABEL_MAX_MS = 1500;

const profile = computed(() => {
  const found = progress.profiles.find((p) => p.id === progress.activeProfileId);
  if (!found) return null;
  const avatar = avatarOf(found.avatar);
  return { emoji: avatar.emoji, name: found.nickname || avatar.label };
});
const states = computed(() => (activeDoc.value ? alphabetStates(activeDoc.value) : []));
const next = computed(() => (activeDoc.value ? nextAlphabetLevel(activeDoc.value) : null));
const doneIds = computed(() => states.value.filter((s) => s.state === 'done').map((s) => s.levelId));
/** Xong hết màn chữ cái (AB-Q6). */
const allDone = computed(() => states.value.length > 0 && doneIds.value.length === states.value.length);
/** Chữ sáng: có trong một màn đã xong. */
const learned = computed(() => {
  const done = new Set(doneIds.value);
  return new Set(alphabet.levels.filter((l) => done.has(l.id)).flatMap((l) => l.letters ?? []));
});

let leaving = false;
let alive = true;
const pressed = ref<string | null>(null);

/** Đọc `label` rồi mới `act`; bấm lại trong lúc đọc thì bỏ qua, bấm nút biết nói khác thì lần bấm sau thắng. */
async function readThen(label: string, act: () => void): Promise<void> {
  if (leaving) return;
  leaving = true;
  const heard = await readLabel(() => speaker.say([viSegment(label)]), LABEL_MAX_MS);
  leaving = false;
  if (alive && heard) act();
}

function play() {
  if (allDone.value) {
    const id = doneIds.value[Math.floor(props.rng() * doneIds.value.length)]!;
    void readThen(phrases.abcAllDone, () => emit('playLevel', id));
    return;
  }
  const id = next.value;
  if (id) void readThen(phrases.abcPlay, () => emit('playLevel', id));
}

function tapLetter(l: AlphabetLetter) {
  pressed.value = l.upper;
  void speaker.say(letterSegments(l));
}

const goal = ref<InstanceType<typeof GoalRing> | null>(null);

// Vừa đạt mục tiêu ngày thì Tomo chúc mừng khi về góc chữ cái (engagement Yêu cầu 1.5). Góc chữ cái là trang chủ của Hạt:
// kiểm gói nội dung mỗi ngày và Tomo báo vùng mới một lần mỗi gói như trang chủ thường (chủ sản phẩm chốt 2026-12-17).
onMounted(() => {
  onHomeShown();
  const segments = [...(goal.value?.opening() ?? []), ...newContentSegments()];
  if (segments.length > 0) void speaker.say(segments);
});

onBeforeUnmount(() => {
  alive = false;
  speaker.stop();
});
</script>

<template>
  <main class="abc">
    <header class="hero">
      <button class="tomo" type="button" aria-label="Tomo chào bạn" @click="speaker.say([viSegment(phrases.abcHello)])">
        🤖
      </button>
      <h1 tabindex="-1">Góc chữ cái</h1>
      <div class="tools">
        <button
          v-if="profile"
          class="profile"
          type="button"
          data-testid="switch-profile"
          :aria-label="`${phrases.buttonSwitchProfile}, đang chơi: ${profile.name}`"
          @click="readThen(phrases.buttonSwitchProfile, () => emit('switchProfile'))"
        >
          <span class="avatar" aria-hidden="true">{{ profile.emoji }}</span>
          <span class="nickname">{{ profile.name }}</span>
        </button>
        <button
          class="settings"
          type="button"
          :aria-label="phrases.buttonSettings"
          data-testid="open-settings"
          @click="readThen(phrases.buttonSettings, () => emit('settings'))"
        >
          ⚙️
        </button>
      </div>
    </header>

    <!-- Vòng Hạt Sáng hàng riêng: hàng công cụ ở khổ 390 px không đủ chỗ thêm vòng (engagement Yêu cầu 1.4) -->
    <div v-if="activeDoc" class="goal-row">
      <GoalRing ref="goal" />
      <!-- Bảng tuần (engagement design §7, chốt 2026-12-15): Hạt cũng có, chỉ thấy thanh -->
      <button
        type="button"
        class="board"
        data-testid="open-week-board"
        :aria-label="phrases.weekBoardName"
        @click="readThen(phrases.weekBoardName, () => emit('weekBoard'))"
      >
        <span aria-hidden="true">📊</span>
      </button>
    </div>

    <button
      type="button"
      class="play"
      data-testid="abc-play"
      :disabled="!next && !allDone"
      :aria-label="phrases.buttonPlay"
      @click="play"
    >
      <span aria-hidden="true">▶</span> {{ phrases.buttonPlay }}
    </button>

    <ul class="letters" aria-label="Bảng chữ cái">
      <li v-for="l in alphabet.letters" :key="l.upper">
        <button
          type="button"
          class="letter"
          :class="{ learned: learned.has(l.upper), pressed: pressed === l.upper }"
          lang="en"
          :aria-label="`${l.upper}, ${l.word.term}`"
          :data-testid="`abc-letter-${l.upper}`"
          :data-learned="learned.has(l.upper)"
          @click="tapLetter(l)"
        >
          {{ l.upper }}{{ l.lower }}
        </button>
      </li>
    </ul>
  </main>
</template>

<style scoped>
.abc {
  max-width: 880px;
  margin: 0 auto;
  padding: 16px 16px 32px;
  display: grid;
  gap: 22px;
}
.hero {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 14px;
}
h1 {
  margin: 0;
  font-size: clamp(1.4rem, 4vw, 2.2rem);
}
.tomo {
  font-size: 3rem;
  width: 76px;
  height: 76px;
  border-radius: 24px;
  border: none;
  background: var(--sun-soft);
  cursor: pointer;
}
.goal-row {
  justify-self: center;
  display: flex;
  align-items: center;
  gap: var(--space-3);
}
.board {
  width: var(--touch);
  height: var(--touch);
  border-radius: 50%;
  border: 2px solid var(--edge);
  background: var(--paper);
  font-size: 2rem;
  cursor: pointer;
}
.tools {
  display: flex;
  align-items: center;
  gap: 8px;
}
.profile {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
  max-width: 180px;
  padding: 4px 14px 4px 6px;
  border-radius: 26px;
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}
.avatar {
  font-size: 1.8rem;
}
.nickname {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.settings {
  font-size: 1.6rem;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  border: 2px solid var(--edge);
  background: var(--paper);
  cursor: pointer;
}
.play {
  justify-self: center;
  min-width: min(100%, 320px);
  min-height: 112px;
  border-radius: 56px;
  border: 3px solid var(--ink);
  background: var(--leaf);
  color: var(--on-color);
  font: inherit;
  font-size: 2.4rem;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 8px 0 var(--ink);
}
.play:active {
  transform: translateY(4px);
  box-shadow: 0 4px 0 var(--ink);
}
.play:disabled {
  opacity: 0.5;
  cursor: default;
}
.letters {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
  gap: 10px;
}
.letter {
  width: 100%;
  min-height: 72px;
  border-radius: 18px;
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink-soft);
  font-family: var(--font-little-en);
  font-size: 1.8rem;
  font-weight: 700;
  cursor: pointer;
  opacity: 0.55;
}
.letter.learned {
  opacity: 1;
  color: var(--ink);
  background: var(--sun-soft);
  border-color: var(--sun);
}
.letter.pressed {
  outline: 3px solid var(--sea);
}
</style>
