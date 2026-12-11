<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  isLittle,
  freePlayContent,
  isDraftRegion,
  numberSegments,
  openLevelIds as openIdsOf,
  phrases,
  regionTitleSegments,
  regions,
  tierLabel,
  tierNameVi,
  viSegment,
  type Deck,
  type GameKind,
  type LevelStateInfo,
  type Region,
  type RegionStateInfo,
  type SpeechSegment,
  type TierStateInfo,
  type UnlockState,
} from '@study/content';
import { speaker } from '../audio';
import AdBanner from '../components/AdBanner.vue';
import { readLabel } from '../components/readLabel';
import ReviewButton, { type ReviewState } from '../components/ReviewButton.vue';
import { gameInfo, gamesFor, type GameInfo } from '../games/registry';
import { islandStates, reviewPlan } from '../progress/map';
import { DraftBadge } from '../preview/draftPreview';
import { settings } from '../settings';

const props = defineProps<{
  deck: Deck;
  /** Màn cần cuộn tới (màn vừa chơi); thiếu thì cuộn tới màn "chơi tiếp". */
  focusLevelId?: string;
}>();
const emit = defineEmits<{ back: []; play: [levelId: string]; freePlay: [game: GameKind]; review: [] }>();

/** Mầm chạm màn đang mở: đọc tên + trạng thái rồi mới mở trò; giọng hỏng không được giữ trẻ chờ mãi. */
const MAM_READ_MAX_MS = 4000;
/** Mầm bấm nút chuyển màn: đọc tên nút (Yêu cầu 11.2) rồi mới chuyển, chờ tối đa chừng này. */
const LITTLE_LABEL_MAX_MS = 1500;

const subject = computed(() => props.deck.subject);
const states = computed(() => islandStates(subject.value));
const regionById = computed(() => new Map<string, Region>(regions[subject.value].map((r) => [r.id, r])));
const little = computed(() => isLittle(settings.ageGroup));

function initialTier(): string {
  const s = states.value;
  const focus = (props.focusLevelId && s.levels[props.focusLevelId]) || (s.nextLevelId && s.levels[s.nextLevelId]);
  return focus ? focus.tier : s.tiers[0]!.tier;
}
const tier = ref(initialTier());
const shownTier = computed(() => states.value.tiers.find((t) => t.tier === tier.value) ?? states.value.tiers[0]!);

const tomoText = ref('');
function say(segments: SpeechSegment[]): Promise<void> {
  tomoText.value = segments.map((s) => s.text).join(' ');
  return speaker.say(segments);
}

const stateText: Record<UnlockState, string> = {
  locked: phrases.mapLocked,
  open: phrases.mapOpen,
  done: phrases.mapDone,
};

function levelLabel(level: LevelStateInfo, n: number): string {
  if (level.state === 'done') return `${phrases.mapLevel} ${n}, ${level.bestStars ?? 0} ${phrases.mapStarsOf3}`;
  if (level.levelId === states.value.nextLevelId) return `${phrases.mapLevel} ${n}, ${phrases.mapNext}`;
  return `${phrases.mapLevel} ${n}, ${stateText[level.state]}`;
}

function levelSpeech(level: LevelStateInfo, n: number): SpeechSegment[] {
  const name = [viSegment(phrases.mapLevel), ...numberSegments(n)];
  if (level.state === 'done') return [...name, ...numberSegments(level.bestStars ?? 0), viSegment(phrases.mapStarsOf3)];
  const state = level.levelId === states.value.nextLevelId ? phrases.mapNext : stateText[level.state];
  return [...name, viSegment(state)];
}

const gameOf = (region: RegionStateInfo, i: number): GameInfo =>
  gameInfo(regionById.value.get(region.regionId)!.levels[i]!.game);

let alive = true;
let starting = false;

/**
 * Nhóm Mầm: đọc `segments` rồi mới `act` (rời màn này thì lời đọc bị dừng), chờ tối đa `maxMs` để giọng hỏng không giữ
 * trẻ chờ; bấm lại nút đi tiếp trong lúc chờ thì bỏ qua, bấm nút biết nói khác (màn khoá, tầng, tên vùng) thì lần bấm sau
 * thắng, việc đang chờ bỏ. Nhóm khác làm ngay.
 */
async function readThen(segments: SpeechSegment[], maxMs: number, act: () => void): Promise<void> {
  if (!little.value) {
    act();
    return;
  }
  if (starting) return;
  starting = true;
  const heard = await readLabel(() => say(segments), maxMs);
  starting = false;
  if (alive && heard) act();
}

function tapLevel(region: RegionStateInfo, level: LevelStateInfo, n: number): void {
  if (level.state === 'locked') {
    const hint = viSegment(region.state === 'locked' ? phrases.mapRegionLocked : phrases.mapLevelLocked);
    void say(little.value ? [...levelSpeech(level, n), hint] : [hint]);
    return;
  }
  void readThen(levelSpeech(level, n), MAM_READ_MAX_MS, () => emit('play', level.levelId));
}

function back(): void {
  void readThen([viSegment(phrases.buttonMap)], LITTLE_LABEL_MAX_MS, () => emit('back'));
}

function regionSpeech(region: RegionStateInfo): SpeechSegment[] {
  const r = regionById.value.get(region.regionId)!;
  return [...regionTitleSegments(props.deck, r), viSegment(stateText[region.state])];
}

/**
 * Nhãn đọc màn hình của nút tầng: chứa chữ hiện trên nút (WCAG 2.5.3) và tên tiếng Việt (CC-25), vd. "Tầng A1 · Khởi đầu,
 * đang khoá".
 */
function tierAria(t: TierStateInfo): string {
  const name = `${phrases.mapTier} ${tierLabel(subject.value, t.tier)}`;
  return t.state === 'open' ? name : `${name}, ${stateText[t.state]}`;
}

function tapTier(t: TierStateInfo, i: number): void {
  const name = [viSegment(phrases.mapTier), viSegment(tierNameVi(t.tier))];
  if (t.state === 'locked') {
    const prev = tierNameVi(states.value.tiers[i - 1]!.tier);
    const hint = [viSegment(phrases.mapTierLockedBefore), viSegment(prev), viSegment(phrases.mapTierLockedAfter)];
    void say(little.value ? [...name, viSegment(phrases.mapLocked), ...hint] : hint);
    return;
  }
  tier.value = t.tier;
  if (little.value) void say(name);
}

// Chơi tự do (CC-22, CC-24): trò chơi được khi có nội dung từ các màn đã mở.
const freeOpen = ref(false);
const openLevelIds = computed(() => openIdsOf(states.value));
const freeGames = computed(() =>
  gamesFor(subject.value).map((g) => ({
    info: g,
    playable: freePlayContent(subject.value, g.kind, openLevelIds.value) !== null,
  })),
);

function toggleFree(): void {
  // Nhóm Mầm nghe tên nút vừa bấm (Yêu cầu 11.2) trước lời hướng dẫn.
  const label = little.value ? [viSegment(freeOpen.value ? phrases.buttonSeeMap : phrases.buttonFreePlay)] : [];
  freeOpen.value = !freeOpen.value;
  const segments = freeOpen.value ? [...label, viSegment(phrases.mapFreePlay)] : label;
  if (segments.length > 0) void say(segments);
}

function tapFreeGame(g: GameInfo, playable: boolean): void {
  if (playable) void readThen([viSegment(g.nameVi)], LITTLE_LABEL_MAX_MS, () => emit('freePlay', g.kind));
  else
    void say([
      ...(little.value ? [viSegment(g.nameVi), viSegment(phrases.mapLocked)] : []),
      viSegment(phrases.mapGameLocked),
    ]);
}

/**
 * Nút "Ôn" (SR-Q2): khoá thì Tomo nói lý do (chưa có từ đến hạn / hôm nay đã đủ); mở thì Mầm nghe tên nút và lời mời kèm số
 * từ rồi mới vào lượt ôn (Yêu cầu 8.2), nhóm khác vào ngay.
 */
function tapReview(state: ReviewState, due: number): void {
  const label = viSegment(phrases.reviewButton);
  if (state !== 'open') {
    const why = viSegment(state === 'none' ? phrases.reviewNone : phrases.reviewDailyDone);
    void say(little.value ? [label, why] : [why]);
    return;
  }
  // Số từ của lượt này (tối đa một phần, trong trần ngày), không phải tổng số thẻ đến hạn của đảo
  const count = reviewPlan(subject.value).parts[0]?.itemIds.length ?? due;
  const invite = [label, viSegment(phrases.reviewIntro), viSegment(phrases.reviewCount), ...numberSegments(count)];
  void readThen(invite, MAM_READ_MAX_MS, () => emit('review'));
}

const root = ref<HTMLElement | null>(null);
onMounted(async () => {
  await nextTick();
  const id = props.focusLevelId ?? states.value.nextLevelId;
  const el = id ? root.value!.querySelector<HTMLElement>(`[data-level-id="${id}"]`) : null;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
  el?.scrollIntoView?.({ block: 'center', inline: 'center', behavior: reduce ? 'auto' : 'smooth' });
});

onBeforeUnmount(() => {
  alive = false;
  speaker.stop();
});
</script>

<template>
  <main ref="root" class="island">
    <header class="bar">
      <button class="back" type="button" data-testid="island-back" @click="back">← {{ phrases.buttonMap }}</button>
      <h2 tabindex="-1">{{ deck.titleVi }}</h2>
      <span></span>
    </header>

    <div class="tools">
      <nav class="tiers" aria-label="Các tầng">
        <button
          v-for="(t, i) in states.tiers"
          :key="t.tier"
          type="button"
          class="tier"
          :class="[`tier-${t.state}`, { selected: t.tier === shownTier.tier }]"
          :data-testid="`tier-${t.tier}`"
          :aria-label="tierAria(t)"
          :aria-pressed="t.tier === shownTier.tier"
          @click="tapTier(t, i)"
        >
          <span v-if="t.state === 'locked'" aria-hidden="true">🔒</span>
          <span v-else-if="t.state === 'done'" aria-hidden="true">✅</span>
          {{ tierLabel(subject, t.tier) }}
        </button>
      </nav>
      <div class="tool-buttons">
        <button
          type="button"
          class="free-toggle"
          data-testid="free-play"
          :aria-expanded="freeOpen"
          aria-controls="free-play-list"
          @click="toggleFree"
        >
          <span aria-hidden="true">{{ freeOpen ? '🗺️' : '🎈' }}</span>
          {{ freeOpen ? phrases.buttonSeeMap : phrases.buttonFreePlay }}
        </button>
        <ReviewButton :subject="subject" @tap="tapReview" />
      </div>
    </div>

    <p class="tomo-says" role="status" data-testid="tomo-says">
      <template v-if="tomoText"><span aria-hidden="true">🤖</span> {{ tomoText }}</template>
    </p>

    <section v-if="freeOpen" id="free-play-list" class="free" aria-label="Chơi tự do">
      <button
        v-for="g in freeGames"
        :key="g.info.kind"
        type="button"
        class="game"
        :class="{ locked: !g.playable }"
        :data-testid="`play-${g.info.kind}`"
        :aria-label="g.playable ? g.info.nameVi : `${g.info.nameVi}, ${phrases.mapLocked}`"
        @click="tapFreeGame(g.info, g.playable)"
      >
        <span class="icon" aria-hidden="true">{{ g.playable ? g.info.icon : '🔒' }}</span>
        <span class="name">{{ g.info.nameVi }}</span>
        <span class="desc">{{ g.playable ? g.info.descVi : 'Chưa mở' }}</span>
      </button>
    </section>

    <div v-else class="map">
      <section
        v-for="region in shownTier.regions"
        :key="region.regionId"
        class="region"
        :class="`region-${region.state}`"
        :data-testid="`region-${region.regionId}`"
        :aria-labelledby="`title-${region.regionId}`"
      >
        <header class="region-head">
          <h3 :id="`title-${region.regionId}`">
            <span v-if="region.state === 'locked'" aria-hidden="true">🔒</span>
            <span v-else-if="region.state === 'done'" aria-hidden="true">🌈</span>
            {{ regionById.get(region.regionId)!.titleVi }}
            <span class="sr-only">, {{ stateText[region.state] }}</span>
            <component :is="DraftBadge" v-if="DraftBadge && isDraftRegion(regionById.get(region.regionId)!)" />
          </h3>
          <span class="target" :lang="deck.termLang">{{ regionById.get(region.regionId)!.titleTarget }}</span>
          <button
            type="button"
            class="listen"
            :data-testid="`listen-${region.regionId}`"
            :aria-label="`Nghe tên vùng ${regionById.get(region.regionId)!.titleVi}`"
            @click="say(regionSpeech(region))"
          >
            🔊
          </button>
        </header>
        <ol class="path">
          <li v-for="(level, i) in region.levels" :key="level.levelId">
            <button
              type="button"
              class="level"
              :class="[`level-${level.state}`, { next: level.levelId === states.nextLevelId }]"
              :data-testid="`level-${level.levelId}`"
              :data-level-id="level.levelId"
              :aria-label="levelLabel(level, i + 1)"
              @click="tapLevel(region, level, i + 1)"
            >
              <span class="badge" aria-hidden="true">{{
                level.state === 'locked' ? '🔒' : gameOf(region, i).icon
              }}</span>
              <span class="num" aria-hidden="true">{{ i + 1 }}</span>
              <span v-if="level.state === 'done'" class="stars" aria-hidden="true">
                <span v-for="s in 3" :key="s" :class="{ on: s <= (level.bestStars ?? 0) }">★</span>
              </span>
              <span v-else-if="level.levelId === states.nextLevelId" class="next-tag" aria-hidden="true">
                Chơi tiếp
              </span>
            </button>
          </li>
        </ol>
      </section>
    </div>
    <!-- Banner nhỏ ở đáy bản đồ cho nhóm Cây (spec mvp-ads CC-5); không được phép thì không chiếm chỗ. -->
    <AdBanner placement="banner" screen="island-map" />
  </main>
</template>

<style scoped>
/* Vùng chạm tối thiểu 48px trên bản đồ đảo (Yêu cầu 3.6); .back chung chỉ 44px. */
.back {
  min-height: 48px;
}
.island {
  max-width: 1080px;
  margin: 0 auto;
  padding: 12px 16px 24px;
  display: grid;
  gap: 14px;
}
.tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.tool-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.tiers {
  display: flex;
  gap: 8px;
  overflow-x: auto;
}
.tier,
.free-toggle,
.listen {
  min-height: 48px;
  min-width: 48px;
  font: inherit;
  font-weight: 700;
  border: 2px solid var(--edge);
  border-radius: 999px;
  background: var(--paper);
  padding: 0 16px;
  cursor: pointer;
}
.tier.selected {
  background: var(--sea);
  border-color: var(--sea);
  color: var(--on-color);
}
.tier-locked {
  color: var(--ink-soft);
  border-style: dashed;
}
.free-toggle {
  background: var(--sun-soft);
  border-color: var(--sun);
}
.tomo-says {
  margin: 0;
  min-height: 1.5em;
  color: var(--ink-soft);
}
.free {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 14px;
}
.game {
  border: 2px solid var(--edge);
  border-radius: 24px;
  background: var(--paper);
  padding: 18px;
  display: grid;
  gap: 6px;
  justify-items: start;
  text-align: left;
  font: inherit;
  cursor: pointer;
  box-shadow: 0 6px 0 var(--edge);
}
.game.locked {
  border-style: dashed;
  box-shadow: none;
  color: var(--ink-soft);
}
.game .icon {
  font-size: 2.2rem;
}
.game .name {
  font-size: 1.2rem;
  font-weight: 700;
}
.map {
  display: grid;
  gap: 18px;
}
.region {
  border-radius: 28px;
  padding: 14px 12px 20px;
  border: 2px solid var(--gray-200);
  background: var(--gray-50);
}
/* Vùng xong hết màn "có màu trở lại"; vùng chưa xong xám nhạt. */
.region-done {
  border-color: var(--leaf);
  background: linear-gradient(135deg, var(--sun-soft), var(--leaf-soft) 55%, var(--sea-50));
}
.region-locked {
  border-style: dashed;
}
.region-head {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  column-gap: 10px;
  padding: 0 6px 10px;
}
.region-head h3 {
  margin: 0;
  font-size: 1.2rem;
}
.region-head .target {
  grid-row: 2;
  color: var(--ink-soft);
}
.listen {
  grid-row: 1 / span 2;
  grid-column: 2;
  padding: 0;
}
.path {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}
/* Đường đi zigzag trên điện thoại: lệch trái / phải xen kẽ, thứ tự bàn phím vẫn theo DOM. */
.path li:nth-child(4n + 2) {
  transform: translateX(60px);
}
.path li:nth-child(4n + 4) {
  transform: translateX(-60px);
}
.level {
  position: relative;
  width: 76px;
  height: 76px;
  border-radius: 50%;
  border: 3px solid var(--edge);
  background: var(--paper);
  font: inherit;
  cursor: pointer;
  display: grid;
  place-items: center;
  align-content: center;
  gap: 0;
  box-shadow: 0 5px 0 var(--edge);
}
.level:active {
  transform: translateY(2px);
}
.level .badge {
  font-size: 1.3rem;
  line-height: 1;
}
.level .num {
  font-weight: 800;
  font-size: 1.1rem;
}
.level-done {
  border-color: var(--success);
  box-shadow: 0 5px 0 var(--success);
}
.level-locked {
  border-style: dashed;
  background: var(--gray-100);
  box-shadow: none;
  color: var(--ink-soft);
}
.region:not(.region-done) .level:not(.next) {
  filter: saturate(0.55);
}
.level.next {
  border-color: var(--star-edge);
  background: var(--sun-soft);
  box-shadow:
    0 5px 0 var(--star-edge),
    0 0 0 6px var(--sun-glow);
}
.stars {
  position: absolute;
  bottom: -12px;
  font-size: 0.95rem;
  color: var(--star-off);
  letter-spacing: 1px;
}
/* Sao đạt: vàng viền nâu đậm, sao chưa đạt xám xanh; cả hai ≥ 3:1 trên nền bản đồ (audit F-05). */
.stars .on {
  color: var(--star-on);
  -webkit-text-stroke: 1px var(--star-edge);
  paint-order: stroke fill;
}
.next-tag {
  position: absolute;
  bottom: -14px;
  white-space: nowrap;
  font-size: 0.75rem;
  font-weight: 800;
  background: var(--sun);
  border-radius: 999px;
  padding: 1px 8px;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
/* Máy tính: đường đi nằm ngang, lệch lên / xuống xen kẽ. */
@media (min-width: 760px) {
  .path {
    flex-direction: row;
    flex-wrap: wrap;
    justify-content: center;
    gap: 22px;
    padding: 12px 0;
  }
  .path li:nth-child(4n + 2) {
    transform: translateY(-18px);
  }
  .path li:nth-child(4n + 4) {
    transform: translateY(18px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .level:active {
    transform: none;
  }
}
</style>
