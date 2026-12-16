<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { dayClaimKey, dayKey, isLittle, phrases, viSegment, type SpeechSegment } from '@study/content';
import { speaker } from '../audio';
import { now } from '../progress/clock';
import { activeDoc } from '../progress/store';
import { settings } from '../settings';
import { chestSeen, chestSegments, markChestSeen } from './chest';
import { readLabel } from './readLabel';

/**
 * Màn mở rương ngày (learning-loop design §5.4): trang chủ hiện rương của hôm nay mà máy này chưa mở (rương tự vào kho lúc
 * việc cuối xong, LL-Q9), Tomo đọc phần quà, một nút "Cảm ơn Tomo" đóng và ghi đã xem. Không quảng cáo, không liên kết mua
 * (LL-Q10): không dùng `adService`. Hạt không có rương (LL-Q15).
 */
const today = dayKey(now());
const key = dayClaimKey(today);
const little = computed(() => isLittle(settings.ageGroup));

/** Vừa đóng trong lần hiện này (`localStorage` không báo đổi cho `computed`). */
const closed = ref<string | null>(null);
const claim = computed(() => (settings.ageGroup === 'hat' ? undefined : activeDoc.value?.claims?.[key]));
const visible = computed(() => {
  const id = activeDoc.value?.profileId;
  if (!id || !claim.value || closed.value === `${id}|${key}`) return false;
  return !chestSeen(id, key);
});
const hints = computed(() => claim.value?.hints ?? 0);
const thanks = ref<HTMLButtonElement | null>(null);
/** Rương đã được báo bằng lời trong lần hiện này (hồ sơ|khoá): lời của trang chủ và của `watch` chỉ đọc một trong hai. */
let announced: string | null = null;

/** Lần đầu báo rương này thì `true` và ghi nhớ; đã báo thì `false`. */
function firstAnnounce(): boolean {
  const id = `${activeDoc.value?.profileId}|${key}`;
  if (announced === id) return false;
  announced = id;
  return true;
}

function segments(): SpeechSegment[] {
  return chestSegments(hints.value);
}

function read(): void {
  void speaker.say(segments());
}

/** Mầm nghe tên nút rồi mới đóng (Yêu cầu 11.2), chờ tối đa chừng này để giọng hỏng không giữ bé. */
const LITTLE_LABEL_MAX_MS = 1500;
let closing = false;
let alive = true;

function shut(id: string): void {
  markChestSeen(id, key, today);
  closed.value = `${id}|${key}`;
}

async function close(): Promise<void> {
  // Lấy hồ sơ trước khi chờ đọc: đổi hồ sơ trong lúc đó không ghi nhầm rương của hồ sơ mới
  const id = activeDoc.value!.profileId;
  if (!little.value) {
    shut(id);
    return;
  }
  if (closing) return;
  closing = true;
  await readLabel(() => speaker.say([viSegment(phrases.chestThanks)]), LITTLE_LABEL_MAX_MS);
  closing = false;
  if (alive) shut(id);
}

// Rương xuất hiện khi trang chủ đang mở (nhận sau đồng bộ): Tomo đọc ngay. Lúc trang chủ mới hiện (rương nhận khi thẻ nhiệm
// vụ gắn) thì `HomeView` gom lời qua `opening()`; `watch` chạy sau nên không đọc lại.
watch(
  visible,
  (shown) => {
    if (!shown) return;
    if (firstAnnounce()) read();
    thanks.value?.focus();
  },
  { flush: 'post' },
);

/** Lời khi trang chủ hiện: rương chưa mở thì lời tặng quà (thay lời khen xong nhiệm vụ của `MissionCard`). */
function opening(): SpeechSegment[] {
  if (!visible.value || !firstAnnounce()) return [];
  void nextTick(() => thanks.value?.focus());
  return segments();
}

onBeforeUnmount(() => {
  alive = false;
});

defineExpose({ opening });
</script>

<template>
  <div v-if="visible" class="backdrop" data-testid="chest">
    <section
      class="chest"
      :class="{ little }"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chest-title"
      @keydown.esc="close"
    >
      <button
        type="button"
        class="gift"
        :aria-label="`Nghe lại: ${phrases.chestTitle}`"
        data-testid="chest-read"
        @click="read"
      >
        <span class="lid" aria-hidden="true">🎀</span>
        <span class="box" aria-hidden="true">🎁</span>
      </button>
      <h2 id="chest-title">{{ phrases.chestTitle }}</h2>
      <p class="reward" data-testid="chest-hints">
        <span aria-hidden="true">🔦</span> +{{ hints }} <span class="unit">Đèn Pin</span>
      </p>
      <button ref="thanks" type="button" class="primary thanks" data-testid="chest-close" @click="close">
        {{ phrases.chestThanks }}
      </button>
    </section>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  padding: 16px;
  background: var(--scrim);
}
.chest {
  width: min(400px, 100%);
  background: var(--paper);
  border-radius: 24px;
  padding: 20px;
  display: grid;
  justify-items: center;
  gap: 10px;
  text-align: center;
  box-shadow: var(--e3);
  animation: rise 0.35s ease-out;
}
.gift {
  position: relative;
  display: grid;
  place-items: center;
  width: 112px;
  height: 112px;
  border: none;
  border-radius: 50%;
  background: var(--sun-soft);
  cursor: pointer;
}
.box {
  font-size: 4rem;
  line-height: 1;
  animation: shake 0.6s ease-in-out 0.2s;
}
/* Nơ bay lên như nắp hộp vừa mở */
.lid {
  position: absolute;
  top: 6px;
  font-size: 1.6rem;
  opacity: 0;
  animation: open 0.6s ease-out 0.8s forwards;
}
.chest h2 {
  margin: 0;
  font-size: 1.3rem;
  line-height: 1.4;
}
.reward {
  margin: 0;
  font-family: var(--font-display);
  font-size: calc(var(--text-2xl) * var(--type-scale));
  font-weight: 700;
  color: var(--success);
}
.thanks {
  min-height: 48px;
  min-width: 60%;
}
/* Mầm: vùng chạm lớn (≥ 80 px, design §5.4) */
.little .thanks {
  min-height: 80px;
  font-size: 1.3rem;
}
.little .gift {
  width: 128px;
  height: 128px;
}
@keyframes rise {
  from {
    transform: translateY(16px);
    opacity: 0;
  }
}
@keyframes shake {
  25% {
    transform: rotate(-8deg);
  }
  50% {
    transform: rotate(8deg) scale(1.08);
  }
  75% {
    transform: rotate(-4deg);
  }
}
@keyframes open {
  from {
    transform: translateY(14px);
    opacity: 0;
  }
  to {
    transform: translateY(-10px) rotate(-12deg);
    opacity: 1;
  }
}
/* Giảm chuyển động: bỏ lắc hộp và nắp bay, nơ hiện sẵn */
@media (prefers-reduced-motion: reduce) {
  .chest,
  .box {
    animation: none;
  }
  .lid {
    animation: none;
    opacity: 1;
    transform: translateY(-10px);
  }
}
</style>
