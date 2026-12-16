<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue';
import { gameNamesVi, phrases, viSegment, type DecorItem } from '@study/content';
import { speaker } from '../audio';
import EmojiIcon from '../components/EmojiIcon.vue';
import RewardOffer from '../components/RewardOffer.vue';
import UiButton from '../components/UiButton.vue';
import { readLabel } from '../components/readLabel';
import { settings } from '../settings';

/**
 * Màn nhận đồ cuối vùng (phase-2 design §7.2, P2-Q25 (a)): hiện sau bảng kết quả khi lượt vừa chơi cho đồ mới (xong vùng lần
 * đầu, thắng màn trùm lần đầu; Mầm kèm đồ thưởng, D-1). Nút "Bày ngay" mở Nhà của Tomo ở ô của đồ đầu tiên; vùng có màn trùm
 * chưa thắng thì mời màn trùm (§5.3); "Để sau" về đảo. Không ghi gì vào gói: đồ đã suy từ `levels` / `decor.bonus`.
 * Nhân đôi (việc 19.3, design §7.3): `bonusOffer` là đồ thưởng còn thiếu của vùng vừa xong; Tomo đọc xong mới mời qua
 * `RewardOffer` (`doubleDecor`, màn quảng cáo `region-reward`, `matchId` = mã vùng). Bộ luật không cho (Hạt / Mầm, mất mạng,
 * trần ngày, cấu hình tắt…) thì lời mời tự ẩn. Nhận được thì báo `doubled` để `App.vue` thêm đồ vào danh sách và đọc lời
 * báo. Mỗi lần mở màn mời tối đa một lần.
 */
const props = defineProps<{ items: DecorItem[]; bossLevelId: string | null; bonusOffer?: DecorItem[] }>();
const emit = defineEmits<{ place: [slot: string]; boss: [levelId: string]; done: []; doubled: [items: DecorItem[]] }>();

/** Mầm (UI-7): chỉ hình và giọng, không chữ tên đồ. */
const little = computed(() => settings.ageGroup === 'mam');

/** Chờ tối đa chừng này cho lời đọc tên nút, để giọng hỏng không giữ bé. */
const LABEL_MAX_MS = 1500;

let leaving = false;
let alive = true;

/** Mầm nghe tên nút rồi mới chuyển (Yêu cầu 11.2); bấm lại trong lúc đọc thì bỏ qua. Nhóm khác làm ngay. */
async function readThen(label: string, act: () => void): Promise<void> {
  if (settings.ageGroup !== 'mam') {
    act();
    return;
  }
  if (leaving) return;
  leaving = true;
  const heard = await readLabel(() => speaker.say([viSegment(label)]), LABEL_MAX_MS);
  leaving = false;
  if (alive && heard) act();
}

const place = () => void readThen(phrases.decorRewardPlace, () => emit('place', props.items[0]!.slot));
const boss = (id: string) => void readThen(gameNamesVi.boss, () => emit('boss', id));
const later = () => void readThen(phrases.decorRewardLater, () => emit('done'));

/**
 * Lời mời nhân đôi: chờ Tomo đọc xong lời nhận đồ (không cắt lời), như lời mời Đèn Pin ở `ResultPanel`. Đồ mời được chụp lại
 * lúc mở màn: ghi đồ (trong lúc quảng cáo) làm `bonusOffer` của `App.vue` rỗng ngay, trước khi lời mời báo `granted`.
 */
const offered: DecorItem[] = [...(props.bonusOffer ?? [])];
const doubleOffer = ref<'wait' | 'show' | 'done'>(offered.length > 0 ? 'wait' : 'done');
const settled = ref(false);
watchEffect(() => {
  if (doubleOffer.value === 'wait' && settled.value && !speaker.speaking.value) doubleOffer.value = 'show';
});
const offerRegion = offered[0]?.regionId;

function doubled(): void {
  doubleOffer.value = 'done';
  emit('doubled', offered);
  void speaker.say([viSegment(phrases.adRewardDecor), ...offered.map((i) => viSegment(i.nameVi))]);
}

onMounted(() => {
  const segments = [viSegment(phrases.decorRewardNew), ...props.items.map((i) => viSegment(i.nameVi))];
  if (props.bossLevelId) segments.push(viSegment(phrases.decorRewardBoss));
  void speaker.say(segments);
  void nextTick(() => (settled.value = true));
});
onBeforeUnmount(() => {
  alive = false;
  speaker.stop();
});
</script>

<template>
  <main class="decor-reward" data-testid="decor-reward">
    <h1 tabindex="-1">{{ phrases.decorRewardNew }}</h1>
    <ul class="items" aria-label="Đồ mới">
      <li v-for="item in items" :key="item.id" class="item" :data-testid="`decor-reward-${item.id}`">
        <span class="art"><EmojiIcon :char="item.emoji" :label="item.nameVi" /></span>
        <span v-if="!little" class="name" aria-hidden="true">{{ item.nameVi }}</span>
      </li>
    </ul>
    <RewardOffer
      v-if="doubleOffer === 'show'"
      kind="doubleDecor"
      screen="region-reward"
      :match-id="offerRegion"
      @granted="doubled"
      @declined="doubleOffer = 'done'"
    />
    <div class="actions">
      <UiButton variant="primary" big data-testid="decor-reward-place" @click="place">
        <span aria-hidden="true">🏠</span> {{ phrases.decorRewardPlace }}
      </UiButton>
      <UiButton v-if="bossLevelId" data-testid="decor-reward-boss" @click="boss(bossLevelId)">
        <span aria-hidden="true">☁️</span> {{ gameNamesVi.boss }}
      </UiButton>
      <UiButton variant="ghost" data-testid="decor-reward-later" @click="later">
        {{ phrases.decorRewardLater }}
      </UiButton>
    </div>
  </main>
</template>

<style scoped>
.decor-reward {
  max-width: 640px;
  margin: 0 auto;
  padding: 24px 16px 32px;
  display: grid;
  gap: var(--space-5);
  justify-items: center;
  text-align: center;
}
h1 {
  margin: 0;
  font-size: clamp(1.3rem, 4vw, 2rem);
}
.items {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-4);
}
.item {
  display: grid;
  justify-items: center;
  gap: var(--space-2);
  padding: var(--space-4);
  min-width: 120px;
  border-radius: var(--radius-card);
  background: var(--sun-soft);
  border: 2px solid var(--sun);
  animation: pop var(--dur-correct) var(--ease-pop);
}
.art {
  font-size: 4rem;
  line-height: 1;
}
.name {
  font-weight: 700;
}
.actions {
  display: grid;
  gap: var(--space-3);
  justify-items: center;
}
@keyframes pop {
  from {
    transform: scale(0.6);
  }
  to {
    transform: scale(1);
  }
}
@media (prefers-reduced-motion: reduce) {
  .item {
    animation: none;
  }
}
</style>
