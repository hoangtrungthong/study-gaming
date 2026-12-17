<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  alphabets,
  isLittle,
  freePlayContent,
  isDraftRegion,
  numberSegments,
  openLevelIds as openIdsOf,
  phrases,
  regionTitleSegments,
  regionsOfSubject,
  tierLabel,
  tierNameVi,
  viSegment,
  type Deck,
  type GameKind,
  type Level,
  type LevelStateInfo,
  type Region,
  type RegionStateInfo,
  type SpeechSegment,
  type TierStateInfo,
  type UnlockState,
} from '@study/content';
import { speaker } from '../audio';
import AdBanner from '../components/AdBanner.vue';
import EnergyLamps from '../components/EnergyLamps.vue';
import { readLabel } from '../components/readLabel';
import ReviewButton, { type ReviewState } from '../components/ReviewButton.vue';
import { gameInfo, gamesFor, type GameInfo } from '../games/registry';
import { energyBlocks, energyOn, lampsEmpty } from '../progress/energy';
import {
  islandAbc,
  islandHere,
  islandSkip,
  islandStates,
  reviewPlan,
  reviewState,
  reviewStatus,
} from '../progress/map';
import { DraftBadge } from '../preview/draftPreview';
import { settings } from '../settings';
import { prefersReducedMotion } from '../theme/motion';
import { buildPath, stopStyle, type PathRegion } from './mapPath';

const props = defineProps<{
  deck: Deck;
  /** Màn cần cuộn tới (màn vừa chơi); thiếu thì cuộn tới màn "chơi tiếp". */
  focusLevelId?: string;
}>();
const emit = defineEmits<{
  back: [];
  play: [levelId: string];
  freePlay: [game: GameKind];
  review: [];
  skip: [regionId: string];
}>();

/** Mầm chạm màn đang mở: đọc tên + trạng thái rồi mới mở trò; giọng hỏng không được giữ trẻ chờ mãi. */
const MAM_READ_MAX_MS = 4000;
/** Mầm bấm nút chuyển màn: đọc tên nút (Yêu cầu 11.2) rồi mới chuyển, chờ tối đa chừng này. */
const LITTLE_LABEL_MAX_MS = 1500;
/** Nút "Thử vượt": Tomo đọc luật của bài rồi mới mở phần 1 (trò mở ra sẽ cắt lời), chờ tối đa chừng này. */
const SKIP_INTRO_MAX_MS = 8000;

const subject = computed(() => props.deck.subject);
const states = computed(() => islandStates(subject.value));
const regionById = computed(() => new Map<string, Region>(regionsOfSubject(subject.value).map((r) => [r.id, r])));
/** Vùng có nút "Thử vượt" (Chồi / Cây, vùng khoá đầu tiên, hôm nay chưa thử; engagement Yêu cầu 3.1). */
const skipRegionId = computed(() => islandSkip(subject.value, states.value)?.id ?? null);
const little = computed(() => isLittle(settings.ageGroup));
/** Nhóm màn chữ cái "ABC" ở đầu `en-r1`, chỉ Mầm thấy (alphabet AB-Q9 (a)); nhóm khác rỗng. */
const abc = computed(() => islandAbc(subject.value));
/** Điểm "bạn ở đây": Mầm chưa chơi màn từ nào thì là màn chữ cái tiếp theo (AB-Q9 (a)), không thì màn chơi tiếp. */
const here = computed(() => islandHere(subject.value));
// Một con đường cho cả đảo: các tầng là các khúc nối nhau, không còn tab tầng (UI-6)
const path = computed(() => buildPath(states.value.tiers, here.value, abc.value));
/** Trò của mọi màn trên đảo (màn vùng và màn chữ cái), theo mã màn. */
const levelById = computed(
  () =>
    new Map<string, Level>(
      [...regionsOfSubject(subject.value).flatMap((r) => r.levels), ...(alphabets[subject.value]?.levels ?? [])].map(
        (l) => [l.id, l],
      ),
    ),
);

/** Mã khúc, tên, nhãn bản nháp của một khúc: vùng, hoặc nhóm "ABC" (tên riêng, bản nháp theo file chữ cái). */
function segInfo(seg: PathRegion): { key: string; titleVi: string; titleTarget: string; draft: boolean } {
  if (seg.abc) {
    const draft = alphabets[subject.value]!.status === 'draft';
    return { key: 'abc', titleVi: phrases.mapAbc, titleTarget: 'ABC', draft };
  }
  const r = regionById.value.get(seg.region.regionId)!;
  return { key: r.id, titleVi: r.titleVi, titleTarget: r.titleTarget, draft: isDraftRegion(r) };
}

const tomoText = ref('');
function say(segments: SpeechSegment[]): Promise<void> {
  tomoText.value = segments.map((s) => s.text).join(' ');
  return speaker.say(segments);
}

const stateText: Record<UnlockState, string> = {
  locked: phrases.mapLocked,
  open: phrases.mapOpen,
  done: phrases.mapDone,
  skipped: phrases.mapSkipped,
};

function levelLabel(level: LevelStateInfo, n: number): string {
  if (level.state === 'done') return `${phrases.mapLevel} ${n}, ${level.bestStars ?? 0} ${phrases.mapStarsOf3}`;
  // Chứa chữ "Bạn ở đây" hiện trên nút (WCAG 2.5.3)
  if (level.levelId === here.value) {
    const skipped = level.state === 'skipped' ? `, ${phrases.mapSkipped}` : '';
    return `${phrases.mapLevel} ${n}${skipped}, ${phrases.mapHere}, ${phrases.mapNext}`;
  }
  return `${phrases.mapLevel} ${n}, ${stateText[level.state]}`;
}

function levelSpeech(level: LevelStateInfo, n: number): SpeechSegment[] {
  const name = [viSegment(phrases.mapLevel), ...numberSegments(n)];
  if (level.state === 'done') return [...name, ...numberSegments(level.bestStars ?? 0), viSegment(phrases.mapStarsOf3)];
  if (level.levelId !== here.value) return [...name, viSegment(stateText[level.state])];
  const skipped = level.state === 'skipped' ? [viSegment(phrases.mapSkipped)] : [];
  return [...name, ...skipped, viSegment(phrases.mapNext)];
}

const gameOf = (level: LevelStateInfo): GameInfo => gameInfo(levelById.value.get(level.levelId)!.game);

let alive = true;
let starting = false;

/**
 * Nhóm Mầm: đọc `segments` rồi mới `act` (rời màn này thì lời đọc bị dừng), chờ tối đa `maxMs` để giọng hỏng không giữ
 * trẻ chờ; bấm lại nút đi tiếp trong lúc chờ thì bỏ qua, bấm nút biết nói khác (màn khoá, biển tầng, tên vùng) thì lần bấm
 * sau thắng, việc đang chờ bỏ. Nhóm khác làm ngay.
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
  // Cây hết Đèn Năng Lượng: màn chưa xong vẫn hiện nhưng chạm thì Tomo đọc câu ngắn nhắc ôn để nạp đầy (engagement design §6).
  // Lời nhắc đã hiện ở đầu bản đồ nên không chép lại vào dòng "Tomo nói".
  if (energyBlocks(level.levelId)) {
    tomoText.value = '';
    void speaker.say([viSegment(phrases.energyEmptyTap)]);
    return;
  }
  void readThen(levelSpeech(level, n), MAM_READ_MAX_MS, () => emit('play', level.levelId));
}

/** Chạm "Thử vượt": Tomo đọc luật của bài (12 câu, không Đèn Pin, đúng 10 câu là mở cả vùng) rồi mở phần 1. */
async function tapSkip(regionId: string): Promise<void> {
  if (starting) return;
  starting = true;
  const heard = await readLabel(() => say([viSegment(phrases.skipIntro)]), SKIP_INTRO_MAX_MS);
  // Đã mở bài thì giữ khoá: bấm lại trước khi rời bản đồ không mở bài lần hai
  if (alive && heard) emit('skip', regionId);
  else starting = false;
}

function back(): void {
  void readThen([viSegment(phrases.buttonMap)], LITTLE_LABEL_MAX_MS, () => emit('back'));
}

function regionSpeech(seg: PathRegion): SpeechSegment[] {
  // Nhóm "ABC" chỉ đọc tên tiếng Việt (chữ "ABC" chưa có trong danh sách đọc tạo sẵn)
  const title = seg.abc
    ? [viSegment(phrases.mapAbc)]
    : regionTitleSegments(props.deck, regionById.value.get(seg.region.regionId)!);
  return [...title, viSegment(stateText[seg.region.state])];
}

/**
 * Nhãn đọc màn hình của biển tầng: chứa chữ hiện trên biển (WCAG 2.5.3) và tên tiếng Việt (CC-25), vd. "Tầng A1 · Khởi đầu,
 * đang khoá".
 */
function tierAria(t: TierStateInfo): string {
  const name = `${phrases.mapTier} ${tierLabel(subject.value, t.tier)}`;
  return t.state === 'open' ? name : `${name}, ${stateText[t.state]}`;
}

/** Chạm biển tầng: nghe tên tầng; tầng khoá thì Tomo nói cần xong tầng nào (nhóm khác chỉ nghe lời nhắc). */
function tapTier(t: TierStateInfo, i: number): void {
  const name = [viSegment(phrases.mapTier), viSegment(tierNameVi(t.tier))];
  if (t.state === 'locked') {
    const prev = tierNameVi(states.value.tiers[i - 1]!.tier);
    const hint = [viSegment(phrases.mapTierLockedBefore), viSegment(prev), viSegment(phrases.mapTierLockedAfter)];
    void say(little.value ? [...name, viSegment(phrases.mapLocked), ...hint] : hint);
    return;
  }
  void say(name);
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
 * Điểm "Ôn" trên đường (SR-Q2, UI-6): khoá thì Tomo nói lý do (chưa có từ đến hạn / hôm nay đã đủ); mở thì Mầm nghe tên nút
 * và lời mời kèm số từ rồi mới vào lượt ôn (Yêu cầu 8.2), nhóm khác vào ngay.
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

/** Nút "Ôn" của lời nhắc hết đèn: như điểm "Ôn" trên đường (khoá thì Tomo nói lý do). */
function reviewFromReminder(): void {
  const s = reviewStatus(subject.value);
  tapReview(reviewState(s), s.due);
}

// "Bạn ở đây" (UI-6): màn chơi tiếp. Cuộn đi xa thì hiện nút nổi để quay về, mũi tên chỉ hướng của điểm đó.
const root = ref<HTMLElement | null>(null);
const hereShown = ref(true);
const hereAbove = ref(false);
let observer: IntersectionObserver | null = null;

const hereEl = (): HTMLElement | null =>
  here.value ? root.value!.querySelector<HTMLElement>(`[data-level-id="${here.value}"]`) : null;

/** Theo dõi điểm "bạn ở đây" (gọi lại mỗi khi bản đồ dựng lại sau Chơi tự do). Máy không có IntersectionObserver thì thôi. */
function watchHere(): void {
  observer?.disconnect();
  hereShown.value = true;
  const el = hereEl();
  if (!el || typeof IntersectionObserver !== 'function') return;
  observer = new IntersectionObserver((entries) => {
    const e = entries.at(-1)!;
    hereShown.value = e.isIntersecting;
    hereAbove.value = e.boundingClientRect.top < 0;
  });
  observer.observe(el);
}

const scrollBehavior = (): ScrollBehavior => (prefersReducedMotion() ? 'auto' : 'smooth');

/** Nút nổi: cuộn về "bạn ở đây" và đưa focus tới đó (Mầm nghe tên nút, không phải chờ vì vẫn ở màn này). */
function jumpHere(): void {
  const el = hereEl();
  if (!el) return;
  if (little.value) void say([viSegment(phrases.buttonMapHere)]);
  el.scrollIntoView({ block: 'center', inline: 'center', behavior: scrollBehavior() });
  el.focus({ preventScroll: true });
}

watch(freeOpen, async (open) => {
  if (open) return;
  await nextTick();
  watchHere();
});

// Tiến độ đổi khi bản đồ đang mở (đồng bộ, tab khác): theo dõi điểm "bạn ở đây" mới
watch(
  () => here.value,
  async () => {
    await nextTick();
    if (!freeOpen.value) watchHere();
  },
);

/** Cuộn mượt lúc mở bản đồ đi qua điểm "bạn ở đây": chờ chừng này rồi mới theo dõi để nút không nháy lên rồi tắt. */
const SCROLL_SETTLE_MS = 700;

onMounted(async () => {
  await nextTick();
  const id = props.focusLevelId ?? here.value;
  const el = id ? root.value!.querySelector<HTMLElement>(`[data-level-id="${id}"]`) : null;
  const behavior = scrollBehavior();
  el?.scrollIntoView?.({ block: 'center', inline: 'center', behavior });
  if (behavior === 'auto') watchHere();
  else setTimeout(() => alive && watchHere(), SCROLL_SETTLE_MS);
});

onBeforeUnmount(() => {
  alive = false;
  observer?.disconnect();
  speaker.stop();
});
</script>

<template>
  <main ref="root" class="island" :class="`island-${subject}`">
    <header class="bar">
      <button class="back" type="button" data-testid="island-back" @click="back">← {{ phrases.buttonMap }}</button>
      <h2 tabindex="-1">{{ deck.titleVi }}</h2>
      <span></span>
    </header>

    <div class="tools">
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
      <EnergyLamps v-if="energyOn" />
    </div>

    <div v-if="lampsEmpty" class="energy-empty" data-testid="energy-empty">
      <p><span aria-hidden="true">🔋</span> {{ phrases.energyEmpty }}</p>
      <button type="button" class="energy-review" data-testid="energy-review" @click="reviewFromReminder">
        <span aria-hidden="true">🔁</span> {{ phrases.reviewButton }}
      </button>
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

    <div v-else class="map" data-testid="map-path">
      <section
        v-for="(t, ti) in path"
        :key="t.tier.tier"
        class="tier"
        :class="`tier-${t.tier.state}`"
        :aria-labelledby="`tier-title-${t.tier.tier}`"
      >
        <h3 :id="`tier-title-${t.tier.tier}`" class="tier-head">
          <button
            type="button"
            class="tier-sign"
            :data-testid="`tier-${t.tier.tier}`"
            :aria-label="tierAria(t.tier)"
            @click="tapTier(t.tier, ti)"
          >
            <span v-if="t.tier.state === 'locked'" aria-hidden="true">🔒</span>
            <span v-else-if="t.tier.state === 'done'" aria-hidden="true">✅</span>
            {{ tierLabel(subject, t.tier.tier) }}
          </button>
        </h3>

        <section
          v-for="seg in t.regions"
          :key="segInfo(seg).key"
          class="region"
          :class="`region-${seg.region.state}`"
          :data-testid="`region-${segInfo(seg).key}`"
          :aria-labelledby="`title-${segInfo(seg).key}`"
        >
          <header class="region-head">
            <h4 :id="`title-${segInfo(seg).key}`">
              <span v-if="seg.region.state === 'locked'" aria-hidden="true">🔒</span>
              <span v-else-if="seg.region.state === 'done'" aria-hidden="true">🌈</span>
              {{ segInfo(seg).titleVi }}
              <span class="sr-only">, {{ stateText[seg.region.state] }}</span>
              <component :is="DraftBadge" v-if="DraftBadge && segInfo(seg).draft" />
            </h4>
            <span class="target" :lang="deck.termLang">{{ segInfo(seg).titleTarget }}</span>
            <button
              type="button"
              class="listen"
              :data-testid="`listen-${segInfo(seg).key}`"
              :aria-label="`Nghe tên vùng ${segInfo(seg).titleVi}`"
              @click="say(regionSpeech(seg))"
            >
              🔊
            </button>
            <button
              v-if="seg.region.regionId === skipRegionId"
              type="button"
              class="skip-try"
              :data-testid="`skip-${seg.region.regionId}`"
              @click="tapSkip(seg.region.regionId)"
            >
              <span aria-hidden="true">🚀</span> {{ phrases.skipButton }}
            </button>
          </header>
          <div class="path">
            <!-- Một hàng một điểm, nên khung SVG 100 × số điểm kéo giãn khớp đúng tâm các nút; nét không giãn theo. -->
            <svg class="trail" aria-hidden="true" :viewBox="`0 0 100 ${seg.stops.length}`" preserveAspectRatio="none">
              <path class="trail-todo" :d="seg.trail" vector-effect="non-scaling-stroke" />
              <path class="trail-done" :d="seg.trailDone" vector-effect="non-scaling-stroke" />
            </svg>
            <ol class="stops">
              <li
                v-for="stop in seg.stops"
                :key="stop.kind === 'level' ? stop.level.levelId : 'review'"
                class="stop"
                :style="stopStyle(stop.offset)"
              >
                <ReviewButton v-if="stop.kind === 'review'" :subject="subject" @tap="tapReview" />
                <button
                  v-else
                  type="button"
                  class="level"
                  :class="[`level-${stop.level.state}`, { next: stop.level.levelId === here }]"
                  :data-testid="`level-${stop.level.levelId}`"
                  :data-level-id="stop.level.levelId"
                  :aria-label="levelLabel(stop.level, stop.n)"
                  @click="tapLevel(seg.region, stop.level, stop.n)"
                >
                  <span class="badge" aria-hidden="true">{{
                    stop.level.state === 'locked' ? '🔒' : gameOf(stop.level).icon
                  }}</span>
                  <span class="num" aria-hidden="true">{{ stop.n }}</span>
                  <span v-if="stop.level.state === 'done'" class="stars" aria-hidden="true">
                    <span v-for="s in 3" :key="s" :class="{ on: s <= (stop.level.bestStars ?? 0) }">★</span>
                  </span>
                  <template v-else-if="stop.level.levelId === here">
                    <span class="here-tag" aria-hidden="true">{{ phrases.mapHere }}</span>
                    <span class="here-tomo" :class="{ flip: stop.offset < 0 }" aria-hidden="true">🤖</span>
                  </template>
                  <span v-else-if="stop.level.state === 'skipped'" class="skip-tag" aria-hidden="true">{{
                    phrases.mapSkipped
                  }}</span>
                </button>
              </li>
            </ol>
          </div>
        </section>
      </section>

      <!-- Dính đáy trong vùng bản đồ (không cố định cả màn): không bao giờ đè lên banner quảng cáo ở dưới (CC-5). -->
      <div class="here-dock">
        <button v-if="!hereShown" type="button" class="here-jump" data-testid="map-here" @click="jumpHere">
          <span aria-hidden="true">{{ hereAbove ? '⬆' : '⬇' }}</span>
          {{ phrases.buttonMapHere }}
        </button>
      </div>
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
  /* Cỡ điểm theo mật độ tuổi (UI-7): Mầm 96 / Chồi 80 / Cây 64 px; mỗi hàng chừa chỗ cho sao / nhãn dưới điểm */
  --node: calc(var(--touch) + 16px);
  --row: calc(var(--node) + 44px);
  --region-soft: var(--sand);
  max-width: 1080px;
  margin: 0 auto;
  padding: var(--space-3) var(--space-4) var(--space-5);
  display: grid;
  gap: var(--space-3);
}
.island-en {
  --region-soft: var(--island-en-soft);
}
.island-ja {
  --region-soft: var(--island-ja-soft);
}
.island-it {
  --region-soft: var(--island-it-soft);
}
.tools {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}
.free-toggle,
.listen,
.tier-sign {
  min-height: 48px;
  min-width: 48px;
  font: inherit;
  font-weight: 700;
  border: 2px solid var(--edge);
  border-radius: var(--radius-round);
  background: var(--paper);
  padding: 0 var(--space-4);
  cursor: pointer;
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
.energy-empty {
  display: grid;
  justify-items: start;
  gap: var(--space-2);
  padding: var(--space-3);
  border-radius: var(--radius-card);
  background: var(--sun-soft);
}
.energy-empty p {
  margin: 0;
}
.energy-review {
  min-height: var(--touch);
  padding: 0 16px;
  font: inherit;
  font-weight: 700;
  color: var(--ink);
  border: 2px solid var(--sea);
  border-radius: var(--radius-round);
  background: var(--paper);
  cursor: pointer;
}
.free {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 14px;
}
.game {
  border: 2px solid var(--edge);
  border-radius: var(--radius-card);
  background: var(--paper);
  padding: 18px;
  display: grid;
  gap: 6px;
  justify-items: start;
  text-align: left;
  font: inherit;
  cursor: pointer;
  box-shadow: var(--e2) var(--edge);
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
/* Một cột đường đi ở giữa màn, cả máy tính lẫn điện thoại (cuộn dọc, UI-6). */
.map {
  width: min(100%, 520px);
  margin: 0 auto;
  display: grid;
  gap: var(--space-4);
}
.tier {
  display: grid;
  gap: var(--space-4);
}
.tier-head {
  margin: 0;
  text-align: center;
}
/* Biển tên tầng: tấm giấy lớn cắm trên đường, không phải tab. */
.tier-sign {
  font-family: var(--font-display);
  font-size: calc(var(--text-lg) * var(--type-scale));
  border-radius: var(--radius-control);
  border-width: 3px;
  box-shadow: var(--e1) var(--edge);
  padding: var(--space-2) var(--space-5);
}
.tier-locked .tier-sign {
  color: var(--ink-soft);
  border-style: dashed;
  box-shadow: none;
}
.region {
  display: grid;
  gap: var(--space-2);
}
/* Biển tên vùng; vùng xong hết màn thì biển "có màu trở lại" theo màu đảo. */
.region-head {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  column-gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border: 2px solid var(--edge);
  border-radius: var(--radius-card);
  background: var(--paper);
  box-shadow: var(--e1) var(--edge);
}
.region-done .region-head {
  background: var(--region-soft);
  border-color: var(--success);
  box-shadow: var(--e1) var(--success);
}
.region-locked .region-head {
  border-style: dashed;
  box-shadow: none;
}
.region-head h4 {
  margin: 0;
  font-family: var(--font-display);
  font-size: calc(var(--text-lg) * var(--type-scale));
}
.region-head .target {
  grid-row: 2;
  color: var(--ink-soft);
}
/* Nút "Thử vượt" ở biển vùng khoá đầu tiên (Chồi / Cây): hàng riêng dưới tên vùng, nổi trên nền nét đứt. */
.skip-try {
  grid-row: 3;
  grid-column: 1 / span 2;
  justify-self: start;
  margin-top: var(--space-2);
  min-height: var(--touch);
  padding: 0 var(--space-4);
  font: inherit;
  font-weight: 800;
  border: 2px solid var(--star-edge);
  border-radius: var(--radius-round);
  background: var(--sun);
  color: var(--ink);
  box-shadow: var(--e1) var(--star-edge);
}
.listen {
  grid-row: 1 / span 2;
  grid-column: 2;
  padding: 0;
}
.path {
  position: relative;
}
.stops {
  position: relative;
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-auto-rows: var(--row);
}
.trail {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}
.trail path {
  fill: none;
  stroke-linecap: round;
}
.trail-todo {
  stroke: var(--edge);
  stroke-width: 6px;
  stroke-dasharray: 2px 14px;
}
.trail-done {
  stroke: var(--primary);
  stroke-width: 8px;
}
.stop {
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
}
.level {
  position: relative;
  width: var(--node);
  height: var(--node);
  border-radius: 50%;
  border: 3px solid var(--edge);
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  cursor: pointer;
  display: grid;
  place-items: center;
  align-content: center;
  gap: 0;
  box-shadow: var(--e2) var(--edge);
  transition: transform var(--dur-press);
}
.level:active {
  transform: translateY(3px);
}
.level .badge {
  font-size: calc(var(--node) * 0.34);
  line-height: 1;
}
.level .num {
  font-weight: 800;
  font-size: calc(var(--text-md) * var(--type-scale));
  line-height: 1.1;
}
.level-done {
  border-color: var(--success);
  background: var(--leaf-soft);
  box-shadow: var(--e2) var(--success);
}
/* Màn của vùng đã vượt (EN-Q20 (a)): mở để chơi, chưa có sao; viền đứt màu chính để khác màn đã xong. */
.level-skipped {
  border-style: dashed;
  border-color: var(--primary);
}
.skip-tag {
  position: absolute;
  bottom: -18px;
  white-space: nowrap;
  font-size: calc(var(--text-sm) * var(--type-scale));
  font-weight: 800;
  background: var(--paper);
  border: 2px solid var(--primary);
  border-radius: var(--radius-round);
  padding: 0 var(--space-2);
}
/* Màn chưa tới: nhạt hơn nhưng không xám cả bản đồ (audit F-05), không dùng filter cho máy yếu. */
.level-locked {
  border-style: dashed;
  background: var(--gray-50);
  box-shadow: none;
  color: var(--ink-soft);
}
.level.next {
  width: calc(var(--node) * 1.15);
  height: calc(var(--node) * 1.15);
  border-color: var(--star-edge);
  background: var(--sun-soft);
  box-shadow:
    var(--e2) var(--star-edge),
    0 0 0 8px var(--sun-glow);
}
.stars {
  position: absolute;
  bottom: -16px;
  font-size: calc(var(--text-md) * var(--type-scale));
  color: var(--star-off);
  letter-spacing: 1px;
  background: var(--paper);
  border-radius: var(--radius-round);
  padding: 0 var(--space-1);
}
/* Sao đạt: vàng viền nâu đậm, sao chưa đạt xám xanh; cả hai ≥ 3:1 trên nền giấy (audit F-05). */
.stars .on {
  color: var(--star-on);
  -webkit-text-stroke: 1px var(--star-edge);
  paint-order: stroke fill;
}
.here-tag {
  position: absolute;
  bottom: -18px;
  white-space: nowrap;
  font-size: calc(var(--text-sm) * var(--type-scale));
  font-weight: 800;
  background: var(--sun);
  border: 2px solid var(--star-edge);
  border-radius: var(--radius-round);
  padding: 0 var(--space-2);
}
/* Tomo đứng cạnh điểm "bạn ở đây" (chờ hình hoạ sĩ, việc 9), nhún nhẹ; giảm chuyển động thì đứng yên. */
.here-tomo {
  position: absolute;
  left: -0.9em;
  top: -0.3em;
  font-size: calc(var(--node) * 0.42);
  line-height: 1;
  animation: tomo-bob 1.6s ease-in-out infinite;
}
.here-tomo.flip {
  left: auto;
  right: -0.9em;
}
@keyframes tomo-bob {
  50% {
    transform: translateY(-6px);
  }
}
/* Khay cao 0, luôn có trong trang: nút hiện / ẩn không làm xê dịch phần dưới (banner quảng cáo của Cây). */
.here-dock {
  position: sticky;
  bottom: var(--space-4);
  height: 0;
}
.here-jump {
  position: absolute;
  right: 0;
  bottom: 0;
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--touch);
  padding: 0 var(--space-5);
  font: inherit;
  font-weight: 800;
  color: var(--on-color);
  background: var(--primary);
  border: none;
  border-radius: var(--radius-round);
  box-shadow:
    var(--e1) var(--primary-lip),
    var(--e3);
  cursor: pointer;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
@media (prefers-reduced-motion: reduce) {
  .level {
    transition: none;
  }
  .level:active {
    transform: none;
  }
  .here-tomo {
    animation: none;
  }
}
</style>
