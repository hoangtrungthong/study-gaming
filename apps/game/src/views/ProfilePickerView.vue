<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { isLittle, phrases, switchNeedsGate, viSegment } from '@study/content';
import { speaker } from '../audio';
import { ageOptions } from '../components/ageOptions';
import { avatarOf } from '../components/avatars';
import ParentGate from '../components/ParentGate.vue';
import { readLabel } from '../components/readLabel';
import { MAX_PROFILES, progress, selectProfile, type ProfileSummary } from '../progress/store';
import { settings } from '../settings';

// Màn chọn hồ sơ (CC-2). Chạm một hồ sơ thì gọi `selectProfile` rồi phát `pick`; App chuyển màn. Rời hồ sơ trẻ nhỏ sang hồ sơ
// nhóm lớn thì qua cổng phụ huynh trước (phase-2 P2-Q33).
withDefaults(defineProps<{ showBack?: boolean }>(), { showBack: false });
const emit = defineEmits<{ pick: [profileId: string]; add: []; back: [] }>();

const canAdd = computed(() => progress.profiles.length < MAX_PROFILES);
const ageOf = (p: ProfileSummary) => ageOptions.find((a) => a.id === p.ageGroup)!;
const nameOf = (p: ProfileSummary) => p.nickname || avatarOf(p.avatar).label;

function sayInstruction() {
  void speaker.say([viSegment(phrases.profileWho)]);
}

/** Mầm bấm Thêm hồ sơ / Quay lại: đọc tên nút (Yêu cầu 11.2) rồi mới rời màn, chờ tối đa chừng này. */
const LITTLE_LABEL_MAX_MS = 1500;
let leaving = false;
let alive = true;

/** Hồ sơ đang chờ cổng phụ huynh trước khi vào (rời hồ sơ trẻ nhỏ sang Chồi / Cây, P2-Q33). */
const gateFor = ref<ProfileSummary | null>(null);

/**
 * Chạm một hồ sơ: hồ sơ đang chơi là trẻ nhỏ mà hồ sơ chọn thuộc nhóm lớn thì hỏi cổng phụ huynh trước (để bé hết giờ không
 * sang hồ sơ khác chơi tiếp); giữa các hồ sơ trẻ nhỏ hoặc chọn lại chính mình thì vào luôn.
 */
function pick(p: ProfileSummary) {
  // Cổng đang mở: hồ sơ phía sau vẫn tới được bằng bàn phím, bỏ qua để không đổi hồ sơ chờ hoặc vào hồ sơ khác
  if (leaving || gateFor.value) return;
  const from = progress.profiles.find((x) => x.id === progress.activeProfileId)?.ageGroup;
  if (switchNeedsGate(from, p.ageGroup)) {
    speaker.stop();
    gateFor.value = p;
    return;
  }
  void enter(p);
}

/** Phụ huynh đã qua cổng: vào hồ sơ đã chọn. */
function passGate() {
  const p = gateFor.value!;
  gateFor.value = null;
  void enter(p);
}

/**
 * Mầm chưa đọc được chữ: đọc tên hồ sơ để bé biết đã chọn đúng, đọc xong (tối đa `LITTLE_LABEL_MAX_MS`) mới sang màn sau, để
 * lời mở của trang chủ / cảnh mở đầu không cắt tên. Biệt danh chỉ đọc bằng giọng chạy trên máy (không bao giờ gửi lên giọng
 * online, CC-3); máy không có giọng như vậy thì chỉ hiện chữ. Không có biệt danh thì đọc tên hình (có file tạo sẵn). Bấm
 * thêm trong lúc đọc thì bỏ qua; bấm nút biết nói khác (🤖, Quay lại) thì lần bấm sau thắng. Hồ sơ khác thì dừng lời hướng
 * dẫn đang đọc và vào luôn.
 */
async function enter(p: ProfileSummary) {
  if (!isLittle(p.ageGroup)) {
    speaker.stop();
    await selectProfile(p.id);
    emit('pick', p.id);
    return;
  }
  leaving = true;
  await selectProfile(p.id);
  const name = viSegment(p.nickname || avatarOf(p.avatar).label);
  const heard = await readLabel(
    () => (p.nickname ? speaker.say([name], undefined, 1, { localOnly: true }) : speaker.say([name])),
    LITTLE_LABEL_MAX_MS,
  );
  leaving = false;
  if (alive && heard) emit('pick', p.id);
}

/** Nhóm Mầm (hồ sơ đang chơi gần nhất) nghe tên nút rồi mới rời màn; bấm thêm trong lúc đọc thì bỏ qua. */
async function leave(event: 'add' | 'back') {
  if (leaving) return;
  if (isLittle(settings.ageGroup)) {
    leaving = true;
    const label = event === 'add' ? phrases.buttonAddProfile : phrases.buttonBack;
    const heard = await readLabel(() => speaker.say([viSegment(label)]), LITTLE_LABEL_MAX_MS);
    leaving = false;
    if (!alive || !heard) return;
  }
  speaker.stop();
  if (event === 'add') emit('add');
  else emit('back');
}

onBeforeUnmount(() => {
  alive = false;
});

onMounted(sayInstruction);
</script>

<template>
  <main class="picker">
    <header class="bar">
      <button v-if="showBack" class="back" type="button" data-testid="picker-back" @click="leave('back')">
        ← {{ phrases.buttonBack }}
      </button>
      <span v-else></span>
      <h2 tabindex="-1">Ai đang chơi?</h2>
      <button
        class="tomo"
        type="button"
        aria-label="Nghe lại hướng dẫn"
        data-testid="picker-hear"
        @click="sayInstruction"
      >
        🤖
      </button>
    </header>

    <ul class="profiles" aria-label="Các hồ sơ">
      <li v-for="p in progress.profiles" :key="p.id">
        <button
          type="button"
          class="profile"
          :class="{ on: p.id === progress.activeProfileId }"
          :aria-current="p.id === progress.activeProfileId ? 'true' : undefined"
          :aria-label="`${nameOf(p)}, nhóm ${ageOf(p).name}`"
          :data-testid="`profile-${p.id}`"
          @click="pick(p)"
        >
          <span class="avatar" aria-hidden="true">{{ avatarOf(p.avatar).emoji }}</span>
          <span class="name">{{ nameOf(p) }}</span>
          <span class="age" aria-hidden="true">{{ ageOf(p).icon }} {{ ageOf(p).name }}</span>
        </button>
      </li>
      <li v-if="canAdd">
        <button type="button" class="profile add" data-testid="profile-add" @click="leave('add')">
          <span class="avatar" aria-hidden="true">➕</span>
          <span class="name">{{ phrases.buttonAddProfile }}</span>
        </button>
      </li>
    </ul>
    <ParentGate v-if="gateFor" @pass="passGate" @cancel="gateFor = null" />
  </main>
</template>

<style scoped>
/* Vùng chạm tối thiểu 48px cho trẻ nhỏ (Yêu cầu 3.6); .back chung chỉ 44px. */
.back {
  min-height: 48px;
}
.picker {
  max-width: 720px;
  margin: 0 auto;
  padding: 12px 16px 32px;
  display: grid;
  gap: 20px;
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
.profiles {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
}
.profile {
  width: 100%;
  font: inherit;
  color: var(--ink);
  border: 3px solid var(--sea-200);
  border-radius: 28px;
  background: var(--paper);
  padding: 16px 8px;
  display: grid;
  justify-items: center;
  gap: 6px;
  cursor: pointer;
  box-shadow: 0 6px 0 var(--shadow);
}
.profile.on {
  border-color: var(--sea);
  background: var(--sea-50);
}
.profile.add {
  border-style: dashed;
  height: 100%;
}
.avatar {
  font-size: 4rem;
  width: 112px;
  height: 112px;
  border-radius: 50%;
  background: var(--sun-soft);
  display: grid;
  place-items: center;
}
.name {
  font-size: 1.25rem;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.age {
  color: var(--ink-soft);
}
</style>
