<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  isLittle,
  decks,
  gameNamesVi,
  mapAlphabetLevelIds,
  phrases,
  regionsOf,
  subjects,
  tiersOf,
  viSegment,
  type Level,
  type GameKind,
  type Subject,
} from '@study/content';
import { speaker } from '../audio';
import { avatarOf } from '../components/avatars';
import ChestReveal from '../components/ChestReveal.vue';
import EnergyLamps from '../components/EnergyLamps.vue';
import GoalRing from '../components/GoalRing.vue';
import MissionCard from '../components/MissionCard.vue';
import StreakBadge from '../components/StreakBadge.vue';
import ThemeWeekCard from '../components/ThemeWeekCard.vue';
import WordOfDay from '../components/WordOfDay.vue';
import { readLabel } from '../components/readLabel';
import { contentVersion, newContentSegments, onHomeShown } from '../packs/manager';
import { energyOn, lampsEmpty } from '../progress/energy';
import { activeDoc, progress } from '../progress/store';
import { settings } from '../settings';

const emit = defineEmits<{
  open: [subject: Subject];
  settings: [];
  switchProfile: [];
  playLevel: [levelId: string];
  playReview: [itemIds: string[], day: string];
  playFree: [subject: Subject, game: GameKind];
  playTyping: [lessonId: string];
  typing: [];
  /** `slot`: "Bày ngay" của rương tuần mở Nhà ở ô của đồ (learning-loop LL-W5). */
  house: [slot?: string];
  theme: [subject: Subject, level: Level];
  weekBoard: [];
}>();

const islandIcon: Record<Subject, string> = { en: '🔤', ja: '🌸', it: '💡' };

/**
 * Trang chủ riêng của Mầm (UI-7): Tomo cạnh một nút "Chơi" lớn (việc tiếp theo của nhiệm vụ hôm nay), ba đảo chỉ có hình lớn
 * và số sao, không tiêu đề hay chữ nhắc; không có chuỗi ngày (UI-9, chỉ ở phần của bố mẹ trong Cài đặt).
 */
const little = computed(() => settings.ageGroup === 'mam');

const profile = computed(() => {
  const found = progress.profiles.find((p) => p.id === progress.activeProfileId);
  if (!found) return null;
  const avatar = avatarOf(found.avatar);
  return { emoji: avatar.emoji, name: found.nickname || avatar.label };
});

/**
 * Sao đã lấy / sao có thể lấy của mỗi đảo, chỉ tính màn của các vùng người chơi thấy (vùng `reviewed`, Yêu cầu 3.1), cộng
 * màn chữ cái khi nhóm thấy chúng trên bản đồ (Mầm, alphabet AB-Q9 (a)).
 */
const stars = computed(() => {
  void contentVersion.value;
  const levels = activeDoc.value?.levels ?? {};
  return Object.fromEntries(
    subjects.map((s) => {
      const ids = [
        ...mapAlphabetLevelIds(s, settings.ageGroup),
        ...tiersOf(s).flatMap((tier) => regionsOf(s, tier).flatMap((r) => r.levels.map((l) => l.id))),
      ];
      const earned = ids.reduce((sum, id) => sum + (levels[id]?.bestStars ?? 0), 0);
      return [s, { earned, total: ids.length * 3 }];
    }),
  ) as Record<Subject, { earned: number; total: number }>;
});

const streak = ref<InstanceType<typeof StreakBadge> | null>(null);
const mission = ref<InstanceType<typeof MissionCard> | null>(null);
const goal = ref<InstanceType<typeof GoalRing> | null>(null);
const chest = ref<InstanceType<typeof ChestReveal> | null>(null);

/** Mầm bấm nút rời trang chủ: đọc tên nút (Yêu cầu 11.2) rồi mới chuyển, chờ tối đa chừng này để giọng hỏng không giữ bé. */
const LITTLE_LABEL_MAX_MS = 1500;
let leaving = false;
let alive = true;

/**
 * Nhóm Mầm nghe `label` rồi mới `act`; bấm lại trong lúc đọc thì bỏ qua, bấm nút biết nói khác (vd. "Chơi" của nhiệm vụ)
 * thì lần bấm sau thắng, việc đang chờ bỏ. Nhóm khác làm ngay.
 */
async function readThen(label: string, act: () => void): Promise<void> {
  if (!isLittle(settings.ageGroup)) {
    act();
    return;
  }
  if (leaving) return;
  leaving = true;
  const heard = await readLabel(() => speaker.say([viSegment(label)]), LITTLE_LABEL_MAX_MS);
  leaving = false;
  if (alive && heard) act();
}

const openIsland = (s: Subject) => readThen(decks[s].titleVi, () => emit('open', s));
const switchProfile = () => readThen(phrases.buttonSwitchProfile, () => emit('switchProfile'));
const openSettings = () => readThen(phrases.buttonSettings, () => emit('settings'));
// Góc Luyện Gõ (phase-2 design §2.1): Mầm trở lên, Hạt không gõ (AB-2)
const openTyping = () => readThen(gameNamesVi.typing, () => emit('typing'));
// Nhà của Tomo (phase-2 design §7.2): Mầm trở lên, Hạt không có Nhà (P2-Q24)
const openHouse = () => readThen(phrases.houseName, () => emit('house'));
// Bảng tuần (engagement design §7): mọi nhóm tuổi có hồ sơ
const openWeekBoard = () => readThen(phrases.weekBoardName, () => emit('weekBoard'));

// Lời báo chuỗi, lời chúc đạt mục tiêu, lời của thẻ nhiệm vụ và lời tặng quà của rương (thay lời khen xong nhiệm vụ,
// learning-loop design §5.4) đọc một lượt để câu sau không cắt câu trước.
// Gói nội dung vừa bật (engagement CP-Q12): Tomo báo vùng mới, cùng lượt đọc.
onMounted(() => {
  onHomeShown();
  const segments = [
    ...(streak.value?.opening() ?? []),
    ...(goal.value?.opening() ?? []),
    ...(mission.value?.opening() ?? []),
    ...(chest.value?.opening() ?? []),
    ...newContentSegments(),
  ];
  if (segments.length > 0) void speaker.say(segments);
});
onBeforeUnmount(() => {
  alive = false;
  speaker.stop();
});
</script>

<template>
  <main class="home" :class="{ 'home-mam': little }">
    <template v-if="little">
      <h1 class="sr-only" tabindex="-1">Tomo và Quần đảo Tri Thức</h1>
      <div class="corner">
        <button
          v-if="profile"
          class="profile"
          type="button"
          data-testid="switch-profile"
          :aria-label="`${phrases.buttonSwitchProfile}, đang chơi: ${profile.name}`"
          @click="switchProfile"
        >
          <span class="avatar" aria-hidden="true">{{ profile.emoji }}</span>
        </button>
        <GoalRing v-if="activeDoc" ref="goal" />
        <button
          class="settings"
          type="button"
          :aria-label="phrases.buttonSettings"
          data-testid="open-settings"
          @click="openSettings"
        >
          ⚙️
        </button>
      </div>
      <section class="stage" aria-label="Chơi cùng Tomo">
        <button
          class="tomo"
          type="button"
          aria-label="Tomo chào bạn"
          @click="speaker.say([viSegment(phrases.welcome)])"
        >
          🤖
        </button>
        <MissionCard
          v-if="activeDoc"
          ref="mission"
          big
          @play-level="(id: string) => $emit('playLevel', id)"
          @play-review="(ids: string[], day: string) => $emit('playReview', ids, day)"
          @play-free="(s: Subject, game: GameKind) => $emit('playFree', s, game)"
          @play-typing="(id: string) => $emit('playTyping', id)"
        />
      </section>
    </template>
    <header v-else class="hero">
      <button class="tomo" type="button" aria-label="Tomo chào bạn" @click="speaker.say([viSegment(phrases.welcome)])">
        🤖
      </button>
      <div>
        <h1 tabindex="-1">Tomo và Quần đảo Tri Thức</h1>
        <p class="lead">Chọn một hòn đảo để bắt đầu.</p>
      </div>
      <div class="tools">
        <button
          v-if="profile"
          class="profile"
          type="button"
          data-testid="switch-profile"
          :aria-label="`${phrases.buttonSwitchProfile}, đang chơi: ${profile.name}`"
          @click="switchProfile"
        >
          <span class="avatar" aria-hidden="true">{{ profile.emoji }}</span>
          <span class="nickname">{{ profile.name }}</span>
        </button>
        <StreakBadge v-if="activeDoc" ref="streak" />
        <GoalRing v-if="activeDoc" ref="goal" />
        <EnergyLamps v-if="energyOn" />
        <button
          class="settings"
          type="button"
          :aria-label="phrases.buttonSettings"
          data-testid="open-settings"
          @click="openSettings"
        >
          ⚙️
        </button>
      </div>
    </header>
    <!-- Cây hết Đèn Năng Lượng: nhắc ôn để nạp đầy (engagement design §6); nút Ôn ở bản đồ đảo -->
    <p v-if="lampsEmpty" class="energy-empty" data-testid="home-energy-empty">
      <span aria-hidden="true">🔋</span> {{ phrases.energyEmpty }}
    </p>

    <nav class="islands" aria-label="Các hòn đảo">
      <button
        v-for="s in subjects"
        :key="s"
        type="button"
        class="island"
        :class="`island-${s}`"
        :data-testid="`island-${s}`"
        :aria-label="`${decks[s].titleVi}, ${stars[s].earned} trên ${stars[s].total} sao`"
        @click="openIsland(s)"
      >
        <span class="icon" aria-hidden="true">{{ islandIcon[s] }}</span>
        <template v-if="!little">
          <span class="name">{{ decks[s].titleVi }}</span>
          <span class="target" :lang="decks[s].termLang">{{ decks[s].titleTarget }}</span>
        </template>
        <span class="count" :data-testid="`island-stars-${s}`">
          <span aria-hidden="true">★</span> {{ little ? stars[s].earned : `${stars[s].earned} / ${stars[s].total}` }}
        </span>
      </button>
    </nav>

    <!-- Góc Luyện Gõ (phase-2 design §2.1), Nhà của Tomo (§7.2): ẩn với Hạt (AB-2, P2-Q24); Bảng tuần (engagement §7): khi
      có hồ sơ, mọi nhóm tuổi -->
    <div v-if="settings.ageGroup !== 'hat' || activeDoc" class="entries">
      <template v-if="settings.ageGroup !== 'hat'">
        <button type="button" class="entry" data-testid="open-typing" @click="openTyping">
          <span aria-hidden="true">⌨️</span> {{ gameNamesVi.typing }}
        </button>
        <button type="button" class="entry" data-testid="open-house" @click="openHouse">
          <span aria-hidden="true">🏠</span> {{ phrases.houseName }}
        </button>
      </template>
      <button v-if="activeDoc" type="button" class="entry" data-testid="open-week-board" @click="openWeekBoard">
        <span aria-hidden="true">📊</span> {{ phrases.weekBoardName }}
      </button>
    </div>

    <!-- Từ của ngày, Thử thách tuần (engagement Yêu cầu 2.1, 2.3): Chồi / Cây -->
    <div v-if="activeDoc && (settings.ageGroup === 'choi' || settings.ageGroup === 'cay')" class="fresh">
      <WordOfDay />
      <ThemeWeekCard @play="(s: Subject, l: Level) => $emit('theme', s, l)" />
    </div>

    <!-- Đảo là hành động chính nên đứng trước; nhiệm vụ hôm nay gọn một thẻ bên dưới (audit việc 9) -->
    <MissionCard
      v-if="activeDoc && !little"
      ref="mission"
      @play-level="(id: string) => $emit('playLevel', id)"
      @play-review="(ids: string[], day: string) => $emit('playReview', ids, day)"
      @play-free="(s: Subject, game: GameKind) => $emit('playFree', s, game)"
      @play-typing="(id: string) => $emit('playTyping', id)"
    />

    <!-- Rương ngày chưa mở trên máy này (learning-loop design §5.4): sau thẻ nhiệm vụ để rương nhận lúc thẻ gắn đã có -->
    <ChestReveal v-if="activeDoc" ref="chest" @place="(slot: string) => emit('house', slot)" />
  </main>
</template>

<style scoped>
.home {
  max-width: 980px;
  margin: 0 auto;
  padding: 16px 16px 32px;
  display: grid;
  gap: 18px;
}
.energy-empty {
  margin: 0;
  padding: var(--space-3);
  border-radius: var(--radius-card);
  background: var(--sun-soft);
}
.hero {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 14px;
}
h1 {
  margin: 0;
  font-size: clamp(1.4rem, 4vw, 2.2rem);
  line-height: 1.2;
}
.lead {
  margin: 4px 0 0;
  color: var(--ink-soft);
}
.tomo {
  font-size: 3rem;
  width: 76px;
  height: 76px;
  border-radius: 24px;
  border: none;
  background: var(--sun-soft);
  cursor: pointer;
}
.tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  /* Lời báo chuỗi ngày (StreakBadge) xuống dòng trong hàng này thay vì kéo rộng cột */
  max-width: 400px;
}
.profile {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
  max-width: 180px;
  padding: 4px 14px 4px 6px;
  border-radius: 26px;
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}
.avatar {
  font-size: 1.8rem;
}
.nickname {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.settings {
  font-size: 1.6rem;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  border: 2px solid var(--edge);
  background: var(--paper);
  cursor: pointer;
}
.islands {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.island {
  border: 2px solid var(--edge);
  border-radius: 28px;
  padding: 22px 18px;
  min-height: 180px;
  display: grid;
  justify-items: start;
  align-content: end;
  gap: 4px;
  text-align: left;
  font: inherit;
  color: var(--ink);
  cursor: pointer;
  box-shadow: 0 8px 0 var(--shadow);
  transition: transform 0.15s ease;
}
.island:hover {
  transform: translateY(-3px);
}
.island:active {
  transform: translateY(2px);
}
.island-en {
  background: linear-gradient(160deg, var(--island-en-soft), var(--island-en));
}
.island-ja {
  background: linear-gradient(160deg, var(--island-ja-soft), var(--island-ja));
}
.island-it {
  background: linear-gradient(160deg, var(--island-it-soft), var(--island-it));
}
.icon {
  font-size: 2.6rem;
}
.name {
  font-size: 1.35rem;
  font-weight: 700;
}
/* Chữ phụ màu chữ chính: ≥ 6:1 trên cả ba màu đảo (trước đây 75 % chỉ 3,8:1, audit F-23). */
.target,
.count {
  color: var(--ink);
}
/* Trang chủ Mầm (UI-7): hai nút góc, Tomo + nút Chơi lớn, ba đảo một hàng chỉ có hình */
.corner {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.home-mam .profile {
  justify-content: center;
  width: var(--touch);
  height: var(--touch);
  min-height: 0;
  padding: 0;
  border-radius: 50%;
}
.home-mam .settings {
  width: var(--touch);
  height: var(--touch);
}
.stage {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: var(--space-5);
}
.home-mam .tomo {
  width: 144px;
  height: 144px;
  border-radius: var(--radius-panel);
  font-size: 6rem;
}
.home-mam .islands {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.home-mam .island {
  justify-items: center;
  align-content: center;
  min-height: 200px;
  text-align: center;
}
.home-mam .icon {
  font-size: 5rem;
}
.home-mam .count {
  font-size: var(--text-xl);
  font-weight: 700;
}
/* Lối vào góc Luyện Gõ, Nhà của Tomo: nút phụ dưới ba đảo */
.fresh {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: var(--space-3);
}
.entries {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}
.entry {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--touch);
  padding: var(--space-2) var(--space-5);
  border-radius: var(--radius-card);
  border: 2px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  font-size: 1.2rem;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 4px 0 var(--shadow);
}
@media (max-width: 560px) {
  .hero {
    grid-template-columns: auto 1fr;
  }
  .tools {
    grid-column: 1 / -1;
    justify-content: flex-start;
    max-width: none;
  }
  .settings {
    margin-left: auto;
  }
  /* Điện thoại: hai cột đảo để cả ba đảo nằm trong màn đầu */
  .islands {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .island {
    min-height: 140px;
    padding: 14px 12px;
    border-radius: 22px;
  }
  .icon {
    font-size: 2.2rem;
  }
  .name {
    font-size: 1.1rem;
  }
  .target,
  .count {
    font-size: 0.9rem;
  }
  .stage {
    gap: var(--space-3);
  }
  .home-mam .tomo {
    width: 104px;
    height: 104px;
    font-size: 4.2rem;
  }
  .home-mam .islands {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-2);
  }
  .home-mam .island {
    min-height: 150px;
    padding: var(--space-3) var(--space-1);
  }
  .home-mam .icon {
    font-size: 3.4rem;
  }
  .home-mam .count {
    font-size: var(--text-lg);
  }
}
</style>
