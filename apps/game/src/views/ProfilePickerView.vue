<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { isLittle, phrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import { ageOptions } from '../components/ageOptions';
import { avatarOf } from '../components/avatars';
import { readLabel } from '../components/readLabel';
import { MAX_PROFILES, progress, selectProfile, type ProfileSummary } from '../progress/store';
import { settings } from '../settings';

// Màn chọn hồ sơ (CC-2). Chạm một hồ sơ thì gọi `selectProfile` rồi phát `pick`; App chuyển màn.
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

/**
 * Mầm chưa đọc được chữ: đọc tên hồ sơ để bé biết đã chọn đúng, đọc xong (tối đa `LITTLE_LABEL_MAX_MS`) mới sang màn sau, để
 * lời mở của trang chủ / cảnh mở đầu không cắt tên. Biệt danh chỉ đọc bằng giọng chạy trên máy (không bao giờ gửi lên giọng
 * online, CC-3); máy không có giọng như vậy thì chỉ hiện chữ. Không có biệt danh thì đọc tên hình (có file tạo sẵn). Bấm
 * thêm trong lúc đọc thì bỏ qua; bấm nút biết nói khác (🤖, Quay lại) thì lần bấm sau thắng. Hồ sơ khác thì dừng lời hướng
 * dẫn đang đọc và vào luôn.
 */
async function pick(p: ProfileSummary) {
  if (leaving) return;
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
  box-shadow: 0 6px 0 rgba(23, 59, 77, 0.12);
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
