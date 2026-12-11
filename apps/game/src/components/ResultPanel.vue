<script setup lang="ts">
import { inject, nextTick, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue';
import { phrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import { playSfx } from '../audio/sfx';
import { hintsLeft } from '../progress/store';
import RewardOffer from './RewardOffer.vue';
import { useAdScreen } from '../ads/activity';
import { INTERSTITIAL_MAX_MS, adService } from '../ads/adService';
import AdBanner from './AdBanner.vue';
import { nextStepKey, resultCountsForAdsKey } from './nextStep';

const props = defineProps<{ stars: number; message: string }>();
const emit = defineEmits<{ again: []; exit: [] }>();

// Bảng giữa hai phần của lượt ôn là "đang chơi" (kịch bản 10.5, SR-Q10): không quảng cáo, không đếm. App cung cấp giá trị
// này (màn trò tự gắn bảng kết quả nên không truyền prop được); đọc một lần khi hiện bảng.
const countsForAds = inject(resultCountsForAdsKey, ref(true)).value;

// Quảng cáo (spec mvp-ads): màn tổng kết đếm cho luật 1 lần mỗi 3 màn; toàn màn hình (app) chỉ hiện khi bấm "Màn tiếp"
// (ui-redesign UI-12, UI-14; mvp-ads CC-16): "Chơi lại" (bé muốn ở lại tập) và "Về đảo" (thoát) không bao giờ có. Không cắt
// lời đọc kết quả. Đặt trong setup để khối quảng cáo con thấy màn này ngay khi gắn.
useAdScreen('result');
if (countsForAds) adService.onResultShown();

/** Không có quảng cáo thì đi tiếp ngay, trong cùng lần chạm (iOS chỉ bật bàn phím khi focus nằm trong cử chỉ). */
let leaving = false;
/** Bảng đã gỡ (vd. nút Back của máy về đảo) trong lúc quảng cáo chưa đóng: không sang màn sau nữa. */
let gone = false;
let timer: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => {
  gone = true;
  clearTimeout(timer);
});
function leave(go: () => void, interstitial = false): void {
  // Bấm hai lần trong lúc quảng cáo đang tải: không cho lượt bấm sau (kể cả nút khác) đi tiếp dưới quảng cáo
  if (leaving) return;
  const ad = interstitial && countsForAds ? adService.maybeInterstitial() : null;
  if (!ad) {
    go();
    return;
  }
  leaving = true;
  // SDK không bao giờ báo đóng: hết giờ an toàn thì vẫn đi tiếp, chỉ một lần
  const safety = new Promise<void>((resolve) => (timer = setTimeout(resolve, INTERSTITIAL_MAX_MS)));
  void Promise.race([ad, safety]).then(() => {
    clearTimeout(timer);
    leaving = false;
    if (!gone) go();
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
// Mỗi sao một tiếng, cùng nhịp lệch `STAR_STEP_MS` của hoạt hình (`animation-delay` của `.star.on` bên dưới); đủ 3 sao thêm tiếng "xong" sau sao cuối. Không có sao thì
// im lặng (không phạt).
const STAR_STEP_MS = 180;
const sfxTimers: ReturnType<typeof setTimeout>[] = [];
function starSounds(): void {
  for (let n = 0; n < Math.min(props.stars, 3); n++)
    sfxTimers.push(setTimeout(() => playSfx('star'), n * STAR_STEP_MS));
  if (props.stars === 3) sfxTimers.push(setTimeout(() => playSfx('complete'), 3 * STAR_STEP_MS + 80));
}
onBeforeUnmount(() => sfxTimers.forEach(clearTimeout));
onMounted(() => {
  root.value?.focus();
  starSounds();
  // Lời đọc kết quả bắt đầu trong cùng lượt hiện màn: xét "đang đọc" sau một nhịp
  void nextTick(() => (settled.value = true));
});
</script>

<template>
  <section ref="root" class="result" data-testid="result" aria-live="polite" tabindex="-1">
    <!-- Tomo tạm là emoji tới khi có hình riêng (audit Q-3); vui khi có sao, động viên khi chưa -->
    <p class="tomo" :class="{ cheer: stars > 0 }" aria-hidden="true">🤖</p>
    <p class="stars" :aria-label="`${stars} trên 3 sao`">
      <span v-for="n in 3" :key="n" class="star" :class="{ on: n <= stars }" aria-hidden="true">★</span>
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
      <button
        v-if="next"
        type="button"
        class="primary main"
        data-testid="result-next"
        @click="leave(next.go, next.interstitial)"
      >
        {{ next.label }}
      </button>
      <button type="button" :class="next ? 'secondary' : 'primary main'" @click="leave(() => emit('again'))">
        Chơi lại
      </button>
      <button type="button" class="secondary" @click="leave(() => emit('exit'))">Về đảo</button>
    </div>
    <AdBanner v-if="countsForAds" placement="interstitial" screen="result" />
  </section>
</template>

<style scoped>
.result {
  background: var(--paper);
  border-radius: 24px;
  padding: 20px 20px 24px;
  text-align: center;
  display: grid;
  gap: 12px;
  border: 2px solid var(--edge);
  box-shadow: 0 6px 0 var(--edge);
}
.tomo {
  margin: 0 auto;
  width: 112px;
  height: 112px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 4.5rem;
  line-height: 1;
  background: var(--sun-soft);
  animation: rise 0.32s cubic-bezier(0.2, 0.9, 0.3, 1.2);
}
.tomo.cheer {
  animation:
    rise 0.32s cubic-bezier(0.2, 0.9, 0.3, 1.2),
    hop 0.5s ease 0.9s 2;
}
.stars {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin: 0;
  font-size: 4rem;
  line-height: 1;
}
/* Sao đạt: vàng có viền nâu đậm (≥ 3:1 trên giấy); sao chưa đạt: xám xanh ≥ 3:1 (audit F-03). */
.star {
  color: var(--star-off);
}
.star.on {
  color: var(--star-on);
  -webkit-text-stroke: 2px var(--star-edge);
  paint-order: stroke fill;
  animation: star-in 0.26s cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
}
/* Sao hiện lần lượt, lệch 180 ms (hướng A, audit mục 5) */
.star.on:nth-child(2) {
  animation-delay: 0.18s;
}
.star.on:nth-child(3) {
  animation-delay: 0.36s;
}
.msg {
  margin: 0;
  font-size: 1.1rem;
}
.actions {
  display: flex;
  gap: 8px 12px;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
}
/* Nút chính to gấp rưỡi; "Chơi lại" / "Về đảo" khi có bước tiếp là nút phụ dạng chữ. */
.actions .main {
  flex-basis: 100%;
  max-width: 320px;
  margin: 0 auto;
  min-height: 72px;
  font-size: 1.5rem;
  border-radius: 24px;
  box-shadow: 0 4px 0 var(--ink);
}
.actions .secondary {
  min-height: 48px;
  background: transparent;
  border-color: transparent;
  color: var(--sea);
  text-decoration: underline;
  text-underline-offset: 4px;
}
@keyframes star-in {
  from {
    transform: scale(0.2) rotate(-30deg);
    opacity: 0;
  }
}
@keyframes rise {
  from {
    transform: translateY(16px);
    opacity: 0;
  }
}
@keyframes hop {
  50% {
    transform: translateY(-8px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .tomo,
  .tomo.cheer,
  .star.on {
    animation: none;
  }
}
</style>
