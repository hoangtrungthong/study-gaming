<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { phrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import { useAdScreen } from '../ads/activity';
import { adService } from '../ads/adService';
import type { AdScreen, RewardKind } from '../ads/types';
import { readLabel } from './readLabel';

// Lời mời thưởng (spec mvp-ads, Yêu cầu 4): người chơi tự chọn xem quảng cáo, hoặc "Nhận ngay" khi đã mua gói bỏ quảng cáo
// (CC-15); luôn có "Thôi" ngang hàng, không bao giờ là bước bắt buộc. Lời mời được đọc thành tiếng. `doubleDecor`: `matchId`
// là mã vùng của đồ thưởng (phase-2 việc 19.3).
const props = defineProps<{ kind: RewardKind; screen: AdScreen; matchId?: string }>();
const emit = defineEmits<{ granted: []; declined: [] }>();

/** Chờ đọc xong lời báo (chưa có quảng cáo / chưa cộng được quà) tối đa chừng này rồi mới cho chơi tiếp. */
const NOTICE_READ_MAX_MS = 4000;

const TEXT = {
  revive: { watch: phrases.adOfferRevive, free: phrases.adOfferReviveFree, gift: '+1 🌼' },
  hint: { watch: phrases.adOfferHint, free: phrases.adOfferHintFree, gift: '+3 🔦' },
  doubleDecor: { watch: phrases.adOfferDecor, free: phrases.adOfferDecorFree, gift: '+1 🎁' },
} as const;

useAdScreen(props.screen);
// Quyết định một lần khi mở: lời mời đang đọc không làm lời mời tự biến mất.
const offer = adService.rewardOffer(props.kind, props.screen, props.matchId);
const text = offer === 'free' ? TEXT[props.kind].free : TEXT[props.kind].watch;
const busy = ref(false);
const main = ref<HTMLButtonElement | null>(null);

async function accept(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  // Lỗi bất ngờ không được giữ bé kẹt ở lời mời
  const result = await (
    offer === 'free'
      ? adService.claimFree(props.kind, props.screen, props.matchId)
      : adService.showRewarded(props.kind, props.screen, props.matchId)
  ).catch(() => 'unavailable' as const);
  busy.value = false;
  if (result === 'granted') {
    emit('granted');
    return;
  }
  // Báo nhẹ, đọc thành tiếng: xem xong mà chưa cộng được quà / chưa có quảng cáo (chỉ khi xem)
  const notice =
    result === 'grant-failed'
      ? phrases.adGrantFailed
      : offer === 'watch' && result === 'unavailable'
        ? phrases.adUnavailable
        : null;
  if (notice) await readLabel(() => speaker.say([viSegment(notice)]), NOTICE_READ_MAX_MS);
  emit('declined');
}

onMounted(() => {
  if (offer === 'none') {
    emit('declined');
    return;
  }
  main.value?.focus();
  void speaker.say([viSegment(text)]);
});
</script>

<template>
  <section v-if="offer !== 'none'" class="offer" data-testid="reward-offer" aria-live="polite">
    <p class="text">{{ text }}</p>
    <div class="actions">
      <button
        ref="main"
        type="button"
        class="primary"
        :data-testid="offer === 'free' ? 'reward-free' : 'reward-watch'"
        :disabled="busy"
        @click="accept"
      >
        {{ offer === 'free' ? '🎁 Nhận ngay' : '📺 Xem quảng cáo' }} ({{ TEXT[kind].gift }})
      </button>
      <button type="button" class="secondary" data-testid="reward-decline" :disabled="busy" @click="emit('declined')">
        Thôi
      </button>
    </div>
  </section>
</template>

<style scoped>
.offer {
  background: var(--paper);
  border-radius: 24px;
  padding: 20px;
  display: grid;
  gap: 16px;
  text-align: center;
  border: 2px solid var(--sea-200);
}
.text {
  margin: 0;
  font-size: 1.1rem;
}
.actions {
  display: flex;
  gap: 16px;
  justify-content: center;
  flex-wrap: wrap;
}
.actions button {
  min-height: 48px;
}
.secondary {
  font: inherit;
  font-weight: 700;
  padding: 12px 20px;
  border-radius: 16px;
  border: 2px solid var(--sea-200);
  background: var(--paper);
  cursor: pointer;
}
</style>
