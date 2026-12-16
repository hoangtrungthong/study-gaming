<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  dayKey,
  isLittle,
  numberSegments,
  phrases,
  viSegment,
  weekBoard,
  weekBoardNumbers,
  type SpeechSegment,
} from '@study/content';
import { speaker } from '../audio';
import { avatarOf } from '../components/avatars';
import { readLabel } from '../components/readLabel';
import { now } from '../progress/clock';
import { profileDoc, progress } from '../progress/store';
import { settings } from '../settings';

/**
 * Bảng tuần gia đình + chính mình (engagement Yêu cầu 5, design §7): mỗi hồ sơ trên máy (đã đăng nhập thì gồm hồ sơ cùng tài
 * khoản đã đồng bộ về) một dòng: hình, biệt danh trên máy, Hạt Sáng tuần này; dòng của hồ sơ đang chơi thêm tuần trước. Chỉ
 * đọc gói trên máy, không gọi máy chủ, không xếp hạng. Hạt chỉ thấy thanh (không số), chạm thì nghe lời động viên.
 */
const emit = defineEmits<{ back: [] }>();

/** Chờ tối đa chừng này cho lời đọc tên nút quay lại (Hạt, Mầm), để giọng hỏng không giữ bé. */
const LABEL_MAX_MS = 1500;

/** Màn để mở qua 0 giờ (sang thứ Hai là tuần mới): xem lại ngày sau chừng này, và mỗi lần chạm một dòng. */
const DAY_CHECK_MS = 30_000;
const today = ref(dayKey(now()));
const syncDay = () => (today.value = dayKey(now()));
let dayTimer: ReturnType<typeof setInterval> | undefined;
const numbers = computed(() => weekBoardNumbers(settings.ageGroup));

const rows = computed(() => {
  const profiles = progress.profiles.flatMap((p) => {
    const doc = profileDoc(p.id);
    return doc ? [{ profile: p, doc }] : [];
  });
  const board = weekBoard(
    profiles.map((p) => p.doc),
    today.value,
    progress.activeProfileId,
  );
  // Hồ sơ không có biệt danh trên máy gọi bằng tên hình; trùng hình thì thêm số theo thứ tự dòng ("Mèo", "Mèo 2"), chốt
  // 2026-12-16. Có biệt danh thì giữ nguyên.
  const seen = new Map<string, number>();
  return board.map((row, i) => {
    const { nickname, avatar: avatarId } = profiles[i]!.profile;
    const avatar = avatarOf(avatarId);
    if (nickname) return { ...row, emoji: avatar.emoji, name: nickname };
    const n = (seen.get(avatar.id) ?? 0) + 1;
    seen.set(avatar.id, n);
    return { ...row, emoji: avatar.emoji, name: n === 1 ? avatar.label : `${avatar.label} ${n}` };
  });
});
const mine = computed(() => rows.value.find((r) => r.lastWeek !== null));

const points = (lead: string, n: number): SpeechSegment[] => [
  viSegment(lead),
  ...numberSegments(n),
  viSegment(phrases.goalUnit),
];

function rowLabel(row: (typeof rows.value)[number]): string {
  if (!numbers.value) return row.name;
  const last = row.lastWeek === null ? '' : `, tuần trước ${row.lastWeek}`;
  return `${row.name}: ${row.week} Hạt Sáng tuần này${last}`;
}

/** Chạm một dòng: Hạt nghe lời động viên; nhóm khác nghe Hạt Sáng tuần này của dòng đó (và tuần trước nếu là mình). */
function tapRow(tapped: (typeof rows.value)[number]): void {
  if (!numbers.value) {
    void speaker.say([viSegment(phrases.weekBoardCheer)]);
    return;
  }
  // Đọc số của ngày hiện tại (màn có thể đã mở từ tuần trước)
  syncDay();
  const row = rows.value.find((r) => r.profileId === tapped.profileId) ?? tapped;
  if (row.lastWeek === null) {
    void speaker.say(points(phrases.weekBoardOther, row.week));
    return;
  }
  void speaker.say([...points(phrases.weekBoardMine, row.week), ...points(phrases.weekBoardLast, row.lastWeek)]);
}

let leaving = false;

function back(): void {
  if (!isLittle(settings.ageGroup)) {
    emit('back');
    return;
  }
  if (leaving) return;
  leaving = true;
  void readLabel(() => speaker.say([viSegment(phrases.buttonBack)]), LABEL_MAX_MS).then((heard) => {
    leaving = false;
    // Rời màn trong lúc chờ: Vue bỏ `emit` của thành phần đã gỡ, không cần cờ riêng
    if (heard) emit('back');
  });
}

onMounted(() => {
  dayTimer = setInterval(syncDay, DAY_CHECK_MS);
  const own = mine.value;
  const segments = [viSegment(phrases.weekBoardTitle)];
  if (!numbers.value) segments.push(viSegment(phrases.weekBoardCheer));
  else if (own)
    segments.push(...points(phrases.weekBoardMine, own.week), ...points(phrases.weekBoardLast, own.lastWeek!));
  void speaker.say(segments);
});
onBeforeUnmount(() => {
  clearInterval(dayTimer);
  speaker.stop();
});
</script>

<template>
  <main class="board" data-testid="week-board">
    <header class="hero">
      <button class="back" type="button" data-testid="week-board-back" @click="back">← {{ phrases.buttonBack }}</button>
      <h1 tabindex="-1">{{ phrases.weekBoardName }}</h1>
    </header>
    <p class="lead">{{ phrases.weekBoardTitle }}</p>

    <ul class="rows" :aria-label="phrases.weekBoardName">
      <li v-for="row in rows" :key="row.profileId">
        <button
          type="button"
          class="row"
          :class="{ mine: row.lastWeek !== null }"
          :data-testid="`week-row-${row.profileId}`"
          :data-share="row.share.toFixed(2)"
          :aria-label="rowLabel(row)"
          @click="tapRow(row)"
        >
          <span class="avatar" aria-hidden="true">{{ row.emoji }}</span>
          <span class="info">
            <span class="name">{{ row.name }}</span>
            <span class="track" aria-hidden="true">
              <span class="bar" :style="{ width: `${(row.share * 100).toFixed(0)}%` }" />
            </span>
            <span v-if="numbers && row.lastWeek !== null" class="last" data-testid="week-last">
              Tuần trước: {{ row.lastWeek }}
            </span>
          </span>
          <span v-if="numbers" class="points" data-testid="week-points">
            <span aria-hidden="true">✨</span> {{ row.week }}
          </span>
        </button>
      </li>
    </ul>
  </main>
</template>

<style scoped>
.board {
  max-width: 720px;
  margin: 0 auto;
  padding: 16px 16px 32px;
  display: grid;
  gap: var(--space-4);
}
.hero {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: var(--space-3);
}
/* Nút quay lại: ít nhất 48 px, theo vùng chạm của nhóm tuổi (UI-7) */
.back {
  min-height: max(48px, var(--touch));
}
h1 {
  margin: 0;
  font-size: clamp(1.4rem, 4vw, 2.2rem);
}
.lead {
  margin: 0;
  color: var(--ink-soft);
  font-size: calc(var(--text-md) * var(--type-scale));
}
.rows {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--space-3);
}
.row {
  width: 100%;
  min-height: var(--touch);
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-card);
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
  box-shadow: var(--e1) var(--edge);
}
.row.mine {
  border-color: var(--star-edge);
  background: var(--sun-soft);
}
.avatar {
  font-size: 2.4rem;
}
.info {
  display: grid;
  gap: var(--space-1);
  min-width: 0;
}
.name {
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.track {
  display: block;
  height: 14px;
  border-radius: var(--radius-round);
  /* Phần chưa có điểm nhạt hẳn, để thanh trống không trông như thanh đầy */
  background: var(--gray-200);
  overflow: hidden;
}
.bar {
  display: block;
  height: 100%;
  border-radius: var(--radius-round);
  background: var(--star-edge);
  transition: width 0.6s ease;
}
.mine .bar {
  background: var(--leaf);
}
.last {
  color: var(--ink-soft);
  font-size: 0.9rem;
}
.points {
  font-size: 1.4rem;
  font-weight: 800;
  white-space: nowrap;
}
@media (prefers-reduced-motion: reduce) {
  .bar {
    transition: none;
  }
}
</style>
