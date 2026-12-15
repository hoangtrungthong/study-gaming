<script setup lang="ts">
import { isLittle } from '@study/content';
import { computed } from 'vue';
import { settings } from '../settings';
import { playingLamps } from '../progress/energy';
import EnergyLamps from './EnergyLamps.vue';

/**
 * Thanh trên cùng dùng chung cho 9 trò (audit 2026-12-10 việc 8): [← Đảo] [tên trò + thanh tiến độ] [Đèn Pin], và hàng
 * "🔊 Nghe lại" luôn ngay dưới thanh. Trò đặt nút Đèn Pin vào slot `hint` (mỗi trò tự quyết khi nào tắt), số liệu riêng
 * (điểm, chậu hoa, giờ của Mưa Chữ) vào slot `stats`.
 *
 * `progress.text`: chữ cạnh thanh (mặc định `value/max`, vd. "3/5"); `replay`: `data-testid` của nút Nghe lại, không có
 * thì không hiện hàng Nghe lại.
 */
const props = defineProps<{
  title: string;
  /** `fill`: số đã làm xong để tô thanh (mặc định `value`); trò hỏi lần lượt đặt `value` = câu đang hỏi, `fill` = số câu đã xong. */
  progress?: { value: number; max: number; text?: string; fill?: number };
  replay?: string;
  replayDisabled?: boolean;
  /** Chữ nút quay lại; thiếu = "← Đảo". Trò của góc riêng (Luyện gõ) về góc của nó. */
  backLabel?: string;
}>();
defineEmits<{ exit: []; replay: [] }>();

const percent = computed(() => {
  const p = props.progress;
  if (!p || p.max <= 0) return 0;
  return Math.min(100, Math.max(0, ((p.fill ?? p.value) / p.max) * 100));
});
</script>

<template>
  <header class="hud" data-testid="game-hud">
    <button class="back" type="button" data-testid="game-back" @click="$emit('exit')">
      {{ backLabel ?? '← Đảo' }}
    </button>
    <div class="mid">
      <h2 tabindex="-1">{{ title }}</h2>
      <div v-if="progress" class="progress">
        <span
          class="track"
          role="progressbar"
          :aria-label="`Tiến độ ${title}`"
          aria-valuemin="0"
          :aria-valuemax="progress.max"
          :aria-valuenow="progress.value"
          :aria-valuetext="progress.text ?? `${progress.value}/${progress.max}`"
          data-testid="game-progress"
        >
          <span class="fill" :style="{ width: `${percent}%` }"></span>
        </span>
        <span class="count">{{ progress.text ?? `${progress.value}/${progress.max}` }}</span>
      </div>
      <slot name="stats" />
    </div>
    <div class="side">
      <!-- Đèn Năng Lượng của Cây khi chơi màn có tính đèn; đèn chỉ trừ lúc xong màn nên không đổi giữa lượt -->
      <EnergyLamps v-if="playingLamps" compact />
      <slot name="hint" />
    </div>
  </header>
  <div v-if="replay" class="replay-row">
    <button
      type="button"
      class="replay"
      :class="{ big: isLittle(settings.ageGroup) }"
      :data-testid="replay"
      :disabled="replayDisabled"
      @click="$emit('replay')"
    >
      <span aria-hidden="true">🔊</span> Nghe lại
    </button>
  </div>
</template>

<style scoped>
.hud {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
}
.mid {
  display: grid;
  gap: 4px;
  min-width: 0;
  justify-items: center;
}
h2 {
  margin: 0;
  max-width: 100%;
  font-size: 1.2rem;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.progress {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: 320px;
}
.track {
  flex: 1;
  height: 12px;
  border-radius: 999px;
  background: var(--paper);
  border: 2px solid var(--edge);
  overflow: hidden;
}
.fill {
  display: block;
  height: 100%;
  background: var(--success);
  border-radius: inherit;
  transition: width 0.3s ease;
}
.count {
  font-weight: 700;
  font-size: 0.95rem;
  white-space: nowrap;
}
.side {
  display: flex;
  align-items: center;
  gap: 6px;
  justify-content: flex-end;
}
.replay-row {
  display: flex;
  justify-content: center;
}
.replay {
  min-height: 56px;
  padding: 8px 24px;
  border-radius: 28px;
  border: 2px solid var(--sea);
  background: var(--sea-50);
  box-shadow: 0 4px 0 var(--sea);
  font: inherit;
  font-size: 1.25rem;
  font-weight: 700;
  cursor: pointer;
}
/* Mầm: nút Nghe lại to như trước khi có HUD chung (kịch bản §4: vùng chạm lớn) */
.replay.big {
  min-height: 72px;
  padding: 10px 32px;
  font-size: 1.4rem;
}
.replay:disabled {
  border-style: dashed;
  box-shadow: none;
  color: var(--ink-soft);
  cursor: default;
}
.replay:active:not(:disabled) {
  transform: translateY(2px);
}
@media (max-width: 480px) {
  h2 {
    font-size: 1.05rem;
  }
}
</style>
