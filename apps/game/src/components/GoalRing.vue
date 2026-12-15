<script lang="ts">
/**
 * Hồ sơ + ngày → đã đạt mục tiêu ở lần trang chủ hiện trước, trong lần mở app này (chỉ trong bộ nhớ, engagement design §3).
 * Tomo chỉ chúc khi chuyển từ chưa đạt sang đạt, nên mở lại app khi đã đạt rồi thì không chúc lại.
 */
const seen = new Map<string, boolean>();

/** Quên trạng thái đã thấy (test; như mở lại app). */
export function resetGoalCheered(): void {
  seen.clear();
}
</script>

<script setup lang="ts">
import { computed } from 'vue';
import {
  dayKey,
  dayXp,
  goalOf,
  goalView,
  mondayOf,
  numberSegments,
  phrases,
  viSegment,
  weekXp,
  type SpeechSegment,
} from '@study/content';
import { speaker } from '../audio';
import { now } from '../progress/clock';
import { missionTaskOpens } from '../progress/map';
import { activeDoc } from '../progress/store';
import { settings } from '../settings';

/**
 * Vòng Hạt Sáng của hôm nay (engagement Yêu cầu 1.4, EN-Q5 (a)): vòng đầy dần theo điểm / mục tiêu. Hạt chỉ thấy vòng, Mầm
 * thêm số của hôm nay, Chồi / Cây thêm mục tiêu và tổng tuần. Chạm vòng thì Tomo đọc tiến độ.
 */
const today = dayKey(now());
const RADIUS = 26;
const CIRCLE = 2 * Math.PI * RADIUS;

const view = computed(() => goalView(settings.ageGroup));
const goal = computed(() => goalOf(settings));
// Thưởng nhiệm vụ dùng cùng kiểm "việc mở được" với thẻ nhiệm vụ và rương (LL-Q19)
const xp = computed(() => (activeDoc.value ? dayXp(activeDoc.value, today, missionTaskOpens) : 0));
const week = computed(() => (activeDoc.value ? weekXp(activeDoc.value, mondayOf(today), missionTaskOpens) : 0));
const reached = computed(() => xp.value >= goal.value);
const fill = computed(() => Math.min(1, xp.value / goal.value));
const dash = computed(() => `${(fill.value * CIRCLE).toFixed(2)} ${CIRCLE.toFixed(2)}`);

const label = computed(() => {
  if (!view.value.number) return reached.value ? 'Vòng Hạt Sáng đã đầy' : 'Vòng Hạt Sáng hôm nay';
  const base = `Hạt Sáng hôm nay ${xp.value} trên ${goal.value}`;
  return view.value.week ? `${base}, cả tuần ${week.value}` : base;
});

/** Lời Tomo khi chạm vòng: Hạt nghe lời động viên (không có số), nhóm khác nghe số của hôm nay, mục tiêu và tổng tuần. */
function explain(): void {
  const end = reached.value ? phrases.goalReached : phrases.goalKeepGoing;
  if (!view.value.number) {
    void speaker.say([viSegment(end)]);
    return;
  }
  void speaker.say([
    viSegment(phrases.goalRingLabel),
    ...numberSegments(xp.value),
    viSegment(phrases.goalTarget),
    ...numberSegments(goal.value),
    ...(view.value.week
      ? [viSegment(phrases.goalWeek), ...numberSegments(week.value), viSegment(phrases.goalUnit)]
      : []),
    viSegment(end),
  ]);
}

/**
 * Lời chúc khi trang chủ hiện: chỉ khi lần trước (trong lần mở app này) hồ sơ còn chưa đạt mà giờ đã đạt, tức vừa chơi xong
 * lượt đủ điểm (Yêu cầu 1.5, design §3). Lần hiện đầu tiên chỉ ghi nhớ trạng thái. Trang chủ gom lời này với các lời khác rồi
 * đọc một lượt.
 */
function opening(): SpeechSegment[] {
  const doc = activeDoc.value;
  if (!doc) return [];
  const key = `${doc.profileId}|${today}`;
  const before = seen.get(key);
  seen.set(key, reached.value);
  return before === false && reached.value ? [viSegment(phrases.goalReached)] : [];
}

defineExpose({ opening });
</script>

<template>
  <button
    type="button"
    class="goal"
    :class="{ done: reached }"
    data-testid="goal-ring"
    :data-fill="fill.toFixed(2)"
    :aria-label="label"
    @click="explain"
  >
    <svg class="ring" viewBox="0 0 64 64" aria-hidden="true">
      <circle class="track" cx="32" cy="32" :r="RADIUS" />
      <circle class="bar" cx="32" cy="32" :r="RADIUS" :stroke-dasharray="dash" transform="rotate(-90 32 32)" />
      <text x="32" y="38" text-anchor="middle" class="spark">{{ reached ? '🌟' : '✨' }}</text>
    </svg>
    <span v-if="view.number" class="numbers">
      <span class="today" data-testid="goal-today">{{ xp }}</span>
      <span class="of" data-testid="goal-target"> / {{ goal }}</span>
      <span v-if="view.week" class="week" data-testid="goal-week">Tuần: {{ week }}</span>
    </span>
  </button>
</template>

<style scoped>
.goal {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: var(--touch);
  padding: 4px 14px 4px 6px;
  border-radius: 999px;
  border: 2px solid var(--star-edge);
  background: var(--sun-soft);
  color: var(--ink);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.ring {
  width: calc(var(--touch) - 12px);
  height: calc(var(--touch) - 12px);
}
.track,
.bar {
  fill: none;
  stroke-width: 7;
}
.track {
  stroke: var(--paper);
}
.bar {
  stroke: var(--star-edge);
  stroke-linecap: round;
  transition: stroke-dasharray 0.6s ease;
}
.done .bar {
  stroke: var(--leaf);
}
.spark {
  font-size: 26px;
}
.numbers {
  display: grid;
  line-height: 1.1;
}
.today {
  font-size: 1.2rem;
  font-weight: 700;
}
.of,
.week {
  color: var(--ink-soft);
  font-size: 0.85rem;
}
@media (prefers-reduced-motion: reduce) {
  .bar {
    transition: none;
  }
}
</style>
