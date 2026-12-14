<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { gameNamesVi, phrases, viSegment, type DecorItem } from '@study/content';
import { speaker } from '../audio';
import EmojiIcon from '../components/EmojiIcon.vue';
import UiButton from '../components/UiButton.vue';
import { readLabel } from '../components/readLabel';
import { settings } from '../settings';

/**
 * Màn nhận đồ cuối vùng (phase-2 design §7.2, P2-Q25 (a)): hiện sau bảng kết quả khi lượt vừa chơi cho đồ mới (xong vùng lần
 * đầu, thắng màn trùm lần đầu; Mầm kèm đồ thưởng, D-1). Nút "Bày ngay" mở Nhà của Tomo ở ô của đồ đầu tiên; vùng có màn trùm
 * chưa thắng thì mời màn trùm (§5.3); "Để sau" về đảo. Không ghi gì vào gói: đồ đã suy từ `levels` / `decor.bonus`.
 * Việc 19.3 thêm lời mời nhân đôi (`doubleDecor`, màn quảng cáo `region-reward`) vào chỗ đánh dấu trong khuôn.
 */
const props = defineProps<{ items: DecorItem[]; bossLevelId: string | null }>();
const emit = defineEmits<{ place: [slot: string]; boss: [levelId: string]; done: [] }>();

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

onMounted(() => {
  const segments = [viSegment(phrases.decorRewardNew), ...props.items.map((i) => viSegment(i.nameVi))];
  if (props.bossLevelId) segments.push(viSegment(phrases.decorRewardBoss));
  void speaker.say(segments);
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
    <!-- Việc 19.3: lời mời nhân đôi đồ (RewardOffer kind "doubleDecor", screen "region-reward") đặt ở đây -->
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
