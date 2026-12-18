<script lang="ts">
/** Hồ sơ + ngày đã được Tomo khen xong nhiệm vụ trong lần mở app này (khen một lần, Yêu cầu 6.3). */
const praised = new Set<string>();

/** Quên các lời khen đã nói (test; như mở lại app). */
export function resetMissionPraise(): void {
  praised.clear();
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  DAY_CHEST_HINTS,
  isLittle,
  dayClaimKey,
  dayKey,
  findPlayableLevel,
  makeMission,
  missionComplete,
  TYPING_LESSONS,
  numberSegments,
  phrases,
  reviewSubject,
  subjects,
  viSegment,
  weekClaimKey,
  weekProgress,
  weekStart,
  type GameKind,
  type Mission,
  type MissionTask,
  type SpeechSegment,
  type Subject,
} from '@study/content';
import { speaker } from '../audio';
import { gameInfo, games } from '../games/registry';
import { now } from '../progress/clock';
import { energyBlocks } from '../progress/energy';
import { missionTaskOpens, reviewPlan } from '../progress/map';
import { activeDoc, claimActiveRewards, progress, updateActiveDoc } from '../progress/store';
import { settings } from '../settings';
import { chestSeen, chestSegments, weekSegments } from './chest';
import { readLabel } from './readLabel';
import WeekStrip from './WeekStrip.vue';

/**
 * `big`: trang chủ của Mầm (UI-7) chỉ có một nút "Chơi" lớn mở việc tiếp theo của nhiệm vụ hôm nay, không có danh sách chữ;
 * xong hết thì nút thành hộp quà 🎁 đã mở (chạm thì Tomo đọc lại quà hôm nay, learning-loop design §5.4), chưa có rương thì
 * dấu 🎉. Luật nhiệm vụ, lời đọc khi mở và lời khen giữ như thẻ thường.
 */
withDefaults(defineProps<{ big?: boolean }>(), { big: false });
const emit = defineEmits<{
  playLevel: [levelId: string];
  playReview: [itemIds: string[], day: string];
  playFree: [subject: Subject, game: GameKind];
  playTyping: [lessonId: string];
}>();

const today = dayKey(now());
/** Vừa khen xong: bật hiệu ứng nhẹ. */
const celebrate = ref(false);

function newMission(): Mission | null {
  const doc = activeDoc.value;
  if (!doc) return null;
  return makeMission(doc, today, progress.lastSubject ?? subjects[0]!, { now: now() });
}

// Chưa ghi xong thì hiện bản vừa tính; `makeMission` tất định nên hai bản giống nhau.
const mission = computed(() => activeDoc.value?.missions[today] ?? newMission());
const tasks = computed(() => mission.value?.tasks ?? []);
/**
 * Việc đã đổi bài (màn bị gỡ khỏi bản đồ, trò bản này chưa có…, learning-loop design §4.4): không mở được, tính là xong,
 * hiện mờ "Đã đổi bài" kể cả khi đã làm xong trước lúc gỡ (không còn tên màn để hiện).
 */
const isGone = (task: MissionTask) => !missionTaskOpens(task);
const isDone = (task: MissionTask) => mission.value!.done.includes(task.id) || isGone(task);
/**
 * Việc màn bị Đèn Năng Lượng chặn lúc này (Cây hết đèn, engagement EN-Q10 (a)): vẫn tính là chưa xong (đèn hồi trong ngày,
 * rương chờ tới khi làm thật), nhưng "Chơi" mở việc không bị chặn trước — ôn tập nạp đầy đèn, Chơi tự do / Luyện gõ không
 * tính đèn (learning-loop LL-Q20, chốt 2026-12-15).
 */
const blockedNow = (task: MissionTask) =>
  (task.kind === 'level' || task.kind === 'stars') && energyBlocks(task.levelId);
/** Việc "Chơi" sẽ mở; mọi việc còn lại đều bị chặn thì vẫn là việc đầu, `playLevel` của App đọc lời nhắc hết đèn. */
const next = computed(() => {
  const open = tasks.value.filter((t) => !isDone(t));
  return open.find((t) => !blockedNow(t)) ?? open[0] ?? null;
});
const left = computed(() => tasks.value.filter((t) => !isDone(t)).length);
/** Thẻ gọn trên trang chủ (audit việc 9): chỉ hiện "đã xong / tổng", bấm tiêu đề mới mở danh sách việc. */
const open = ref(false);
const allDone = computed(() => mission.value !== null && missionComplete(mission.value, missionTaskOpens));
/** Rương ngày hôm nay đã nhận (Hạt không có, LL-Q15). */
const chest = computed(() => (settings.ageGroup === 'hat' ? undefined : activeDoc.value?.claims?.[dayClaimKey(today)]));

/** Mầm chạm hộp quà: Tomo đọc lại phần quà hôm nay. */
function readGift(): void {
  void speaker.say(chestSegments(chest.value!.hints));
}

interface TaskView {
  icon: string;
  label: string;
}

/** Phần 1 của lượt ôn nếu bấm Chơi bây giờ (trò xoay theo số lượt đã ôn, design §4.5). */
function reviewPart(itemIds: string[]) {
  const s = reviewSubject(itemIds) ?? progress.lastSubject ?? subjects[0]!;
  return reviewPlan(s, { itemIds, day: today }).parts[0];
}

/** Task ôn: "Ôn tập · <trò phần 1> · n từ" (Yêu cầu 4.2). */
function reviewView(itemIds: string[]): TaskView {
  const part = reviewPart(itemIds);
  if (!part) return { icon: '🔁', label: `${phrases.reviewButton} · 0 từ` };
  const game = gameInfo(part.game);
  return { icon: game.icon, label: `${phrases.reviewButton} · ${game.nameVi} · ${part.itemIds.length} từ` };
}

/** Màn của việc `level` / `stars` (đã qua `isGone` nên luôn tìm thấy). */
function levelView(levelId: string, stars: boolean): TaskView {
  const found = findPlayableLevel(levelId)!;
  const game = games.find((g) => g.kind === found.level.game);
  const index = found.region.levels.indexOf(found.level) + 1;
  const place = `${found.region.titleVi} · Màn ${index}`;
  // "Ba sao": chữ "Ba sao" cho người dùng trình đọc màn hình, ba ngôi sao chỉ là hình (learning-loop design §4.5)
  if (stars) return { icon: '⭐⭐⭐', label: `Ba sao · ${place}` };
  return { icon: game?.icon ?? '⭐', label: `${place}${game ? ` · ${game.nameVi}` : ''}` };
}

function taskView(task: MissionTask): TaskView {
  if (isGone(task)) return { icon: '⭐', label: 'Đã đổi bài' };
  switch (task.kind) {
    case 'review':
      return reviewView(task.itemIds);
    case 'free': {
      // Đã qua `isGone`: trò có ở bản này
      const game = gameInfo(task.game);
      return { icon: game.icon, label: `${phrases.buttonFreePlay} · ${game.nameVi}` };
    }
    case 'typing':
      return { icon: '⌨️', label: `Luyện gõ · Bài ${TYPING_LESSONS.findIndex((l) => l.id === task.levelId) + 1}` };
    default:
      return levelView(task.levelId, task.kind === 'stars');
  }
}

/** Mầm bấm Chơi: đọc tên nút (Yêu cầu 11.2) rồi mới mở trò, chờ tối đa chừng này để giọng hỏng không giữ bé. */
const LITTLE_LABEL_MAX_MS = 1500;
let starting = false;
let alive = true;

function start(): void {
  const task = next.value;
  if (!task) return;
  if (task.kind === 'review') emit('playReview', task.itemIds, today);
  else if (task.kind === 'free') emit('playFree', task.subject, task.game);
  else if (task.kind === 'typing') emit('playTyping', task.levelId);
  else emit('playLevel', task.levelId);
}

async function play(): Promise<void> {
  if (!isLittle(settings.ageGroup)) {
    start();
    return;
  }
  if (starting) return;
  starting = true;
  const heard = await readLabel(() => speaker.say([viSegment(phrases.buttonPlay)]), LITTLE_LABEL_MAX_MS);
  starting = false;
  // Bấm nút biết nói khác trong lúc đọc (vd. một đảo): lần bấm sau thắng, không vào nhiệm vụ
  if (alive && heard) start();
}

onBeforeUnmount(() => {
  alive = false;
});

/** Số từ của task ôn chưa xong, đọc cùng nhiệm vụ (SR-Q13: Tomo đọc số thẻ cần ôn); task ôn đã xong thì không đọc. */
function reviewSegments(): SpeechSegment[] {
  const task = tasks.value.find((t) => t.kind === 'review' && !isDone(t));
  const count = task?.kind === 'review' ? (reviewPart(task.itemIds)?.itemIds.length ?? 0) : 0;
  return count > 0 ? [viSegment(phrases.reviewCount), ...numberSegments(count)] : [];
}

/** Lời của việc kế tiếp nếu là việc đổi món (learning-loop design §9): bé biết bấm Chơi sẽ làm gì. */
const NEXT_PHRASE: Partial<Record<MissionTask['kind'], string>> = {
  stars: phrases.missionStars,
  free: phrases.missionFree,
  typing: phrases.missionTyping,
};

function nextSegments(): SpeechSegment[] {
  const text = next.value && NEXT_PHRASE[next.value.kind];
  return text ? [viSegment(text)] : [];
}

/** Mầm: Tomo đọc thêm tiến độ tuần (Yêu cầu 9.2); Chồi / Cây chạm dải tuần để nghe. */
function weekRead(): SpeechSegment[] {
  return settings.ageGroup === 'mam' ? weekSegments(weekProgress(activeDoc.value!, today, 'mam')) : [];
}

function readSegments(): SpeechSegment[] {
  if (allDone.value) return [viSegment(phrases.missionDoneToday)];
  return [
    viSegment(phrases.missionIntro),
    // Hứa quà chỉ khi nhóm tuổi có rương ngày (Hạt không có, LL-Q15)
    ...(DAY_CHEST_HINTS[settings.ageGroup] > 0 ? [viSegment(phrases.missionGift)] : []),
    // Chỉ báo việc đổi bài chưa làm (việc đã làm xong trước lúc gỡ thì không nhắc lại)
    ...(tasks.value.some((t) => isGone(t) && !mission.value!.done.includes(t.id)) ? [viSegment(phrases.taskGone)] : []),
    viSegment(phrases.missionLeft),
    ...numberSegments(left.value),
    ...reviewSegments(),
    ...nextSegments(),
    viSegment(phrases.missionPlay),
    ...weekRead(),
  ];
}

function read(): void {
  void speaker.say(readSegments());
}

/**
 * Lời đọc khi mở trang chủ: xong hết mà chưa khen thì khen (một lần mỗi ngày mỗi hồ sơ trong lần mở app); nhóm Mầm thì Tomo
 * tự đọc nhiệm vụ (Yêu cầu 6.4). `HomeView` gom với lời của `StreakBadge` rồi đọc một lượt.
 */
function opening(): SpeechSegment[] {
  const doc = activeDoc.value;
  if (!doc) return [];
  if (allDone.value) {
    const key = `${doc.profileId}|${today}`;
    if (praised.has(key)) return [];
    praised.add(key);
    celebrate.value = true;
    // Rương (ngày hoặc tuần này) chưa mở trên máy này: lời tặng quà của `ChestReveal` thay lời khen (design §5.4, không đọc
    // hai lần)
    const week = weekClaimKey(weekStart(today));
    const unseen =
      (chest.value && !chestSeen(doc.profileId, dayClaimKey(today))) ||
      (settings.ageGroup !== 'hat' && doc.claims?.[week] && !chestSeen(doc.profileId, week));
    return unseen ? [] : [viSegment(phrases.missionAllDone)];
  }
  return isLittle(settings.ageGroup) && settings.autoRead ? readSegments() : [];
}

// Nhiệm vụ tạo một lần khi mở hồ sơ lần đầu trong ngày, không đổi trong ngày (Yêu cầu 6.2). Rồi nhận rương đủ điều kiện mà
// chưa nhận (nhiệm vụ đủ nhờ gộp hai máy, learning-loop design §5.2) trước khi trang chủ gom lời đọc.
onMounted(() => {
  const created = newMission();
  if (created && !activeDoc.value!.missions[today]) {
    void updateActiveDoc((doc) =>
      doc.missions[today] ? doc : { ...doc, missions: { ...doc.missions, [today]: created } },
    );
  }
  claimActiveRewards();
});

defineExpose({ opening });
</script>

<template>
  <div v-if="mission && big" class="mission-big" :class="{ celebrate }" data-testid="mission">
    <button
      v-if="allDone && chest"
      type="button"
      class="big-done big-gift"
      data-testid="mission-finished"
      :aria-label="`Đã xong hôm nay. ${phrases.chestTitle}`"
      @click="readGift"
    >
      <span aria-hidden="true">🎁</span>
    </button>
    <p v-else-if="allDone" class="big-done" data-testid="mission-finished">
      <span aria-hidden="true">🎉</span><span class="sr-only">Đã xong hôm nay</span>
    </p>
    <button v-else type="button" class="big-play" data-testid="mission-play" @click="play">
      <span class="triangle" aria-hidden="true">▶</span> {{ phrases.buttonPlay }}
    </button>
    <!-- Hộp quà tuần cạnh nút "Chơi" lớn (learning-loop design §6.4); Hạt không có -->
    <WeekStrip little />
  </div>
  <section
    v-else-if="mission"
    class="mission"
    :class="{ celebrate }"
    data-testid="mission"
    aria-labelledby="mission-title"
  >
    <header class="head">
      <h2 id="mission-title">
        <button
          type="button"
          class="toggle"
          :aria-expanded="open"
          aria-controls="mission-tasks"
          data-testid="mission-toggle"
          @click="open = !open"
        >
          <span aria-hidden="true">📋</span> Nhiệm vụ hôm nay
          <span
            class="progress"
            data-testid="mission-progress"
            :aria-label="`đã xong ${tasks.length - left} trên ${tasks.length}`"
            >{{ tasks.length - left }}/{{ tasks.length }}</span
          >
          <span class="chevron" aria-hidden="true">{{ open ? '▴' : '▾' }}</span>
        </button>
      </h2>
      <button type="button" class="listen" aria-label="Nghe nhiệm vụ" data-testid="mission-read" @click="read">
        🔊
      </button>
      <p v-if="allDone" class="finished" data-testid="mission-finished">🎉 Đã xong hôm nay</p>
      <button v-else type="button" class="play" data-testid="mission-play" @click="play">
        {{ phrases.buttonPlay }}
      </button>
    </header>
    <!-- Dải tuần dưới tiêu đề (learning-loop design §6.4), hiện cả khi danh sách việc đang gập; Hạt không có -->
    <WeekStrip />
    <ul v-show="open" id="mission-tasks" class="tasks">
      <li
        v-for="task in tasks"
        :key="task.id"
        class="task"
        :class="{ done: isDone(task), gone: isGone(task) }"
        :data-testid="`mission-task-${task.id}`"
      >
        <span class="mark" aria-hidden="true">{{ isDone(task) ? '✅' : '⬜' }}</span>
        <span class="icon" aria-hidden="true">{{ taskView(task).icon }}</span>
        <span class="label">{{ taskView(task).label }}</span>
        <span class="sr-only">{{ isGone(task) ? 'Tính là xong' : isDone(task) ? 'Đã xong' : 'Chưa xong' }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.mission {
  background: var(--paper);
  border: 2px solid var(--edge);
  border-radius: 20px;
  padding: 10px 12px;
  display: grid;
  gap: 10px;
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
h2 {
  margin: 0;
  flex: 1;
  min-width: 0;
  font-size: 1.05rem;
}
.toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 48px;
  padding: 0 6px;
  border: none;
  border-radius: 12px;
  background: none;
  font: inherit;
  font-weight: 700;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}
.progress {
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--leaf-soft);
  color: var(--success);
  white-space: nowrap;
}
.chevron {
  margin-left: auto;
}
.listen {
  flex: none;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 2px solid var(--edge);
  background: var(--sea-50);
  font-size: 1.3rem;
  cursor: pointer;
}
.tasks {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}
.task {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 14px;
  background: var(--sea-50);
}
.task.done {
  background: var(--leaf-soft);
}
.task.done .label {
  color: var(--ink-soft);
}
/* Việc đã đổi bài: mờ hơn việc đã làm xong, không tô nền "xong" */
.task.gone {
  background: var(--sea-50);
  opacity: 0.55;
}
.play {
  flex: none;
  min-height: 48px;
  padding: 0 22px;
  border-radius: 24px;
  border: none;
  background: var(--sea);
  color: var(--on-color);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.finished {
  margin: 0;
  font-weight: 700;
  color: var(--success);
}
.mission-big {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--space-2);
  border-radius: var(--radius-panel);
}
/* Hạt không có hộp quà tuần: nút một mình chiếm cả hàng */
.mission-big > :only-child {
  grid-column: 1 / -1;
}
.big-play {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  min-height: calc(var(--touch) * 1.5);
  padding: var(--space-3) var(--space-6);
  border: none;
  border-radius: var(--radius-panel);
  background: var(--primary);
  box-shadow: var(--e2) var(--primary-lip);
  color: var(--on-color);
  font: inherit;
  font-family: var(--font-display);
  font-size: calc(var(--text-2xl) * var(--type-scale));
  font-weight: 700;
  cursor: pointer;
  transition: transform var(--dur-press) ease;
}
.big-play:active {
  transform: translateY(4px);
  box-shadow: var(--e1) var(--primary-lip);
}
.triangle {
  font-size: 0.8em;
}
.big-done {
  margin: 0;
  display: grid;
  place-items: center;
  min-height: calc(var(--touch) * 1.5);
  border-radius: var(--radius-panel);
  background: var(--leaf-soft);
  font-size: var(--text-3xl);
}
.big-gift {
  width: 100%;
  border: none;
  font: inherit;
  font-size: var(--text-3xl);
  cursor: pointer;
}
.celebrate {
  animation: pop 0.6s ease;
}
@keyframes pop {
  50% {
    transform: scale(1.03);
    border-color: var(--sun);
  }
}
@media (prefers-reduced-motion: reduce) {
  .celebrate {
    animation: none;
    border-color: var(--sun);
  }
}
/* Điện thoại: tiêu đề một dòng riêng, nút nghe + "Chơi" (kéo dài) xuống dòng dưới, không gãy chữ thành ba dòng */
@media (max-width: 480px) {
  h2 {
    flex-basis: 100%;
  }
  .play {
    flex: 1;
  }
}
</style>
