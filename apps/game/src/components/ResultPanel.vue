<script setup lang="ts">
import { inject, nextTick, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue';
import { phrases, viSegment } from '@study/content';
import { speaker } from '../audio';
import { playSfx } from '../audio/sfx';
import { hintsLeft } from '../progress/store';
import { energyNoteSpeech, energyNoteText } from '../progress/energy';
import RewardOffer from './RewardOffer.vue';
import { useAdScreen } from '../ads/activity';
import { INTERSTITIAL_MAX_MS, adService } from '../ads/adService';
import AdBanner from './AdBanner.vue';
import UiButton from './UiButton.vue';
import { nextStepKey, resultCountsForAdsKey, resultEnergyKey, resultShowStarsKey } from './nextStep';

const props = defineProps<{
  /** Thiếu: lượt không có sao (Thử thách tốc độ của Luyện gõ, phase-2 design §2.5), không hiện hàng sao. */
  stars?: number;
  message: string;
  /** Chữ nút rời bảng; thiếu = "Về đảo". Trò của góc riêng (Luyện gõ) về góc của nó. */
  exitLabel?: string;
}>();
const emit = defineEmits<{ again: []; exit: [] }>();

// Bảng giữa hai phần của lượt ôn là "đang chơi" (kịch bản 10.5, SR-Q10): không quảng cáo, không đếm. App cung cấp giá trị
// này (màn trò tự gắn bảng kết quả nên không truyền prop được); đọc một lần khi hiện bảng.
const countsForAds = inject(resultCountsForAdsKey, ref(true)).value;
// Bảng giữa các phần của bài Thử vượt không có sao (điểm thật là số câu trên 12, engagement chốt 2026-12-15).
const stars = inject(resultShowStarsKey, ref(true)).value ? props.stars : undefined;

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
// Lời báo Đèn Năng Lượng (Cây): có khi lượt đã ghi xong; chờ lời đọc kết quả xong rồi Tomo đọc, trước lời mời Đèn Pin.
const energy = inject(resultEnergyKey, ref(null));
const energySaid = ref(false);
watchEffect(() => {
  if (!energy.value || energySaid.value || !settled.value || speaker.speaking.value) return;
  energySaid.value = true;
  void speaker.say(energyNoteSpeech(energy.value));
});
watchEffect(() => {
  const energyDone = energy.value === null || energySaid.value;
  if (hintOffer.value === 'wait' && energyDone && settled.value && !speaker.speaking.value) hintOffer.value = 'show';
});
function hintGranted(): void {
  hintOffer.value = 'done';
  void speaker.say([viSegment(phrases.adRewardHint)]);
}

// Hiện kết quả thì đưa focus vào khung kết quả (nút vừa bấm đã biến mất).
const root = ref<HTMLElement | null>(null);

/**
 * Giữ Tab / Shift+Tab trong lớp phủ (aria-modal) như SafariSavePrompt: màn trò bên dưới vẫn gắn, không để focus rơi xuống
 * nút bị che. Tìm lại mỗi lần vì lời mời Đèn Pin / quảng cáo hiện sau. Gắn ở lớp phủ (không chỉ khung) để Tab sau khi chạm
 * vùng tối vẫn bị giữ.
 */
const FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), [tabindex]:not([tabindex="-1"])';
function trapTab(event: KeyboardEvent): void {
  const items = [...root.value!.querySelectorAll<HTMLElement>(FOCUSABLE)];
  const first = items[0];
  const last = items.at(-1);
  const active = document.activeElement;
  if (!first || !last) {
    event.preventDefault();
    root.value!.focus();
  } else if (event.shiftKey && (active === first || active === root.value || !root.value!.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !root.value!.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}
// Màn còn bước sau (Viết Lại Từ) thì nút đó là nút chính; "Chơi lại" lùi xuống nút phụ.
const next = inject(nextStepKey, ref(null));
// Mỗi sao một tiếng, cùng nhịp lệch `STAR_STEP_MS` của hoạt hình (`animation-delay` của `.star.on` bên dưới); đủ 3 sao thêm tiếng "xong" sau sao cuối. Không có sao thì
// im lặng (không phạt).
const STAR_STEP_MS = 180;
const sfxTimers: ReturnType<typeof setTimeout>[] = [];
function starSounds(): void {
  for (let n = 0; n < Math.min(stars ?? 0, 3); n++) sfxTimers.push(setTimeout(() => playSfx('star'), n * STAR_STEP_MS));
  if (stars === 3) sfxTimers.push(setTimeout(() => playSfx('complete'), 3 * STAR_STEP_MS + 80));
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
  <!--
    Lớp phủ kết quả (spec ui-redesign Yêu cầu 3, audit F-37): kết quả không trộn vào màn trò mà phủ lên trên thanh đầu trò và
    phần còn lại của màn. Dưới các hộp thoại của App (cổng phụ huynh, nghỉ chơi: z-index 20). Focus vào khung đã đọc nhãn và
    nội dung nên không cần aria-live (tránh đọc hai lần).
  -->
  <!-- Chạm vùng tối không làm mất focus khỏi lớp phủ (mousedown là lúc trình duyệt đổi focus) -->
  <div class="result-overlay" data-testid="result-overlay" @keydown.tab="trapTab" @mousedown.self.prevent>
    <section
      ref="root"
      class="result"
      data-testid="result"
      role="dialog"
      aria-modal="true"
      aria-label="Kết quả"
      tabindex="-1"
    >
      <!-- Tomo tạm là emoji tới khi có hình riêng (việc 9); vui khi có sao, động viên khi chưa -->
      <p class="tomo" :class="{ cheer: stars !== 0 }" aria-hidden="true">🤖</p>
      <p v-if="stars !== undefined" class="stars" :aria-label="`${stars} trên 3 sao`">
        <span v-for="n in 3" :key="n" class="star" :class="{ on: n <= stars }" aria-hidden="true">★</span>
      </p>
      <p class="msg">{{ message }}</p>
      <p v-if="energy" class="energy" data-testid="result-energy">
        <span aria-hidden="true">🔋</span> {{ energyNoteText(energy) }}
      </p>
      <slot />
      <RewardOffer
        v-if="hintOffer === 'show'"
        kind="hint"
        screen="result"
        @granted="hintGranted"
        @declined="hintOffer = 'done'"
      />
      <div class="actions">
        <UiButton
          v-if="next"
          variant="primary"
          big
          class="main"
          data-testid="result-next"
          @click="leave(next.go, next.interstitial)"
        >
          {{ next.label }}
        </UiButton>
        <UiButton
          :variant="next ? 'ghost' : 'primary'"
          :big="!next"
          :class="{ main: !next }"
          @click="leave(() => emit('again'))"
        >
          Chơi lại
        </UiButton>
        <UiButton variant="ghost" @click="leave(() => emit('exit'))">
          {{ exitLabel ?? 'Về đảo' }}
        </UiButton>
      </div>
      <AdBanner v-if="countsForAds" placement="interstitial" screen="result" />
    </section>
  </div>
</template>

<style scoped>
.result-overlay {
  position: fixed;
  inset: 0;
  z-index: 15;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  /* Cuộn trong lớp phủ không kéo theo trang bên dưới */
  overscroll-behavior: contain;
  /* Cộng vùng an toàn (tai thỏ, thanh điều hướng; audit F-15) */
  padding: calc(var(--space-4) + var(--safe-top)) calc(var(--space-4) + var(--safe-right))
    calc(var(--space-4) + var(--safe-bottom)) calc(var(--space-4) + var(--safe-left));
  background: var(--scrim);
  animation: fade-in var(--dur-appear) ease-out;
}
.result {
  /* margin auto: ở giữa khi vừa màn, cuộn được từ đầu khi dài hơn màn (place-items: center sẽ cắt mất phần trên) */
  margin: auto;
  width: min(480px, 100%);
  background: var(--paper);
  border-radius: var(--radius-panel);
  padding: var(--space-5) var(--space-5) var(--space-5);
  text-align: center;
  display: grid;
  gap: var(--space-3);
  border: 2px solid var(--edge);
  box-shadow:
    var(--e2) var(--edge),
    var(--e3);
  animation: rise var(--dur-appear) var(--ease-pop);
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
  animation: rise var(--dur-correct) var(--ease-pop);
}
.tomo.cheer {
  animation:
    rise var(--dur-correct) var(--ease-pop),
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
  animation: star-in var(--dur-star) var(--ease-pop) both;
}
/* Sao hiện lần lượt, lệch 180 ms (hướng A, audit mục 5) */
.star.on:nth-child(2) {
  animation-delay: var(--dur-star-stagger);
}
.star.on:nth-child(3) {
  animation-delay: calc(var(--dur-star-stagger) * 2);
}
.msg {
  margin: 0;
  font-size: 1.1rem;
}
.energy {
  margin: 0;
  color: var(--ink-soft);
}
.actions {
  display: flex;
  gap: 8px 12px;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
}
/* Nút chính to gấp rưỡi, cả hàng; "Chơi lại" / "Về đảo" khi có bước tiếp là nút chữ (UiButton ghost). */
.actions .main {
  flex-basis: 100%;
  max-width: 320px;
  margin: 0 auto;
}
@keyframes star-in {
  from {
    transform: scale(0.2) rotate(-30deg);
    opacity: 0;
  }
}
@keyframes fade-in {
  from {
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
  .result-overlay,
  .result,
  .tomo,
  .tomo.cheer,
  .star.on {
    animation: none;
  }
}
</style>
