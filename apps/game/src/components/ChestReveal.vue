<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import {
  dayClaimKey,
  dayKey,
  decorFile,
  weekDecorGiven,
  isLittle,
  phrases,
  viSegment,
  weekClaimKey,
  weekStart,
  type SpeechSegment,
} from '@study/content';
import { speaker } from '../audio';
import { now } from '../progress/clock';
import { activeDoc } from '../progress/store';
import { settings } from '../settings';
import { chestSeen, chestSegments, markChestSeen, weekChestSegments } from './chest';
import EmojiIcon from './EmojiIcon.vue';
import UiButton from './UiButton.vue';
import { readLabel } from './readLabel';

/**
 * Màn mở rương (learning-loop design §5.4, §6.4): trang chủ hiện rương của hôm nay rồi rương của tuần này mà máy này chưa mở
 * (rương tự vào kho lúc việc cuối xong, LL-Q9), mỗi lần một rương; Tomo đọc phần quà, một nút "Cảm ơn Tomo" đóng và ghi đã
 * xem. Không quảng cáo, không liên kết mua (LL-Q10): không dùng `adService`. Hạt không có rương (LL-Q15).
 *
 * Rương tuần có đồ của tuần (việc 9.2) thì hiện hình + tên đồ (Mầm chỉ hình, tên do Tomo đọc) và nút "Bày ngay" (LL-W5, chủ
 * sản phẩm 2026-12-17): ghi đã xem rồi báo `place` với ô của đồ, trang chủ mở Nhà của Tomo ở ô đó như "Bày ngay" của đồ vùng.
 */
const emit = defineEmits<{ place: [slot: string] }>();
const today = dayKey(now());
const dayKeyOfChest = dayClaimKey(today);
/** Rương còn hiện được, theo thứ tự hiện: ngày trước, tuần sau (việc cuối của ngày đủ tuần thì có cả hai). */
const keys = [dayKeyOfChest, weekClaimKey(weekStart(today))];
const little = computed(() => isLittle(settings.ageGroup));

/** Đã đóng trong lần hiện này, `<hồ sơ>|<khoá>` (`localStorage` không báo đổi cho `computed`). */
const closed = ref<string[]>([]);
/** Rương đang hiện: rương đầu tiên đã nhận mà chưa mở trên máy này. */
const current = computed(() => {
  const doc = activeDoc.value;
  if (settings.ageGroup === 'hat' || !doc) return null;
  for (const key of keys) {
    const claim = doc.claims?.[key];
    if (!claim || closed.value.includes(`${doc.profileId}|${key}`) || chestSeen(doc.profileId, key)) continue;
    // Món rương này vừa thêm vào Nhà (không phải mã ghi trong rương: gộp hai máy hay khoá tuần muộn hơn có thể làm khác)
    const decorId = key === dayKeyOfChest ? undefined : weekDecorGiven(doc, key);
    const decor = decorId === undefined ? undefined : decorFile.items.find((item) => item.id === decorId);
    return { key, id: `${doc.profileId}|${key}`, hints: claim.hints, week: key !== dayKeyOfChest, decor };
  }
  return null;
});
const dialog = ref<HTMLElement | null>(null);
/** Nút được đưa tiêu điểm khi rương hiện: "Bày ngay" nếu có (nút chính, đứng trước), không thì "Cảm ơn Tomo". */
const focusFirst = () =>
  dialog.value?.querySelector<HTMLButtonElement>('[data-testid="chest-place"], [data-testid="chest-close"]')?.focus();
/** Rương đã được báo bằng lời (hồ sơ|khoá): lời của trang chủ và của `watch` chỉ đọc một trong hai. */
let announced: string | null = null;

/** Lần đầu báo rương đang hiện thì `true` và ghi nhớ; đã báo thì `false`. */
function firstAnnounce(): boolean {
  if (announced === current.value!.id) return false;
  announced = current.value!.id;
  return true;
}

function segments(): SpeechSegment[] {
  const { hints, week, decor } = current.value!;
  return week ? weekChestSegments(hints, decor?.nameVi) : chestSegments(hints);
}

function read(): void {
  void speaker.say(segments());
}

/** Mầm nghe tên nút rồi mới đóng (Yêu cầu 11.2), chờ tối đa chừng này để giọng hỏng không giữ bé. */
const LITTLE_LABEL_MAX_MS = 1500;
/** Mầm: rương sau (rương tuần) hiện ngay chỗ nút vừa bấm; bỏ chạm cho tới khi Tomo đọc xong quà, tối đa chừng này. */
const LITTLE_GIFT_MAX_MS = 6000;
let closing = false;
/** Mầm: đang đọc lời quà của rương vừa hiện sau khi đóng rương trước (chạm lần nữa không đóng mất rương chưa nghe). */
let announcing = false;
let alive = true;

function shut(profileId: string, key: string): void {
  markChestSeen(profileId, key, keys);
  closed.value = [...closed.value, `${profileId}|${key}`];
}

async function close(): Promise<void> {
  // Chạm lần nữa ngay sau khi rương vừa đóng (chưa vẽ lại) không làm gì
  if (!current.value) return;
  // Lấy hồ sơ, rương trước khi chờ đọc: đổi hồ sơ trong lúc đó không ghi nhầm rương của hồ sơ mới
  const profileId = activeDoc.value!.profileId;
  const { key } = current.value!;
  if (!little.value) {
    shut(profileId, key);
    return;
  }
  if (closing || announcing) return;
  closing = true;
  await readLabel(() => speaker.say([viSegment(phrases.chestThanks)]), LITTLE_LABEL_MAX_MS);
  closing = false;
  if (alive) shut(profileId, key);
}

/** "Bày ngay" (LL-W5): như `close` (Mầm nghe tên nút trước), rồi mở Nhà ở ô của đồ. */
async function place(): Promise<void> {
  if (!current.value) return;
  const profileId = activeDoc.value!.profileId;
  const { key, decor } = current.value!;
  const slot = decor!.slot;
  if (little.value) {
    if (closing || announcing) return;
    closing = true;
    await readLabel(() => speaker.say([viSegment(phrases.decorRewardPlace)]), LITTLE_LABEL_MAX_MS);
    closing = false;
    if (!alive) return;
  }
  shut(profileId, key);
  emit('place', slot);
}

// Rương xuất hiện khi trang chủ đang mở (nhận sau đồng bộ, hoặc rương tuần sau khi đóng rương ngày): Tomo đọc ngay. Lúc
// trang chủ mới hiện (rương nhận khi thẻ nhiệm vụ gắn) thì `HomeView` gom lời qua `opening()`; `watch` chạy sau nên không
// đọc lại.
watch(
  () => current.value?.id,
  (id) => {
    if (!id) return;
    focusFirst();
    if (!firstAnnounce()) return;
    if (!little.value) {
      read();
      return;
    }
    announcing = true;
    void readLabel(() => speaker.say(segments()), LITTLE_GIFT_MAX_MS).then(() => {
      announcing = false;
    });
  },
  { flush: 'post' },
);

/** Lời khi trang chủ hiện: rương chưa mở thì lời tặng quà (thay lời khen xong nhiệm vụ của `MissionCard`). */
function opening(): SpeechSegment[] {
  if (!current.value || !firstAnnounce()) return [];
  void nextTick(focusFirst);
  return segments();
}

onBeforeUnmount(() => {
  alive = false;
});

defineExpose({ opening });
</script>

<template>
  <div v-if="current" class="backdrop" data-testid="chest" :data-chest="current.week ? 'week' : 'day'">
    <section
      ref="dialog"
      class="chest"
      :class="{ little, week: current.week }"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chest-title"
      @keydown.esc="close"
    >
      <button
        type="button"
        class="gift"
        :aria-label="`Nghe lại: ${current.week ? phrases.weekChestTitle : phrases.chestTitle}`"
        data-testid="chest-read"
        @click="read"
      >
        <span class="lid" aria-hidden="true">🎀</span>
        <span class="box" aria-hidden="true">🎁</span>
      </button>
      <h2 id="chest-title">{{ current.week ? phrases.weekChestTitle : phrases.chestTitle }}</h2>
      <p class="reward" data-testid="chest-hints">
        <span aria-hidden="true">🔦</span> +{{ current.hints }} <span class="unit">Đèn Pin</span>
      </p>
      <p v-if="current.decor" class="decor" data-testid="chest-decor">
        <span class="decor-emoji" aria-hidden="true"><EmojiIcon :char="current.decor.emoji" /></span>
        <!-- Mầm chỉ hình (tên do Tomo đọc), trình đọc màn hình vẫn có tên -->
        <span :class="{ 'sr-only': little }" data-testid="chest-decor-name">{{ current.decor.nameVi }}</span>
      </p>
      <button v-if="current.decor" type="button" class="primary place" data-testid="chest-place" @click="place">
        <span aria-hidden="true">🏠</span> {{ phrases.decorRewardPlace }}
      </button>
      <!-- Có "Bày ngay" thì "Cảm ơn Tomo" là nút phụ dạng chữ (như "Để sau" của màn nhận đồ) -->
      <UiButton v-if="current.decor" variant="ghost" class="thanks" data-testid="chest-close" @click="close">
        {{ phrases.chestThanks }}
      </UiButton>
      <button v-else type="button" class="primary thanks" data-testid="chest-close" @click="close">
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
/* Rương tuần: nền hộp quà khác màu để bé thấy đây là quà to hơn */
.week .gift {
  background: var(--leaf-soft);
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
.decor {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 1.15rem;
  font-weight: 700;
}
.decor-emoji {
  font-size: 2rem;
  line-height: 1;
}
.thanks,
.place {
  /* Vùng chạm theo nhóm tuổi (UI-7) */
  min-height: var(--touch);
  min-width: 60%;
}
/* Nút chữ vẫn giữ vùng chạm theo nhóm tuổi (ghost của UiButton chỉ 44 px) */
.chest .thanks.ghost {
  min-height: var(--touch);
}
/* Mầm: vùng chạm lớn (≥ 80 px, design §5.4) */
.little .place,
.little .thanks,
.chest.little .thanks.ghost {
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
