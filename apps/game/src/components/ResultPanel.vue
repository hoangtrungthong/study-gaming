<script setup lang="ts">
import { inject, nextTick, onMounted, ref, watchEffect } from 'vue';
import { phrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import { hintsLeft } from '../progress/store';
import RewardOffer from './RewardOffer.vue';
import { useAdScreen } from '../ads/activity';
import { INTERSTITIAL_MAX_MS, adService } from '../ads/adService';
import AdBanner from './AdBanner.vue';
import { nextStepKey, resultCountsForAdsKey } from './nextStep';

defineProps<{ stars: number; message: string }>();
const emit = defineEmits<{ again: []; exit: [] }>();

// Bảng giữa hai phần của lượt ôn là "đang chơi" (kịch bản 10.5, SR-Q10): không quảng cáo, không đếm. App cung cấp giá trị
// này (màn trò tự gắn bảng kết quả nên không truyền prop được); đọc một lần khi hiện bảng.
const countsForAds = inject(resultCountsForAdsKey, ref(true)).value;

// Quảng cáo (spec mvp-ads): màn tổng kết đếm cho luật 1 lần mỗi 3 màn; toàn màn hình (app) chỉ hiện khi bấm "Chơi lại" /
// "Về đảo" (CC-16), không cắt lời đọc kết quả. Đặt trong setup để khối quảng cáo con thấy màn này ngay khi gắn.
useAdScreen('result');
if (countsForAds) adService.onResultShown();

/** Không có quảng cáo thì đi tiếp ngay, trong cùng lần chạm (iOS chỉ bật bàn phím khi focus nằm trong cử chỉ). */
let leaving = false;
function leave(event: 'again' | 'exit'): void {
  // Bấm hai lần trong lúc quảng cáo đang tải: không cho lượt bấm sau đi tiếp dưới quảng cáo
  if (leaving) return;
  const ad = countsForAds ? adService.maybeInterstitial() : null;
  const go = () => (event === 'again' ? emit('again') : emit('exit'));
  if (!ad) {
    go();
    return;
  }
  leaving = true;
  // SDK không bao giờ báo đóng: hết giờ an toàn thì vẫn đi tiếp, chỉ một lần
  let timer: ReturnType<typeof setTimeout> | undefined;
  const safety = new Promise<void>((resolve) => (timer = setTimeout(resolve, INTERSTITIAL_MAX_MS)));
  void Promise.race([ad, safety]).then(() => {
    clearTimeout(timer);
    leaving = false;
    go();
  });
}

// Lời mời "+3 Đèn Pin" (spec mvp-ads CK-1): kho còn ít thì mời ở màn tổng kết, qua `RewardOffer` / bộ luật như mọi lời mời.
// Chờ lời đọc kết quả xong mới mời (không cắt lời); không được mời (Mầm, trần ngày, mất mạng…) thì `RewardOffer` tự ẩn.
const HINT_OFFER_MAX = 1;
const hintOffer = ref<'wait' | 'show' | 'done'>(countsForAds && hintsLeft.value <= HINT_OFFER_MAX ? 'wait' : 'done');
const settled = ref(false);
watchEffect(() => {
  if (hintOffer.value === 'wait' && settled.value && !speaker.speaking.value) hintOffer.value = 'show';
});
function hintGranted(): void {
  hintOffer.value = 'done';
  void speaker.say([viSegment(phrases.adRewardHint)]);
}

// Hiện kết quả thì đưa focus vào khung kết quả (nút vừa bấm đã biến mất).
const root = ref<HTMLElement | null>(null);
// Màn còn bước sau (Viết Lại Từ) thì nút đó là nút chính; "Chơi lại" lùi xuống nút phụ.
const next = inject(nextStepKey, ref(null));
onMounted(() => {
  root.value?.focus();
  // Lời đọc kết quả bắt đầu trong cùng lượt hiện màn: xét "đang đọc" sau một nhịp
  void nextTick(() => (settled.value = true));
});
</script>

<template>
  <section ref="root" class="result" data-testid="result" aria-live="polite" tabindex="-1">
    <p class="stars" :aria-label="`${stars} trên 3 sao`">
      <span v-for="n in 3" :key="n" :class="{ on: n <= stars }" aria-hidden="true">★</span>
    </p>
    <p class="msg">{{ message }}</p>
    <slot />
    <RewardOffer
      v-if="hintOffer === 'show'"
      kind="hint"
      screen="result"
      @granted="hintGranted"
      @declined="hintOffer = 'done'"
    />
    <div class="actions">
      <button v-if="next" type="button" class="primary" data-testid="result-next" @click="next.go()">
        {{ next.label }}
      </button>
      <button type="button" :class="{ primary: !next }" @click="leave('again')">Chơi lại</button>
      <button type="button" @click="leave('exit')">Về đảo</button>
    </div>
    <AdBanner v-if="countsForAds" placement="interstitial" screen="result" />
  </section>
</template>

<style scoped>
.result {
  background: var(--paper);
  border-radius: 24px;
  padding: 24px;
  text-align: center;
  display: grid;
  gap: 12px;
  border: 2px solid var(--sea-200);
}
.stars {
  font-size: 3rem;
  margin: 0;
  letter-spacing: 6px;
  color: var(--sea-200);
}
.stars .on {
  color: var(--sun);
}
.msg {
  margin: 0;
  font-size: 1.1rem;
}
.actions {
  display: flex;
  gap: 12px;
  justify-content: center;
  flex-wrap: wrap;
}
</style>
