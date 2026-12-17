<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  decorFile,
  WEEK_DECOR_SOURCE,
  ownedDecor,
  phrases,
  placedDecor,
  playableRegions,
  allRegions as contentRegions,
  subjects,
  viSegment,
  type DecorItem,
  type DecorSlot,
  type SpeechSegment,
} from '@study/content';
import { speaker } from '../audio';
import EmojiIcon from '../components/EmojiIcon.vue';
import UiButton from '../components/UiButton.vue';
import { readLabel } from '../components/readLabel';
import { activeDoc, placeActiveDecor, progress } from '../progress/store';
import { settings } from '../settings';

/**
 * Nhà của Tomo (phase-2 design §7.2, P2-Q26 (a)): phòng là một màn với các ô cố định; chạm ô → dải đồ hợp ô → chạm đồ đã có
 * để bày (chạm lại "Cất đi" để cất). Đồ chưa có hiện mờ có khoá, chạm thì Tomo nói cách nhận. Hình tạm là Twemoji (P2-Q27).
 * Mầm (UI-7): chỉ hình và giọng, không chữ tên đồ; nghe tên nút "Quay lại" rồi mới rời. Hạt không có Nhà (P2-Q24, App chặn).
 * `focusSlot`: ô chọn sẵn khi mở từ nút "Bày ngay" của màn nhận đồ.
 * Đồ chưa có vẫn chạm được (Tomo nói cách nhận) nên không mang `aria-disabled`: trạng thái nằm trong tên ("…, chưa có"),
 * như trò khoá ở Chơi tự do (`IslandView`).
 */
const props = defineProps<{ focusSlot?: string }>();
const emit = defineEmits<{ back: [] }>();

/** Chờ tối đa chừng này cho lời đọc tên nút, để giọng hỏng không giữ bé. */
const LABEL_MAX_MS = 1500;

/** Chỗ của từng ô trong phòng (lưới `grid-template-areas` bên dưới); ô thêm sau không có tên thì xếp tự động. */
const AREA: Record<string, string> = {
  ceiling: 'ceiling',
  'wall-left': 'wall-left',
  window: 'window',
  'wall-right': 'wall-right',
  shelf: 'shelf',
  table: 'table',
  floor: 'floor',
};

const little = computed(() => settings.ageGroup === 'mam');
/**
 * Kho tiến độ chưa nạp xong: chưa biết đồ nào đã có, đồ nào đang bày. Phòng chỉ hiện khung, không đọc "trống", không cho chạm,
 * để ô đang có đồ không bị báo nhầm là trống. Không mở được kho (`storeOff`) thì không chờ: phòng trống thật, không lưu.
 * Bản chạy thật dựng app sau `initProgressWithin` (`bootstrap.ts`) nên thường không gặp; đây là chốt chặn phòng khi màn
 * được dựng trước lúc kho xong.
 */
const loading = computed(() => !progress.ready && !progress.storeOff);
const doc = computed(() => activeDoc.value);
const owned = computed(() => new Set(doc.value ? ownedDecor(doc.value) : []));
const placed = computed<Record<string, DecorItem>>(() => (doc.value ? placedDecor(doc.value) : {}));

const allRegions = Object.values(contentRegions()).flat();
/** Vùng người chơi thấy (vùng `draft` chỉ ở bản xem trước): đồ của vùng khác không hiện, kể cả bóng mờ. */
const shownRegions = computed(() => new Set(subjects.flatMap((s) => playableRegions(s).map((r) => r.id))));

const slotOf = (id: string | undefined) => decorFile.slots.find((s) => s.id === id) ?? null;
const chosen = ref<DecorSlot | null>(slotOf(props.focusSlot));

/**
 * Đồ của ô: đồ của vùng người chơi thấy, đồ của tuần (learning-loop việc 9.2, LL-W3: chưa có thì hiện khoá), cộng đồ đã có
 * (vùng bị ẩn lại vẫn giữ đồ). Đồ đã có đứng trước.
 */
const trayItems = computed(() => {
  const slot = chosen.value;
  if (!slot) return [];
  const fits = decorFile.items.filter(
    (i) =>
      i.slot === slot.id &&
      (owned.value.has(i.id) || i.source === WEEK_DECOR_SOURCE || shownRegions.value.has(i.regionId)),
  );
  return [...fits.filter((i) => owned.value.has(i.id)), ...fits.filter((i) => !owned.value.has(i.id))];
});

let leaving = false;
let alive = true;

function back() {
  if (!little.value) {
    emit('back');
    return;
  }
  if (leaving) return;
  leaving = true;
  void readLabel(() => speaker.say([viSegment(phrases.buttonBack)]), LABEL_MAX_MS).then((heard) => {
    leaving = false;
    if (alive && heard) emit('back');
  });
}

function slotLabel(slot: DecorSlot): string {
  const item = placed.value[slot.id];
  return `${slot.nameVi}: ${item ? item.nameVi : 'trống'}`;
}

function chooseSlot(slot: DecorSlot) {
  chosen.value = slot;
  const segments: SpeechSegment[] = [viSegment(slot.nameVi)];
  if (!decorFile.items.some((i) => i.slot === slot.id && owned.value.has(i.id)))
    segments.push(viSegment(phrases.houseSlotEmpty));
  void speaker.say(segments);
}

/**
 * Lời Tomo nói cách nhận đồ chưa có: tên vùng nối giữa câu đầu và câu đuôi (cả hai đã có âm thanh tạo sẵn); đồ của tuần nhận ở
 * rương tuần (LL-W3), mọi nhóm cùng một câu.
 */
function lockedSegments(item: DecorItem): SpeechSegment[] {
  if (item.source === WEEK_DECOR_SOURCE) return [viSegment(phrases.houseLockedWeek)];
  const title = allRegions.find((r) => r.id === item.regionId)?.titleVi ?? '';
  // Mầm nhận đồ thưởng cùng lúc với đồ vùng (D-1); nhóm khác nhận ở lời mời nhân đôi (việc 19.3)
  if (item.source === 'bonus' && !little.value) return [viSegment(phrases.houseLockedBonus), viSegment(title)];
  const head = item.source === 'boss' ? phrases.houseLockedBoss : phrases.houseLockedRegion;
  return [viSegment(head), viSegment(title), viSegment(phrases.houseLockedTail)];
}

function pick(item: DecorItem) {
  if (!owned.value.has(item.id)) {
    void speaker.say(lockedSegments(item));
    return;
  }
  placeActiveDecor(item.slot, item.id);
  void speaker.say([viSegment(item.nameVi)]);
}

function putAway() {
  const slot = chosen.value!;
  placeActiveDecor(slot.id, null);
  void speaker.say([viSegment(phrases.housePutAway)]);
}

const hello = () => void speaker.say([viSegment(phrases.houseHello)]);

onMounted(() => {
  const segments = [viSegment(phrases.houseHello)];
  if (chosen.value) segments.push(viSegment(chosen.value.nameVi));
  void speaker.say(segments);
});
onBeforeUnmount(() => {
  alive = false;
  speaker.stop();
});
</script>

<template>
  <main class="house" :class="{ 'house-mam': little }">
    <header class="hero">
      <button class="back" type="button" data-testid="house-back" @click="back">← {{ phrases.buttonBack }}</button>
      <h1 tabindex="-1">{{ phrases.houseName }}</h1>
      <button class="tomo" type="button" aria-label="Tomo chào bạn" @click="hello">🤖</button>
    </header>

    <section
      class="room"
      aria-label="Phòng của Tomo"
      :aria-busy="loading ? 'true' : undefined"
      data-testid="house-room"
    >
      <template v-if="loading">
        <p class="sr-only" data-testid="house-loading">Đang mở phòng…</p>
        <div
          v-for="slot in decorFile.slots"
          :key="slot.id"
          class="slot loading"
          :style="{ gridArea: AREA[slot.id] }"
          aria-hidden="true"
        />
      </template>
      <template v-else>
        <button
          v-for="slot in decorFile.slots"
          :key="slot.id"
          type="button"
          class="slot"
          :class="{ chosen: chosen?.id === slot.id, filled: placed[slot.id] }"
          :style="{ gridArea: AREA[slot.id] }"
          :aria-label="slotLabel(slot)"
          :aria-pressed="chosen?.id === slot.id ? 'true' : 'false'"
          :data-testid="`house-slot-${slot.id}`"
          @click="chooseSlot(slot)"
        >
          <span v-if="placed[slot.id]" class="art"><EmojiIcon :char="placed[slot.id]!.emoji" /></span>
          <span v-else class="art empty" aria-hidden="true">＋</span>
          <span v-if="!little" class="slot-name" aria-hidden="true">{{ slot.nameVi }}</span>
        </button>
      </template>
    </section>

    <section v-if="chosen && !loading" class="tray" :aria-label="`Đồ cho ${chosen.nameVi}`" data-testid="house-tray">
      <h2>{{ chosen.nameVi }}</h2>
      <ul class="items">
        <li v-for="item in trayItems" :key="item.id">
          <button
            type="button"
            class="item"
            :class="{ locked: !owned.has(item.id), placed: placed[chosen.id]?.id === item.id }"
            :aria-label="owned.has(item.id) ? item.nameVi : `${item.nameVi}, chưa có`"
            :data-testid="`house-item-${item.id}`"
            :data-state="owned.has(item.id) ? 'owned' : 'locked'"
            @click="pick(item)"
          >
            <span class="art"><EmojiIcon :char="item.emoji" /></span>
            <span v-if="!owned.has(item.id)" class="lock" aria-hidden="true">🔒</span>
            <span v-if="!little" class="name" aria-hidden="true">{{ item.nameVi }}</span>
          </button>
        </li>
      </ul>
      <UiButton v-if="placed[chosen.id]" data-testid="house-put-away" @click="putAway">
        <span aria-hidden="true">📦</span> {{ phrases.housePutAway }}
      </UiButton>
    </section>
  </main>
</template>

<style scoped>
.house {
  max-width: 880px;
  margin: 0 auto;
  padding: 16px 16px 32px;
  display: grid;
  gap: var(--space-5);
}
.hero {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: var(--space-3);
}
/* Nút quay lại: ít nhất 48 px, theo vùng chạm của nhóm tuổi (Mầm 80 px, UI-7) */
.back {
  min-height: max(48px, var(--touch));
}
h1 {
  margin: 0;
  font-size: clamp(1.4rem, 4vw, 2.2rem);
  text-align: center;
}
.tomo {
  font-size: 2.6rem;
  width: 68px;
  height: 68px;
  border-radius: 22px;
  border: none;
  background: var(--sun-soft);
  cursor: pointer;
}
/* Phòng: trần trên cùng, ba ô tường giữa, kệ và bàn, sàn dưới cùng */
.room {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-template-areas:
    'ceiling ceiling ceiling'
    'wall-left window wall-right'
    'shelf table table'
    'floor floor floor';
  gap: var(--space-3);
  padding: var(--space-4);
  border-radius: var(--radius-panel);
  background: var(--sea-50);
  border: 3px solid var(--edge);
}
/* Vùng chạm theo nhóm tuổi (UI-7: Mầm 80 px, Chồi 64 px, Cây 48 px) */
.slot {
  min-height: var(--touch);
  min-width: var(--touch);
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 2px;
  padding: var(--space-2);
  border-radius: var(--radius-card);
  border: 2px dashed var(--edge);
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}
/* Khung ô lúc kho chưa nạp: không viền đứt (viền đứt là dấu ô trống), không chữ, không chạm */
.slot.loading {
  border-style: solid;
  background: var(--sea-50);
  cursor: default;
}
.slot.filled {
  border-style: solid;
}
.slot.chosen {
  border: 3px solid var(--sea);
  background: var(--sun-soft);
}
.slot .art {
  font-size: 2.6rem;
  line-height: 1;
}
.house-mam .slot .art {
  font-size: 3.2rem;
}
.slot .empty {
  color: var(--ink-soft);
  font-size: 1.6rem;
}
.slot-name {
  font-size: 0.9rem;
  color: var(--ink-soft);
}
.tray {
  display: grid;
  gap: var(--space-3);
  justify-items: start;
}
.tray h2 {
  margin: 0;
  font-size: 1.2rem;
}
.items {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}
.item {
  position: relative;
  min-height: var(--touch);
  min-width: var(--touch);
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 2px;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-card);
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}
.item .art {
  font-size: 2.4rem;
  line-height: 1;
}
.item.placed {
  border: 3px solid var(--sea);
  background: var(--sun-soft);
}
/* Đồ chưa có: bóng mờ (hình xám), khoá ở góc; chữ vẫn đủ tương phản */
.item.locked .art {
  filter: grayscale(1);
  opacity: 0.35;
}
.item.locked {
  border-style: dashed;
}
.lock {
  position: absolute;
  top: 2px;
  right: 4px;
  font-size: 1rem;
}
.name {
  font-size: 0.9rem;
}
</style>
