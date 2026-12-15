<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { ENERGY_MAX, phrases } from '@study/content';
import { speaker } from '../audio';
import { lampsLeft, lampsSpeech, tickEnergy } from '../progress/energy';

/**
 * Đèn Năng Lượng của Cây (engagement Yêu cầu 4): "🔋 n/5" ở trang chủ, bản đồ đảo và thanh đầu trò. Đèn tự sáng lại theo giờ
 * nên cập nhật mỗi lúc khi còn trên màn. Chạm thì Tomo đọc số đèn, bao lâu có đèn mới, cách nạp đầy.
 */
defineProps<{ compact?: boolean }>();

const TICK_MS = 20_000;
let timer: ReturnType<typeof setInterval> | undefined;
tickEnergy();
onMounted(() => (timer = setInterval(tickEnergy, TICK_MS)));
onBeforeUnmount(() => clearInterval(timer));

const lamps = computed(() => lampsLeft());
const label = computed(() => `${phrases.energyName} còn ${lamps.value} trên ${ENERGY_MAX}`);
</script>

<template>
  <button
    type="button"
    class="lamps"
    :class="{ empty: lamps === 0, compact }"
    data-testid="energy-lamps"
    :data-lamps="lamps"
    :aria-label="label"
    @click="speaker.say(lampsSpeech())"
  >
    <span aria-hidden="true">🔋</span>
    <!-- Số đèn lớn, "/5" nhỏ và nhạt (như vòng Hạt Sáng) để không lẫn với tiến độ "1/4" của thanh đầu trò -->
    <span class="count" aria-hidden="true">{{ lamps }}</span>
    <span class="of" aria-hidden="true">/{{ ENERGY_MAX }}</span>
  </button>
</template>

<style scoped>
.lamps {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: var(--touch);
  padding: 4px 12px;
  border-radius: 999px;
  border: 2px solid var(--leaf);
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}
.count {
  font-size: 1.1rem;
}
.of {
  color: var(--ink-soft);
  font-size: 0.8rem;
  font-weight: 600;
}
.lamps.compact {
  padding: 2px 8px;
}
/* Hết đèn không chỉ báo bằng màu: số 0/5 vẫn hiện và lời nhắc ở bản đồ */
.lamps.empty {
  border-style: dashed;
  border-color: var(--ink-soft);
  background: var(--sun-soft);
}
</style>
