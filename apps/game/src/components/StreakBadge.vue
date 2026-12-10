<script lang="ts">
/** Hồ sơ đã được báo vé nghỉ / chuỗi về 0 trong lần mở app này (chỉ trong bộ nhớ, design §4.2). */
const announced = new Set<string>();

/** Quên các hồ sơ đã báo (test; như mở lại app). */
export function resetStreakAnnounced(): void {
  announced.clear();
}
</script>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { addDays, computeStreak, dayKey, numberSegments, phrases, viSegment, type SpeechSegment } from '@study/content';
import { speaker } from '../audio';
import { now } from '../progress/clock';
import { activeDoc } from '../progress/store';

const today = dayKey(now());
const streak = computed(() => computeStreak(activeDoc.value?.activeDays ?? [], today));
/** Phụ đề của lời báo khi mở. */
const notice = ref('');

/** Tomo giải thích chuỗi; số đọc bằng các đoạn tạo sẵn (`numberSegments`), cả chuỗi dài trên 100 ngày. */
function explain(): void {
  const { current, best, tickets } = streak.value;
  void speaker.say([
    viSegment(phrases.streakNow),
    ...numberSegments(current),
    viSegment(phrases.streakDays),
    viSegment(phrases.streakBest),
    ...numberSegments(best),
    viSegment(phrases.streakDays),
    viSegment(phrases.streakTickets),
    ...numberSegments(tickets),
    viSegment(phrases.streakExplain),
  ]);
}

/**
 * Lời báo khi mở trang chủ, mỗi hồ sơ một lần mỗi lần mở app (Yêu cầu 7.3): vé vừa bù ngày hôm qua thì "Vé nghỉ đã giữ
 * chuỗi", chuỗi về 0 (đã từng học) thì động viên. `HomeView` gom lời này với lời của thẻ nhiệm vụ rồi đọc một lượt.
 */
function opening(): SpeechSegment[] {
  const doc = activeDoc.value;
  if (!doc || announced.has(doc.profileId)) return [];
  announced.add(doc.profileId);
  const { coveredDays, current } = streak.value;
  if (coveredDays.includes(addDays(today, -1))) notice.value = phrases.streakTicketSaved;
  else if (current === 0 && doc.activeDays.length > 0) notice.value = phrases.streakReset;
  return notice.value ? [viSegment(notice.value)] : [];
}

defineExpose({ opening });
</script>

<template>
  <div class="streak-box">
    <button
      type="button"
      class="streak"
      data-testid="streak"
      :aria-label="`Chuỗi ${streak.current} ngày, kỷ lục ${streak.best} ngày, ${streak.tickets} vé nghỉ`"
      @click="explain"
    >
      <span class="flame" aria-hidden="true">🔥</span>
      <span class="now" data-testid="streak-current">{{ streak.current }}</span><span class="unit"> ngày</span>
      <!-- Chip gọn cạnh hình đại diện (audit việc 9): kỷ lục chỉ còn trong tên nút và lời Tomo giải thích khi chạm -->
      <span class="sr-only" data-testid="streak-best">Kỷ lục {{ streak.best }}</span>
      <span class="tickets" data-testid="streak-tickets"
        ><span aria-hidden="true">🎟️</span> {{ streak.tickets }}<span class="unit"> vé</span></span
      >
    </button>
    <p v-if="notice" class="notice" role="status" data-testid="streak-notice">{{ notice }}</p>
  </div>
</template>

<style scoped>
/* Chip nằm trong hàng công cụ của trang chủ; lời báo xuống dòng riêng bên dưới hàng đó. */
.streak-box {
  display: contents;
}
.streak {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 48px;
  padding: 4px 12px;
  border-radius: 999px;
  border: 2px solid var(--star-edge);
  background: var(--sun-soft);
  color: var(--ink);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.flame {
  font-size: 1.3rem;
}
.now {
  font-size: 1.3rem;
  font-weight: 700;
}
.tickets {
  margin-left: 4px;
  color: var(--ink-soft);
  font-size: 0.95rem;
}
.notice {
  flex-basis: 100%;
  order: 99;
  margin: 0;
  padding: 8px 12px;
  border-radius: 14px;
  background: var(--leaf-soft);
}
</style>
