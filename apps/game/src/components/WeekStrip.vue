<script setup lang="ts">
import { computed } from 'vue';
import { dayKey, weekProgress, type WeekProgress } from '@study/content';
import { speaker } from '../audio';
import { now } from '../progress/clock';
import { activeDoc } from '../progress/store';
import { settings } from '../settings';
import { weekSegments } from './chest';

/**
 * Tiến độ nhiệm vụ tuần (learning-loop design §6.4, LL-Q16): Chồi / Cây một dải 7 ô thứ Hai → Chủ nhật, ô có rương ngày tô
 * màu, ô hôm nay viền, cuối dải "🎁 2/4" (đã nhận rương tuần thì "🎁 Đã mở"); `little` (Mầm) một hộp quà nhỏ kèm chấm, không
 * chữ phải đọc. Chạm thì Tomo đọc tiến độ. Không đếm ngược, không câu "sắp hết tuần" (Yêu cầu 8.3). Hạt không có tuần
 * (LL-Q15): không hiện gì.
 */
withDefaults(defineProps<{ little?: boolean }>(), { little: false });

const DAY_NAMES = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;
const today = dayKey(now());
/** Ô của hôm nay (0 = thứ Hai). */
const todayIndex = (now().getDay() + 6) % 7;

const week = computed<WeekProgress | null>(() => {
  const doc = activeDoc.value;
  if (!doc || settings.ageGroup === 'hat') return null;
  return weekProgress(doc, today, settings.ageGroup);
});
const shown = computed(() => Math.min(week.value!.done, week.value!.goal));
const label = computed(() =>
  week.value!.claimed
    ? `Tuần này đã xong ${week.value!.done} ngày, đã mở rương tuần`
    : `Tuần này đã xong ${shown.value} trên ${week.value!.goal} ngày`,
);

function read(): void {
  void speaker.say(weekSegments(week.value!));
}
</script>

<template>
  <button
    v-if="week && little"
    type="button"
    class="week-little"
    :class="{ claimed: week.claimed }"
    data-testid="week-strip"
    :aria-label="label"
    @click="read"
  >
    <span class="gift" aria-hidden="true">🎁</span>
    <span class="dots" aria-hidden="true">
      <span v-for="i in week.goal" :key="i" class="dot" :class="{ got: week.claimed || i <= week.done }" />
    </span>
  </button>
  <button v-else-if="week" type="button" class="week" data-testid="week-strip" :aria-label="label" @click="read">
    <span class="days" aria-hidden="true">
      <span
        v-for="(name, i) in DAY_NAMES"
        :key="name"
        class="day"
        :class="{ got: week.days[i], today: i === todayIndex }"
        :data-testid="`week-day-${i}`"
        >{{ name }}</span
      >
    </span>
    <span class="goal" aria-hidden="true" data-testid="week-goal"
      >🎁 {{ week.claimed ? 'Đã mở' : `${shown}/${week.goal}` }}</span
    >
  </button>
</template>

<style scoped>
.week {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: var(--touch);
  padding: 4px 6px;
  border: none;
  border-radius: 14px;
  background: none;
  font: inherit;
  cursor: pointer;
}
.days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
  flex: 1;
  min-width: 0;
}
.day {
  display: grid;
  place-items: center;
  min-height: 32px;
  border-radius: 10px;
  border: 2px solid transparent;
  background: var(--sea-50);
  color: var(--ink-soft);
  font-size: 0.85rem;
  font-weight: 700;
}
.day.got {
  background: var(--leaf-soft);
  color: var(--success);
}
.day.today {
  border-color: var(--sea);
}
.goal {
  flex: none;
  font-weight: 700;
  white-space: nowrap;
}
/* Mầm: hộp quà cạnh nút "Chơi" lớn, cao bằng nút (vùng chạm ≥ 80 px) */
.week-little {
  display: grid;
  place-items: center;
  align-content: center;
  gap: 6px;
  min-width: calc(var(--touch) * 1.5);
  min-height: calc(var(--touch) * 1.5);
  padding: var(--space-2);
  border: 2px solid var(--edge);
  border-radius: var(--radius-panel);
  background: var(--paper);
  font: inherit;
  cursor: pointer;
}
.week-little .gift {
  font-size: var(--text-2xl);
  line-height: 1;
}
.week-little.claimed {
  background: var(--leaf-soft);
}
.dots {
  display: flex;
  gap: 6px;
}
.dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid var(--success);
}
.dot.got {
  background: var(--success);
}
</style>
