<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { isLittle, phrases, viSegment, type AgeGroup } from '@study/content';
import { speaker } from '../audio';
import { ageOptions, type AgeOption } from '../components/ageOptions';
import { avatars, type Avatar } from '../components/avatars';
import ParentGate from '../components/ParentGate.vue';
import { readLabel } from '../components/readLabel';
import { NICKNAME_MAX, createProfile, progress, updateProfile } from '../progress/store';

// Tạo hồ sơ (3 bước: nhóm tuổi, hình, biệt danh) hoặc sửa hồ sơ `profileId` (2 bước: hình, biệt danh; nhóm tuổi sửa ở
// Cài đặt vì đổi nhóm còn đặt lại tốc độ đọc). Lưu bằng `createProfile` / `updateProfile` rồi phát `done`.
const props = withDefaults(defineProps<{ profileId?: string; cancelable?: boolean }>(), {
  profileId: undefined,
  cancelable: true,
});
const emit = defineEmits<{ done: [profileId: string]; cancel: [] }>();

type Step = 'age' | 'avatar' | 'nickname';
const existing = progress.profiles.find((p) => p.id === props.profileId);
const steps: Step[] = existing ? ['avatar', 'nickname'] : ['age', 'avatar', 'nickname'];
const instruction: Record<Step, string> = {
  age: phrases.profileChooseAge,
  avatar: phrases.profileChooseAvatar,
  nickname: phrases.profileNickname,
};
const question: Record<Step, string> = {
  age: 'Bạn thuộc nhóm tuổi nào?',
  avatar: 'Chọn hình của bạn',
  nickname: 'Tomo gọi bạn là gì?',
};

const index = ref(0);
const step = computed(() => steps[index.value]!);
const age = ref<AgeGroup | null>(existing?.ageGroup ?? null);
const avatar = ref<string | null>(existing?.avatar ?? null);
const nickname = ref(existing?.nickname ?? '');
const saving = ref(false);
const heading = ref<HTMLElement | null>(null);

const last = computed(() => index.value === steps.length - 1);
const canNext = computed(() => {
  if (step.value === 'age') return age.value !== null;
  if (step.value === 'avatar') return avatar.value !== null;
  return true;
});
const nextLabel = computed(() =>
  !last.value ? phrases.buttonNext : existing ? phrases.buttonSave : phrases.buttonDone,
);

/** Mầm bấm nút chuyển bước: đọc tên nút (Yêu cầu 11.2) rồi mới chuyển, chờ tối đa chừng này để giọng hỏng không giữ bé. */
const LITTLE_LABEL_MAX_MS = 1500;
let reading = false;
let alive = true;

/** Nhóm Mầm: đọc tên nút rồi mới `act`; bấm thêm trong lúc đọc thì bỏ qua. Nhóm khác làm ngay. */
async function readThen(label: string, act: () => void): Promise<void> {
  if (!isLittle(age.value)) {
    act();
    return;
  }
  if (reading) return;
  reading = true;
  const heard = await readLabel(() => speaker.say([viSegment(label)]), LITTLE_LABEL_MAX_MS);
  reading = false;
  // Bấm nút biết nói khác trong lúc đọc (nhóm tuổi, hình): lần bấm sau thắng, không chuyển bước
  if (alive && heard) act();
}

function sayInstruction() {
  void speaker.say([viSegment(instruction[step.value])]);
}

// Chọn Cây khi tạo hồ sơ phải qua cổng phụ huynh (spec mvp-ads CK-4), như khi đổi lên Cây ở Cài đặt: Cây có quảng cáo
// toàn màn hình / banner và không giới hạn giờ chơi.
const cayGate = ref<AgeOption | null>(null);

function pickAge(option: AgeOption) {
  if (option.id === 'cay' && age.value !== 'cay') {
    cayGate.value = option;
    return;
  }
  chooseAge(option);
}

function passCayGate() {
  const option = cayGate.value!;
  cayGate.value = null;
  chooseAge(option);
}

function chooseAge(option: AgeOption) {
  age.value = option.id;
  // Tên nhóm luôn được đọc (Yêu cầu 1.1): lúc này chưa biết bé có đọc được chữ không.
  void speaker.say([viSegment(option.phrase)]);
}

function pickAvatar(option: Avatar) {
  avatar.value = option.id;
  // Yêu cầu 11.2: chỉ nhóm Mầm nghe tên nút.
  if (isLittle(age.value)) void speaker.say([viSegment(option.label)]);
}

async function save() {
  saving.value = true;
  const input = { avatar: avatar.value!, nickname: nickname.value };
  if (existing) {
    await updateProfile(existing.id, input);
    emit('done', existing.id);
  } else {
    emit('done', await createProfile({ ...input, ageGroup: age.value! }));
  }
}

function next() {
  if (!canNext.value || saving.value) return;
  void readThen(nextLabel.value, () => {
    if (last.value) {
      speaker.stop();
      void save();
    } else index.value++;
  });
}

function back() {
  void readThen(phrases.buttonBack, () => {
    if (index.value > 0) index.value--;
    else emit('cancel');
  });
}

// Đổi bước thì đưa focus về câu hỏi của bước mới và đọc hướng dẫn (lần đầu App đưa focus về tiêu đề).
watch(index, async () => {
  await nextTick();
  heading.value?.focus();
  sayInstruction();
});
onMounted(sayInstruction);
onBeforeUnmount(() => {
  alive = false;
  speaker.stop();
});
</script>

<template>
  <main class="profile-form">
    <header class="bar">
      <button v-if="index > 0 || cancelable" class="back" type="button" data-testid="profile-back" @click="back">
        ← {{ phrases.buttonBack }}
      </button>
      <span v-else></span>
      <p class="title">{{ existing ? 'Sửa hồ sơ' : 'Tạo hồ sơ' }} · Bước {{ index + 1 }}/{{ steps.length }}</p>
      <button
        class="tomo"
        type="button"
        aria-label="Nghe lại hướng dẫn"
        data-testid="profile-hear"
        @click="sayInstruction"
      >
        🤖
      </button>
    </header>

    <h2 ref="heading" tabindex="-1" data-testid="profile-question">{{ question[step] }}</h2>
    <ParentGate v-if="cayGate" @pass="passCayGate" @cancel="cayGate = null" />

    <div v-if="step === 'age'" class="ages" role="group" :aria-label="question.age">
      <button
        v-for="a in ageOptions"
        :key="a.id"
        type="button"
        :class="{ on: age === a.id }"
        :aria-pressed="age === a.id"
        :data-testid="`profile-age-${a.id}`"
        @click="pickAge(a)"
      >
        <span class="icon" aria-hidden="true">{{ a.icon }}</span>
        <b>{{ a.name }}</b>
        <small>{{ a.hint }}</small>
      </button>
    </div>

    <div v-else-if="step === 'avatar'" class="avatars" role="group" :aria-label="question.avatar">
      <button
        v-for="a in avatars"
        :key="a.id"
        type="button"
        :class="{ on: avatar === a.id }"
        :aria-pressed="avatar === a.id"
        :aria-label="a.label"
        :data-testid="`profile-avatar-${a.id}`"
        @click="pickAvatar(a)"
      >
        <span aria-hidden="true">{{ a.emoji }}</span>
      </button>
    </div>

    <div v-else class="nickname">
      <label for="profile-nickname">Biệt danh (không bắt buộc, tối đa {{ NICKNAME_MAX }} chữ)</label>
      <input
        id="profile-nickname"
        v-model="nickname"
        type="text"
        :maxlength="NICKNAME_MAX"
        autocomplete="off"
        spellcheck="false"
        aria-describedby="profile-nickname-note"
        data-testid="profile-nickname"
        @keydown.enter.prevent="next"
      />
      <p id="profile-nickname-note" class="note">🔒 Biệt danh chỉ lưu trên máy này, không gửi đi đâu.</p>
    </div>

    <footer class="actions">
      <button type="button" class="primary big" :disabled="!canNext || saving" data-testid="profile-next" @click="next">
        {{ nextLabel }}
      </button>
    </footer>
  </main>
</template>

<style scoped>
/* Vùng chạm tối thiểu 48px cho trẻ nhỏ (Yêu cầu 3.6); .back chung chỉ 44px. */
.back {
  min-height: 48px;
}
.profile-form {
  max-width: 720px;
  margin: 0 auto;
  padding: 12px 16px 32px;
  display: grid;
  gap: 20px;
}
.title {
  margin: 0;
  text-align: center;
  color: var(--ink-soft);
}
h2 {
  margin: 0;
  text-align: center;
  font-size: 1.5rem;
}
.tomo {
  font-size: 1.8rem;
  width: 52px;
  height: 52px;
  border-radius: 16px;
  border: none;
  background: var(--sun-soft);
  cursor: pointer;
}
.ages {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 12px;
}
.ages button,
.avatars button {
  font: inherit;
  color: var(--ink);
  border: 3px solid var(--sea-200);
  border-radius: 24px;
  background: var(--paper);
  cursor: pointer;
}
.ages button {
  padding: 16px 8px;
  min-height: 140px;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 4px;
  font-size: 1.2rem;
}
.ages .icon {
  font-size: 3rem;
}
.ages small {
  color: var(--ink-soft);
  font-size: 0.95rem;
}
.avatars {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 12px;
}
.avatars button {
  min-height: 96px;
  font-size: 3.2rem;
}
.ages button.on,
.avatars button.on {
  border-color: var(--sea);
  background: var(--sea-50);
  box-shadow: 0 0 0 3px var(--sun);
}
.nickname {
  display: grid;
  gap: 8px;
}
.nickname label {
  font-weight: 700;
}
.nickname input {
  font: inherit;
  font-size: 1.4rem;
  min-height: 56px;
  padding: 8px 14px;
  border: 2px solid var(--sea-200);
  border-radius: 14px;
}
.note {
  margin: 0;
  color: var(--ink-soft);
}
.actions {
  display: flex;
  justify-content: center;
}
.actions button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
