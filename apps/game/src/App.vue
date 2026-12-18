<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, shallowRef, watch } from 'vue';
import {
  alphabet,
  alphabetHost,
  dayKey,
  decorFile,
  WEEK_DECOR_SOURCE,
  energyLevel,
  findLevel,
  isAlphabetGame,
  isLittle,
  nextAlphabetLevel,
  findPlayableLevel,
  isBoardRegion,
  isDraftRegion,
  isSubject,
  lampsNow,
  playableDeck,
  freePlayContent,
  freshFreePlay,
  islandEndDue,
  levelAfter,
  openLevelIds,
  ownedDecor,
  partLevel,
  phrases,
  regionBonusDue,
  regionDecor,
  reviewSubject,
  SKIP_PART_WORDS,
  skipPlan,
  skipScore,
  TYPING_SPEED_ID,
  learnedTypingKeys,
  typingLessonAfter,
  typingStates,
  viSegment,
  type DecorItem,
  type RegionDecorItem,
  type GameKind,
  type Level,
  type ReviewPlan,
  type SkipAnswers,
  type Subject,
} from '@study/content';
import { loadManifest, speaker } from './audio';
import { contentVersion, onFirstScreenShown } from './packs/manager';
import { adActivity } from './ads/activity';
import { adService } from './ads/adService';
import type { AdScreen } from './ads/types';
import { reloadToUpdate, updateReady } from './pwa';
import AlphabetHomeView from './views/AlphabetHomeView.vue';
import TypingHomeView from './views/TypingHomeView.vue';
import HomeView from './views/HomeView.vue';
import IslandView from './views/IslandView.vue';
import SettingsView from './views/SettingsView.vue';
import CreditsView from './views/CreditsView.vue';
import ProfilePickerView from './views/ProfilePickerView.vue';
import ParentCornerView from './views/ParentCornerView.vue';
import ProfileFormView from './views/ProfileFormView.vue';
import IntroView from './views/IntroView.vue';
import IslandEndView from './views/IslandEndView.vue';
import TomoHouseView from './views/TomoHouseView.vue';
import DecorRewardView from './views/DecorRewardView.vue';
import SkipResultView from './views/SkipResultView.vue';
import WeekBoardView from './views/WeekBoardView.vue';
import ParentGate from './components/ParentGate.vue';
import SafariSavePrompt, { shouldShowSafariPrompt } from './components/SafariSavePrompt.vue';
import GameHoldDialog from './components/GameHoldDialog.vue';
import TomoBubble from './components/TomoBubble.vue';
import UiButton from './components/UiButton.vue';
import { holdGame } from './games/pause';
import { onAppVisibility, setBackHandler, watchDocumentVisibility } from './lifecycle';
import { backAction, type AppScreen } from './native/backButton';
import { gameInfo, games, typingSpeedView } from './games/registry';
import { capForHint, type LevelResult } from './games/result';
import { hintsOff } from './games/hints';
import {
  nextStepKey,
  resultCountsForAdsKey,
  resultEnergyKey,
  resultShowStarsKey,
  type NextStep,
} from './components/nextStep';
import { readLabel } from './components/readLabel';
import {
  activeDoc,
  grantActiveBonusDecor,
  progress,
  recordLevelResult,
  markSkipTry,
  recordSkipResult,
  setLastSubject,
} from './progress/store';
import { dueToday, islandSkip, islandStates, reviewPlan } from './progress/map';
import { now } from './progress/clock';
import { energyBlocks, energyChange, energyOn, playingLamps, type EnergyNote } from './progress/energy';
import { grantExtraTime, onPlayLimit, playLocked, startPlayTime, stopPlayTime } from './progress/playTime';
import AccountView from './views/AccountView.vue';
import { account, accountRequest, initAccount, levelDone, openAccount, stopAccount } from './account/session';
import BuyAdFree from './billing/BuyAdFree.vue';
import { initEntitlement, stopEntitlement } from './billing/entitlement';
import { buyGatePassed, buyRequest, openAdFreeOffer } from './billing/offer';
import { DraftBadge } from './preview/draftPreview';
import { settings } from './settings';

// Màn "Bỏ quảng cáo" mở từ Cài đặt hoặc từ liên kết cạnh quảng cáo (`openAdFreeOffer`, mvp-purchases CC-16); xong thì quay lại
let buyFrom: Screen = 'settings';
watch(buyRequest, (request) => {
  if (!request) return;
  buyRequest.value = false;
  if (screen.value !== 'buy') buyFrom = screen.value === 'game' ? gameExitScreen() : screen.value;
  screen.value = 'buy';
});

function closeBuy() {
  buyGatePassed.value = false;
  screen.value = buyFrom;
  // Mở từ bảng kết quả màn trùm vừa thắng lần đầu: rời màn trò qua đây cũng phát cảnh kết đảo
  playPendingIslandEnd();
}

// Màn Tài khoản mở từ bất kỳ đâu (`openAccount`, Yêu cầu 12.7); xong thì quay lại màn đã gọi.
let accountFrom: Screen = 'home';
watch(accountRequest, (request) => {
  if (!request) return;
  accountRequest.value = null;
  if (screen.value !== 'account') accountFrom = screen.value;
  screen.value = 'account';
});

function closeAccount() {
  // Vừa xoá dữ liệu trên máy / hồ sơ đang chơi (CC-13, CC-15): như xoá hồ sơ ở Cài đặt (tạo hoặc chọn hồ sơ).
  if (progress.ready && progress.activeProfileId === null) onProfileDeleted();
  else {
    screen.value = accountFrom === 'game' ? gameExitScreen() : accountFrom;
    // Mở từ bảng kết quả màn trùm vừa thắng lần đầu (dải báo đồng bộ): rời màn trò qua đây cũng phát cảnh kết đảo
    playPendingIslandEnd();
  }
}

/** Hộp nhắc Safari: "Đăng nhập để giữ tiến độ" (mvp-progress CC-6). */
function safariToAccount() {
  safariPrompt.value = false;
  openAccount({ reason: 'keep-progress' });
}

// Lời báo đồng bộ (Yêu cầu 12.5): Tomo đọc một lần khi lỗi bật lên; dải báo còn hiện tới khi hết.
const syncNotice = computed(() => {
  if (account.syncError === 'reauth') return phrases.accountReauth;
  if (account.syncError === 'newer') return phrases.accountUpdateGame;
  if (account.deletedElsewhere.length) return phrases.accountDeletedElsewhere;
  return '';
});
watch(syncNotice, (text) => {
  if (text) void speaker.say([viSegment(text)]);
});

type Screen = AppScreen;
/**
 * Lượt chơi: màn thật trên bản đồ, Chơi tự do (CC-22), một phần của lượt ôn (review-srs) hoặc một phần của bài Thử vượt
 * (engagement design §5).
 */
type PlayMode = 'level' | 'free' | 'review' | 'skip';

/** Chờ tối đa chừng này cho lời Tomo trước phần 2 của lượt ôn, để giọng hỏng không giữ bé. */
const NEXT_PART_MAX_MS = 4000;

/** Hồ sơ + ngày Tomo đã khen ôn hết thẻ đến hạn trong lần mở app này (một lần, Yêu cầu 5.3). */
const reviewPraised = new Set<string>();

/**
 * Hồ sơ Hạt có góc chữ cái làm trang chủ (spec alphabet, design §8.1) khi màn chữ cái đã hiện (file đã duyệt, hoặc bản xem
 * trước). Trước đó Hạt dùng trang chủ thường như hiện nay.
 */
const hatCorner = computed(() => settings.ageGroup === 'hat' && alphabetHost(alphabet) !== undefined);
const screen = ref<Screen>(firstScreen());
/**
 * Việc chờ sau cổng phụ huynh của màn ngoài trò: phần của bố mẹ trong Cài đặt (UI-8, sau khi giữ nút 2 giây), màn Tài khoản
 * mở từ dải báo đồng bộ với hồ sơ trẻ nhỏ (màn đó không tự có cổng khi đã đăng nhập). `null` khi cổng đóng.
 */
const parentGateNext = shallowRef<(() => void) | null>(null);
const settingsGate = computed(() => parentGateNext.value !== null);

// Thay cho hàm `homeScreen()` của design §8.1: một watcher chặn ở một chỗ, nên mọi lệnh gán `screen` sau này cũng đi qua.
// Hạt không thấy trang chủ thường, bản đồ đảo (Chơi tự do, ôn), nhiệm vụ, chuỗi ngày (design §8.2): mọi đường về trang chủ /
// đảo (rời trò, Back, đổi hồ sơ, đổi nhóm tuổi) với hồ sơ Hạt vào góc chữ cái; hồ sơ khác không ở góc chữ cái.
watch(
  [screen, hatCorner],
  ([s, hat]) => {
    if (hat && (s === 'home' || s === 'island')) screen.value = 'abc';
    else if (!hat && s === 'abc') screen.value = 'home';
  },
  { immediate: true, flush: 'sync' },
);
// Hạt không gõ (AB-2), không có Nhà của Tomo (P2-Q24): hồ sơ thành Hạt khi đang ở góc Luyện Gõ / Nhà / màn nhận đồ (đổi qua
// đồng bộ / thẻ khác) thì về trang chủ (Hạt có góc chữ cái thì watcher trên đưa tiếp vào góc chữ cái).
const NOT_FOR_HAT: readonly Screen[] = ['typing', 'house', 'decorReward'];
watch(
  [screen, () => settings.ageGroup],
  ([s, age]) => {
    if (age === 'hat' && NOT_FOR_HAT.includes(s)) screen.value = 'home';
  },
  { flush: 'sync' },
);
// Màn đổi theo đường khác (yêu cầu mở Tài khoản, hồ sơ bị xoá qua đồng bộ) thì bỏ cổng đang mở, không để qua cổng lại nhảy màn.
watch(screen, () => (parentGateNext.value = null), { flush: 'sync' });

/**
 * Phần của bố mẹ trong Cài đặt đã mở qua cổng (UI-8). Giữ khi đi qua các màn con của Cài đặt (sửa hồ sơ, phim mở đầu, Nguồn
 * dữ liệu, Tài khoản, mua) để bố mẹ không phải qua cổng lại; rời sang màn của bé thì khoá lại.
 */
const parentUnlocked = ref(false);
/** Cài đặt và các màn con của nó; sang màn khác (kể cả màn thêm sau này) thì khoá lại. */
const SETTINGS_AREA: readonly Screen[] = ['settings', 'profileForm', 'intro', 'credits', 'account', 'buy', 'parent'];
watch(screen, (s) => {
  if (!SETTINGS_AREA.includes(s)) parentUnlocked.value = false;
});

// Mọi nhóm tuổi mở thẳng lớp của bé (UI-8; trước đây Hạt qua cổng cả màn theo AB-Q13 (a)).
function openSettings() {
  screen.value = 'settings';
}

/** Đã giữ nút "Dành cho bố mẹ" 2 giây: qua cổng phụ huynh thì mở phần còn lại của Cài đặt. */
function openParentSettings() {
  parentGateNext.value = () => (parentUnlocked.value = true);
}

/**
 * Nút "Mở Tài khoản" của dải báo đồng bộ: hồ sơ trẻ nhỏ đã đăng nhập qua cổng phụ huynh trước (chưa đăng nhập thì màn Tài
 * khoản tự mở bằng cổng, không chặn hai lần).
 */
function openAccountFromNotice() {
  const open = () => openAccount({ reason: 'settings' });
  if (isLittle(settings.ageGroup) && account.status === 'signedIn') parentGateNext.value = open;
  else open();
}

function onParentGatePass() {
  const next = parentGateNext.value;
  parentGateNext.value = null;
  next?.();
}
const subject = ref<Subject>(progress.lastSubject ?? 'en');
const deck = computed(() => {
  // Gói nội dung cài lúc đang chơi: tính lại bộ từ của đảo (`contentVersion`)
  void contentVersion.value;
  return playableDeck(subject.value);
});

// Màn chọn / tạo hồ sơ: có nút quay lại không, xong thì về đâu.
const pickerBack = ref(false);
const formProfileId = ref<string | undefined>(undefined);
const formCancelable = ref(false);
const introFrom = ref<'settings' | 'profile'>('profile');
/** Màn vừa chơi: về đảo thì cuộn tới màn này. */
const focusLevelId = ref<string | undefined>(undefined);

const level = ref<Level>({ id: '', game: 'match' });
const mode = ref<PlayMode>('level');
const game = computed<GameKind>(() => level.value.game);
/** Tăng mỗi lượt mới để màn trò gắn lại, kể cả khi lượt sau cùng trò (vd. "Màn tiếp"). */
const round = ref(0);

// Màn có từ mới: xong trò chính thì gõ lại các từ đó (Viết Lại Từ) mới tính xong màn (CC-5).
const writing = ref(false);
const view = computed(() =>
  level.value.id === TYPING_SPEED_ID ? typingSpeedView : gameInfo(writing.value ? 'write' : game.value).view,
);
/** Kết quả của lượt đã xong hẳn (đã ghi tiến độ). */
const lastResult = ref<LevelResult | null>(null);
const mainResult = ref<LevelResult | null>(null);
/** Nhà của Tomo (phase-2 design §7): đồ mới của lượt vừa xong, chờ màn nhận đồ (rời bảng kết quả thì mở màn đó). */
const decorPending = shallowRef<DecorItem[]>([]);
/** Đồ đang hiện ở màn nhận đồ. */
const decorShown = shallowRef<DecorItem[]>([]);
/** Ô chọn sẵn khi mở Nhà từ nút "Bày ngay". */
const houseSlot = ref<string | undefined>(undefined);
// Viết Lại Từ hỏi từ mới bé vừa gặp trong lượt chơi chính; lượt đó không gặp từ mới nào thì hỏi các từ mới của màn.
const writeLevel = computed<Level>(() => {
  const all = level.value.newWords ?? [];
  const main = mainResult.value;
  const played = new Set([...(main?.firstTry ?? []), ...(main?.wrong ?? []), ...(main?.hinted ?? [])]);
  const met = all.filter((id) => played.has(id));
  return { ...level.value, game: 'write', newWords: met.length > 0 ? met : all };
});
const gameLevel = computed(() => (writing.value ? writeLevel.value : level.value));
/** Bản xem trước bản nháp: đang chơi màn của vùng `draft` thì hiện dải "Bản nháp" trên màn trò. */
const playingDraft = computed(() => {
  if (!__SHOW_DRAFTS__) return false;
  const found = mode.value === 'level' ? findLevel(level.value.id) : undefined;
  return found !== undefined && isDraftRegion(found.region);
});

/**
 * Lượt ôn đang chơi: kế hoạch giữ suốt lượt (không tính lại giữa hai phần vì phần 1 vừa đổi lịch), phần đang chơi (đếm
 * từ 0), số thẻ đến hạn lúc bắt đầu (để biết lượt này có làm hết thẻ đến hạn không).
 */
const review = shallowRef<{ plan: ReviewPlan; part: number; dueBefore: number } | null>(null);
/** Đang chơi phần chưa phải cuối của lượt ôn: bảng kết quả của phần này không tính cho quảng cáo (SR-Q10). */
const reviewMidPart = computed(
  () => mode.value === 'review' && review.value !== null && review.value.part + 1 < review.value.plan.parts.length,
);
/**
 * Bài Thử vượt đang làm (engagement design §5, chốt 2026-12-15: 3 phần × 4 từ): vùng, các phần, phần đang chơi (đếm từ 0),
 * kết quả đầu tiên của từng phần ("Chơi lại" một phần không đổi điểm), đã ghi vào gói chưa.
 */
const skipRun = shallowRef<{
  regionId: string;
  parts: Level[];
  part: number;
  results: (LevelResult | undefined)[];
  recorded: boolean;
} | null>(null);
/**
 * Bài Thử vượt hỏi đúng 4 câu mỗi phần (12 câu cả bài, như Tomo nói): Nghe Chọn, Đúng Sai nhận số câu cố định thay cho số
 * của nhóm tuổi; Ghép Đôi với 4 từ vốn là 4 cặp.
 */
const skipRounds = computed(() =>
  mode.value === 'skip' && (game.value === 'listen' || game.value === 'truefalse') ? SKIP_PART_WORDS : undefined,
);
/** Điểm bài Thử vượt vừa xong (màn kết quả). */
const skipScoreShown = ref(0);
// Bài Thử vượt không có quảng cáo, kể cả bảng cuối (trẻ đang làm bài kiểm tra)
const countsForAds = computed(() => !reviewMidPart.value && mode.value !== 'skip');
const showStars = computed(() => mode.value !== 'skip');
provide(resultShowStarsKey, showStars);
provide(resultCountsForAdsKey, countsForAds);
/** Đèn Năng Lượng đổi sau lượt vừa xong (Cây): bảng kết quả báo "mất n đèn" / "đã nạp đầy" (engagement Yêu cầu 4). */
const energyNote = ref<EnergyNote | null>(null);
provide(resultEnergyKey, energyNote);

/** Màn sau trên bản đồ khi lượt vừa xong là màn thật và màn sau đã mở (Yêu cầu 5.2). */
const nextLevel = computed(() => {
  if (mode.value !== 'level' || !lastResult.value) return null;
  // Bài Luyện gõ: bài ngay sau (đã mở vì bài này vừa xong, phase-2 design §2.1)
  if (level.value.game === 'typing') return typingLessonAfter(level.value.id);
  // Màn chữ cái: màn chữ cái tiếp theo chưa xong (design §8.1)
  // Màn chữ cái: màn chữ cái chưa xong kế tiếp. Hết màn chữ cái thì góc chữ cái của Hạt dừng ở đó, nhóm khác đi tiếp theo
  // bản đồ.
  if (isAlphabetGame(level.value.game)) {
    const next = activeDoc.value ? nextAlphabetLevel(activeDoc.value) : null;
    if (next !== null || hatCorner.value) return next;
  }
  return levelAfter(islandStates(subject.value), level.value.id);
});
// Bé thấy sao trước rồi mới đi tiếp (CK-6): bảng kết quả hiện nút "Tiếp: Viết Lại Từ" hoặc "Màn tiếp".
const nextStep = computed<NextStep | null>(() => {
  if (mainResult.value && !writing.value) return { label: 'Tiếp: Viết Lại Từ', go: () => (writing.value = true) };
  const sk = skipRun.value;
  if (mode.value === 'skip' && lastResult.value && sk) {
    const next = sk.parts[sk.part + 1];
    return next
      ? { label: `Tiếp: ${gameInfo(next.game).nameVi}`, go: () => playSkipPart(sk.part + 1) }
      : { label: phrases.skipSeeResult, go: openSkipResult };
  }
  const r = review.value;
  if (reviewMidPart.value && lastResult.value && r) {
    const next = r.plan.parts[r.part + 1]!;
    return { label: `Tiếp: ${gameInfo(next.game).nameVi}`, go: () => void goNextPart(r.plan, r.part + 1, r.dueBefore) };
  }
  // Lượt vừa cho đồ mới (xong vùng / thắng màn trùm lần đầu): bước tiếp là màn nhận đồ (phase-2 design §7.2)
  if (decorPending.value.length > 0 && lastResult.value) return { label: 'Nhận đồ mới', go: openDecorReward };
  const id = nextLevel.value;
  const play = level.value.game === 'typing' ? playTyping : playLevel;
  // Hết Đèn Năng Lượng mà màn sau chưa xong: không mời "Màn tiếp" (bảng kết quả đã báo hết đèn)
  if (!id || energyBlocks(id)) return null;
  // Vừa thắng lần đầu màn trùm vùng cuối: cảnh kết đảo trước, xong thì về đảo (không vào màn sau)
  const go = () => {
    if (!playPendingIslandEnd()) play(id);
  };
  // Quảng cáo toàn màn hình chỉ trước màn sau thật; cảnh kết đảo thì không chen quảng cáo trước cảnh
  return { label: 'Màn tiếp', go, interstitial: islandEndPending.value === null };
});
provide(nextStepKey, nextStep);

/**
 * Khoá giờ chơi của Mầm (CC-18, CC-27). `rest`: lớp nghỉ, Tomo đọc lời nghỉ và lời đó hiện trên màn, có nút "Nhờ bố mẹ";
 * `gate`: cổng phụ huynh. Giữa lượt chơi thì lớp phủ lên màn trò (trò vẫn gắn nhưng `inert`, không bấm được), qua cổng thì
 * chơi tiếp đúng lượt đó. Trò Phaser (Mưa Chữ, Hứng Sao) dừng rơi theo `gamePaused` (`games/pause.ts`).
 */
const lock = ref<'rest' | 'gate' | 'quit' | 'resume' | null>(null);
/**
 * Trò chạy theo thời gian: app / tab bị ẩn giữa ván thì dừng, hiện lại thì chờ bé bấm "Chơi tiếp" (design §5). Màn trùm
 * luôn có đợt Mưa Chữ (có thể có Hứng Sao) nên cũng dừng.
 */
const TIMED_GAMES: readonly GameKind[] = ['rain', 'star', 'boss'];
/** Lượt bé vừa chọn khi đã hết giờ: qua cổng thì vào lượt này; `null` khi khoá giữa lượt đang chơi. */
let pendingStart: (() => void) | null = null;
const restAsk = ref<HTMLButtonElement | null>(null);
const safariPrompt = ref(false);
// Đủ điều kiện nhắc nhưng chưa hiện: chờ bé rời bảng kết quả, để hộp nhắc không che sao và cắt lời khen.
let safariPending = false;

/** Màn đầu tiên khi mở app (design §7): tạo hồ sơ → cảnh mở đầu → trang chủ; từ 2 hồ sơ thì chọn hồ sơ trước. */
function firstScreen(): Screen {
  // Không mở được kho tiến độ: vẫn chơi được, chỉ không lưu.
  if (!progress.ready) return 'home';
  if (progress.profiles.length === 0) return 'profileForm';
  if (progress.activeProfileId === null) return 'picker';
  return activeDoc.value?.introSeen === false ? 'intro' : 'home';
}

/** Đã chọn / tạo xong hồ sơ: hồ sơ chưa xem cảnh mở đầu thì xem trước (Yêu cầu 2.1). */
function enterProfile() {
  introFrom.value = 'profile';
  screen.value = activeDoc.value?.introSeen === false ? 'intro' : 'home';
}

function openPicker(back: boolean) {
  pickerBack.value = back;
  screen.value = 'picker';
}

function openForm(profileId: string | undefined, cancelable: boolean) {
  formProfileId.value = profileId;
  formCancelable.value = cancelable;
  screen.value = 'profileForm';
}

function onFormDone() {
  if (formProfileId.value) screen.value = 'settings';
  else enterProfile();
}

function onFormCancel() {
  if (formProfileId.value) screen.value = 'settings';
  else openPicker(pickerBack.value);
}

function onIntroDone() {
  screen.value = introFrom.value === 'settings' ? 'settings' : 'home';
}

function openIntroFromSettings() {
  introFrom.value = 'settings';
  screen.value = 'intro';
}

/** Hồ sơ đang chơi vừa bị xoá (store đã chọn sẵn hồ sơ còn lại nếu chỉ còn một). */
function onProfileDeleted() {
  if (progress.profiles.length === 0) openForm(undefined, false);
  else if (progress.activeProfileId === null) openPicker(false);
  else screen.value = 'home';
}

/** Ghi đảo vừa chơi của hồ sơ (nhiệm vụ ưu tiên đảo gần nhất, CC-13). */
function rememberSubject(s: Subject) {
  subject.value = s;
  if (progress.activeProfileId !== null) void setLastSubject(s);
}

/** Đảo của cảnh kết đảo đang phát (màn `islandEnd`). */
const islandEndOf = ref<Subject>('en');

/**
 * Đảo có cảnh kết đảo chờ phát: lượt vừa xong là lần thắng đầu màn trùm của vùng cuối (`islandEndDue`, tính ở `complete`
 * trước khi ghi). Phát khi bé rời màn trò, dù rời bằng nút nào (`exitGame`, "Màn tiếp"); "Chơi lại" ở bảng kết quả của màn
 * trùm vẫn giữ cảnh chờ, vì lần thắng sau không còn là lần đầu nên cảnh sẽ mất nếu bỏ ở đây.
 */
const islandEndPending = ref<Subject | null>(null);

/**
 * Cảnh kết đảo "Bóng Quên làm bạn" (phase-2 P2-Q20, design §5.4): mở khi rời màn trùm vừa thắng lần đầu
 * (`islandEndPending`). Xong / Bỏ qua thì về đảo đó (`closeIslandEnd`).
 */
function openIslandEnd(s: Subject) {
  islandEndOf.value = s;
  screen.value = 'islandEnd';
}

/** Có cảnh kết đảo chờ thì mở (thay cho màn định sang) và trả `true`; không thì `false`. */
function playPendingIslandEnd(): boolean {
  const s = islandEndPending.value;
  if (s === null) return false;
  islandEndPending.value = null;
  // Xong cảnh về đảo thì focus nút màn trùm vừa chơi, như về đảo thẳng từ bảng kết quả
  focusLevelId.value = level.value.id;
  openIslandEnd(s);
  return true;
}

/**
 * Xong / Bỏ qua cảnh kết đảo: lượt vừa cho đồ mới (đồ màn trùm `source: 'boss'`) thì sang màn nhận đồ; không thì về đảo đó
 * (giữ `focusLevelId` của màn trùm vừa chơi), rồi mới hiện hộp nhắc Safari đang chờ (không che cảnh, không cắt lời thoại).
 */
function closeIslandEnd() {
  rememberSubject(islandEndOf.value);
  if (decorPending.value.length > 0) {
    openDecorReward();
    return;
  }
  screen.value = 'island';
  showSafariIfDue();
}

function openIsland(s: Subject) {
  rememberSubject(s);
  focusLevelId.value = undefined;
  screen.value = 'island';
}

/** Hiện lớp nghỉ và để Tomo đọc lời nghỉ; cổng phụ huynh chỉ mở khi bấm "Nhờ bố mẹ" (và không đọc đè lên lời này). */
function showRest(next: (() => void) | null) {
  pendingStart = next;
  lock.value = 'rest';
  void speaker.say([viSegment(phrases.playRest)]);
}

function start(s: Subject, next: Level, kind: PlayMode) {
  // Mầm đã hết giờ hôm nay (CC-27): vào màn, Chơi tự do hay ôn tập đều phải qua cổng phụ huynh trước.
  if (playLocked()) {
    showRest(() => start(s, next, kind));
    return;
  }
  // Bài Luyện gõ không thuộc đảo nào: không đổi đảo vừa chơi (nhiệm vụ ưu tiên đảo gần nhất, CC-13)
  if (next.game !== 'typing') rememberSubject(s);
  level.value = next;
  mode.value = kind;
  writing.value = false;
  mainResult.value = null;
  islandEndPending.value = null;
  // Lượt mới: kết quả cũ không còn là của lượt đang chơi (về đảo giữa chừng thì màn chưa tính xong).
  lastResult.value = null;
  decorPending.value = [];
  energyNote.value = null;
  playingLamps.value = kind === 'level' && energyOn.value && energyLevel(next.id);
  round.value++;
  screen.value = 'game';
}

/** Chơi một màn trên bản đồ (bấm nút màn, nhiệm vụ hôm nay, "Màn tiếp"). */
function playLevel(levelId: string) {
  const found = findPlayableLevel(levelId);
  // Trò chưa có màn chơi (trò chữ cái trước alphabet việc 4) thì không mở, kể cả ở bản xem trước. Màn đảo cờ chưa mở ở đây
  // (trò cờ, bản đồ đảo cờ: spec `chess` việc 7, 8)
  if (!found || isBoardRegion(found.region) || !games.some((g) => g.kind === found.level.game)) return;
  // Hạt chỉ chơi màn chữ cái (AB-2): mã màn khác (lối tắt, nhiệm vụ cũ) thì ở lại góc chữ cái
  if (hatCorner.value && !isAlphabetGame(found.level.game)) return;
  // Cây hết Đèn Năng Lượng: màn chưa xong tạm khoá, Tomo nhắc ôn để nạp đầy (nhiệm vụ hôm nay, "Màn tiếp", màn trùm)
  if (energyBlocks(levelId)) {
    void speaker.say([viSegment(phrases.energyEmptyTap)]);
    return;
  }
  start(found.region.subject, found.level, 'level');
}

/** Mở góc Luyện Gõ từ trang chủ (phase-2 design §2.1); Hạt không gõ (AB-2). */
function openTyping() {
  if (settings.ageGroup !== 'hat') screen.value = 'typing';
}

/**
 * Chơi một bài Luyện gõ: dùng lại màn `'game'` với `Level` dựng từ bài (phase-2 design §2.1), nên có cổng hết giờ, đếm phút
 * chơi, bảng kết quả, ghi sao như màn thường. Mã lạ hoặc hồ sơ Hạt thì không mở.
 */
function playTyping(lessonId: string) {
  const info = typingStates(activeDoc.value ?? { levels: {} }).find((s) => s.lesson.id === lessonId);
  if (settings.ageGroup === 'hat' || !info || info.state === 'locked') return;
  start(subject.value, { id: lessonId, game: 'typing' }, 'level');
}

/**
 * Thử thách tốc độ của Cây (phase-2 design §2.5): màn `'game'` như bài gõ (cổng hết giờ, đếm phút chơi), lượt không sao
 * nên không có "Màn tiếp". Nhóm khác hoặc chưa học phím nào thì không mở.
 */
function playTypingSpeed() {
  if (settings.ageGroup !== 'cay' || learnedTypingKeys(activeDoc.value ?? { levels: {} }).length === 0) return;
  start(subject.value, { id: TYPING_SPEED_ID, game: 'typing' }, 'free');
}

/**
 * Chơi tự do một trò của đảo `s` với từ của các màn đã mở (CC-22): từ bản đồ đảo, hoặc việc "Chơi tự do" của nhiệm vụ hôm
 * nay (learning-loop design §4.5, đảo ghi trong việc), ưu tiên từ lâu chưa gặp (engagement Yêu cầu 2.2). Trò khoá
 * (CC-24), trò bản này chưa có (nhiệm vụ từ bản app mới hơn) hoặc Hạt ở góc chữ cái (AB-2) thì không mở.
 */
function playFreeIn(s: Subject, kind: GameKind) {
  if (hatCorner.value || !games.some((g) => g.kind === kind)) return;
  const content = freePlayContent(s, kind, openLevelIds(islandStates(s)));
  const doc = activeDoc.value;
  // `freshFreePlay` giữ mã lượt `<đảo>-<trò>-free`, nên việc "Chơi tự do" của nhiệm vụ vẫn khớp
  if (content) start(s, doc ? freshFreePlay(content, doc, Math.random) : content, 'free');
}

/** Chơi tự do ở đảo đang xem; trò khoá thì đảo không phát sự kiện này. */
function playFree(kind: GameKind) {
  playFreeIn(subject.value, kind);
}

/** Thử thách tuần (engagement Yêu cầu 2.3): lượt như Chơi tự do (không "Màn tiếp"), mã `theme-<thứ Hai>` thưởng một lần. */
function playTheme(s: Subject, next: Level) {
  subject.value = s;
  start(s, next, 'free');
}

/** Chơi phần `part` (đếm từ 0) của lượt ôn, mã `review-<ngày>-<lượt>-<phần>` (design §4.3). */
function playPart(plan: ReviewPlan, part: number, dueBefore: number) {
  review.value = { plan, part, dueBefore };
  start(plan.subject, partLevel(plan, part), 'review');
}

/** Sang phần 2: Tomo nói phần sau làm gì rồi mới mở trò (trò mới đọc lời giới thiệu ngay khi mở, sẽ cắt lời này). */
async function goNextPart(plan: ReviewPlan, part: number, dueBefore: number) {
  const heard = await readLabel(() => speaker.say([viSegment(phrases.reviewNextPart)]), NEXT_PART_MAX_MS);
  // Bé đã rời bảng kết quả (về đảo) hoặc bấm nút biết nói khác trong lúc đọc: không mở phần sau
  if (heard && screen.value === 'game') playPart(plan, part, dueBefore);
}

/**
 * Bắt đầu bài Thử vượt của vùng `regionId` ở đảo đang xem (nút trên bản đồ, chỉ hiện khi được thử): 3 phần × 4 từ, không
 * Đèn Pin (EN-Q22 (a)), không sao, không Hạt Sáng; ghi một lần khi xong phần cuối.
 */
function playSkip(regionId: string) {
  // Kiểm lại lúc mở (nút trên bản đồ có thể đã cũ sau lời giới thiệu): đúng vùng được thử hôm nay, đúng nhóm tuổi
  const region = islandSkip(subject.value);
  const doc = activeDoc.value;
  if (region?.id !== regionId || !doc) return;
  const parts = skipPlan(region, subject.value, doc.profileId, dayKey(now()));
  skipRun.value = { regionId, parts, part: 0, results: [], recorded: false };
  // Lượt của hôm nay tính từ lúc bắt đầu (chốt 2026-12-15): thoát giữa bài không được làm lại cùng đề
  markSkipTry(regionId);
  playSkipPart(0);
}

function playSkipPart(part: number) {
  const run = skipRun.value!;
  skipRun.value = { ...run, part };
  hintsOff.value = true;
  start(subject.value, run.parts[part]!, 'skip');
}

/** Xong một phần của bài Thử vượt: giữ kết quả đầu tiên của phần; xong phần cuối thì ghi bài (một lần) rồi mới hiện bảng. */
async function finishSkipPart(result: LevelResult) {
  const run = skipRun.value!;
  const playing = round.value;
  const results = [...run.results];
  results[run.part] ??= result;
  skipRun.value = { ...run, results };
  if (run.part + 1 === run.parts.length && !run.recorded) {
    const answers: SkipAnswers = {
      asked: run.parts.flatMap((l) => l.items ?? []),
      firstTry: results.flatMap((r) => r?.firstTry ?? []),
      wrong: results.flatMap((r) => [...(r?.wrong ?? []), ...(r?.hinted ?? [])]),
    };
    skipRun.value = { ...skipRun.value, recorded: true };
    skipScoreShown.value = skipScore(answers);
    await recordSkipResult(run.regionId, answers);
  }
  if (round.value !== playing || screen.value !== 'game') return;
  lastResult.value = result;
}

function openSkipResult() {
  screen.value = 'skipResult';
}

/** Bắt đầu một lượt ôn; không có thẻ để ôn thì Tomo báo (SR-Q2). */
function beginReview(plan: ReviewPlan) {
  if (plan.parts.length === 0) {
    void speaker.say([viSegment(phrases.reviewNone)]);
    return;
  }
  playPart(plan, 0, dueToday());
}

/** Task ôn của nhiệm vụ hôm nay (CC-13): các thẻ của task thuộc một đảo; trò tính lúc bấm Chơi (design §4.5). */
function playReview(itemIds: string[], day: string) {
  const s = reviewSubject(itemIds) ?? progress.lastSubject ?? subject.value;
  beginReview(reviewPlan(s, { itemIds, day }));
}

/** Nút "Ôn" trên bản đồ đảo (SR-Q2): thẻ đến hạn của đảo đang xem. */
function playIslandReview() {
  beginReview(reviewPlan(subject.value));
}

/** Lời khen ôn hết thẻ đang chờ trò đọc xong lời kết quả (không cắt lời đó). */
const praisePending = ref(false);

/** Lượt ôn vừa xong phần cuối và đã làm hết thẻ đến hạn hôm nay: Tomo khen, một lần mỗi ngày mỗi hồ sơ (Yêu cầu 5.3). */
function praiseReviewDone() {
  const r = review.value!;
  const doc = activeDoc.value;
  if (!doc || reviewMidPart.value || r.dueBefore === 0 || dueToday() > 0) return;
  const key = `${doc.profileId}|${dayKey(now())}`;
  if (reviewPraised.has(key)) return;
  reviewPraised.add(key);
  praisePending.value = true;
}

watch(
  [praisePending, speaker.speaking, screen],
  ([pending, speaking, s]) => {
    if (!pending) return;
    // Rời màn trò trước khi kịp khen: bỏ lời khen (bảng kết quả đã đóng)
    if (s === 'game' && speaking) return;
    praisePending.value = false;
    if (s === 'game') void speaker.say([viSegment(phrases.reviewAllDone)]);
  },
  { flush: 'post' },
);

/** Lượt xong hẳn: ghi tiến độ rồi mới cho bảng kết quả hiện "Màn tiếp" (Yêu cầu 5.3). */
async function complete(result: LevelResult) {
  const id = level.value.id;
  const playing = round.value;
  const final: LevelResult = { ...result, levelId: id };
  const before = activeDoc.value ? new Set(ownedDecor(activeDoc.value)) : null;
  const lampsBefore = lampsNow(activeDoc.value?.energy, now());
  // Xét trên gói trước khi ghi (lần thắng đầu). Đặt trước khi chờ ghi: bảng kết quả màn trùm hiện ngay, bé có thể về đảo
  // trong lúc đang ghi. Thắng lại sau "Chơi lại" thì không còn là lần đầu nhưng cảnh của lần trước vẫn chờ.
  // Cảnh kết đảo cờ chưa có (spec `chess` việc 8.2): chỉ phát cho đảo bộ từ
  const endIsland = islandEndDue(id, activeDoc.value);
  islandEndPending.value = (isSubject(endIsland) ? endIsland : null) ?? islandEndPending.value;
  await recordLevelResult(final);
  const lampsAfter = lampsNow(activeDoc.value?.energy, now());
  levelDone();
  const fresh = freshDecor(before);
  // Bé đã sang lượt khác trong lúc ghi (kể cả vào lại đúng màn đó): không gắn kết quả cũ vào lượt mới.
  if (round.value !== playing || screen.value !== 'game') return;
  lastResult.value = final;
  energyNote.value = energyOn.value ? energyChange(id, lampsBefore, lampsAfter) : null;
  decorPending.value = [...decorPending.value, ...fresh.filter((i) => !decorPending.value.includes(i))];
  if (mode.value === 'review') praiseReviewDone();
  if (shouldShowSafariPrompt(activeDoc.value, progress.safariSaveShown)) safariPending = true;
}

function onFinish(result: LevelResult) {
  // "Chơi lại" trên bảng kết quả chơi lại trong trò (không qua `start`): bỏ lời báo đèn của lượt trước
  energyNote.value = null;
  if (mode.value === 'skip') {
    void finishSkipPart(result);
    return;
  }
  if (writing.value && mainResult.value) {
    // Sao của màn là sao trò chính; Viết Lại Từ không trừ sao, chỉ ghi thêm từ còn sai. Dùng Đèn Pin thì tối đa 2 sao.
    const usedHint = mainResult.value.usedHint || result.usedHint;
    void complete({
      ...mainResult.value,
      stars: capForHint(mainResult.value.stars, usedHint),
      wrong: [...new Set([...mainResult.value.wrong, ...result.wrong])],
      usedHint,
    });
    return;
  }
  // Chơi tự do không nối Viết Lại Từ (CC-28): ghi ngay ngày học và kết quả từng từ, rời từ bảng kết quả cũng không mất.
  if (mode.value !== 'free' && level.value.newWords?.length) {
    mainResult.value = result;
    return;
  }
  void complete(result);
}

/** Màn để về khi rời màn trò: bài Luyện gõ về góc Luyện Gõ, trò khác về đảo. */
function gameExitScreen(): 'typing' | 'island' {
  return level.value.game === 'typing' ? 'typing' : 'island';
}

function exitGame() {
  // Rời sau khi xong phần cuối của bài Thử vượt (đã ghi hoặc đang lưu): vẫn xem kết quả trước khi về đảo
  if (mode.value === 'skip' && skipRun.value?.recorded) {
    openSkipResult();
    return;
  }
  const to = gameExitScreen();
  focusLevelId.value = mode.value === 'level' && to === 'island' ? level.value.id : undefined;
  // Rời bài Luyện gõ (nút quay lại, bảng kết quả, Back của Android) thì về góc Luyện Gõ, không về đảo. Lượt vừa cho đồ mới
  // thì qua màn nhận đồ trước (phase-2 design §7.2), "Để sau" mới về đảo.
  if (decorPending.value.length > 0 && to === 'island') {
    // Hộp nhắc Safari (nếu đến hạn) chờ tới khi rời màn nhận đồ, không che màn đó
    openDecorReward();
    return;
  }
  screen.value = to;
  // Cảnh kết đảo phát trước; hộp nhắc Safari chờ tới khi xong cảnh
  if (!playPendingIslandEnd()) showSafariIfDue();
}

/** Hộp nhắc Safari đang chờ (đủ điều kiện ở bảng kết quả): hiện khi đã về đảo. */
function showSafariIfDue() {
  if (safariPending) {
    safariPending = false;
    safariPrompt.value = true;
  }
}

// ---- Nhà của Tomo (phase-2 design §7) --------------------------------------------------------------------------------

/**
 * Đồ vừa có nhờ lượt này: so `ownedDecor` trước / sau khi ghi (không dùng `regionState`, vốn tính cả màn trùm; 19.1). Hạt
 * không có Nhà (P2-Q24). Mầm không có quảng cáo nên nhận luôn đồ thưởng của vùng vừa xong (D-1), ghi ngay vào gói.
 */
function freshDecor(before: Set<string> | null): DecorItem[] {
  const doc = activeDoc.value;
  if (!before || !doc || settings.ageGroup === 'hat') return [];
  const fresh = ownedDecor(doc).filter((id) => !before.has(id));
  if (settings.ageGroup === 'mam') {
    const done = decorFile.items
      .filter((i): i is RegionDecorItem => i.source === 'region' && fresh.includes(i.id))
      .map((i) => i.regionId);
    const bonus = regionBonusDue(doc, done);
    void grantActiveBonusDecor(bonus);
    fresh.push(...bonus);
  }
  // Đồ của tuần đến cùng rương tuần: hộp mở rương ở trang chủ báo (learning-loop design §5.4), màn nhận đồ không báo lại
  return decorFile.items.filter((i) => fresh.includes(i.id) && i.source !== WEEK_DECOR_SOURCE);
}

/** Mở màn nhận đồ với đồ đang chờ; "Để sau" / Back về đảo, cuộn tới màn vừa chơi. */
function openDecorReward() {
  // Lần thắng đầu màn trùm vùng cuối cũng cho đồ màn trùm: cảnh kết đảo trước, xong cảnh mới nhận đồ (đề xuất, kịch bản 12.2
  // P2-E1 (f)). Đi qua đây cả "Nhận đồ mới" của bảng kết quả lẫn rời màn trò (`exitGame`).
  if (playPendingIslandEnd()) return;
  focusLevelId.value = mode.value === 'level' ? level.value.id : undefined;
  decorShown.value = decorPending.value;
  decorPending.value = [];
  screen.value = 'decorReward';
}

/** "Để sau" / Back của màn nhận đồ: về đảo, cuộn tới màn vừa chơi; hộp nhắc Safari đang chờ thì hiện lúc này. */
function leaveDecorReward() {
  screen.value = 'island';
  showSafariIfDue();
}

/**
 * Đồ thưởng mời nhân đôi ở màn nhận đồ (việc 19.3, design §7.3): đồ `bonus` còn thiếu của vùng **vừa xong** (đồ `region` đang
 * hiện), vùng đầu tiên nếu có nhiều. Trẻ nhỏ không có (Mầm đã nhận luôn theo D-1, không mời để không nhận hai lần); nhóm khác
 * thì bộ luật quyết có mời hay không. **Đề xuất, chờ chủ sản phẩm** (`docs/game-design.md` 12.2, P2-D2 (b)): chỉ mời ở màn
 * nhận đồ ngay sau khi xong vùng; "Thôi" thì không mời lại ở lần sau.
 */
const decorBonusOffer = computed<DecorItem[]>(() => {
  const doc = activeDoc.value;
  if (!doc || isLittle(settings.ageGroup)) return [];
  const shown = new Set(decorShown.value.map((i) => i.id));
  const owned = new Set(ownedDecor(doc));
  for (const item of decorShown.value) {
    if (item.source !== 'region') continue;
    const due = regionDecor(item.regionId).filter((i) => i.source === 'bonus' && !owned.has(i.id) && !shown.has(i.id));
    if (due.length > 0) return due;
  }
  return [];
});

/** Nhận được đồ nhân đôi (quảng cáo / người đã mua): hiện thêm đồ ở màn nhận đồ. Đồ đã ghi vào gói ở `ads/rewards.ts`. */
function decorDoubled(items: DecorItem[]) {
  decorShown.value = [...decorShown.value, ...items];
}

/** Lời mời màn trùm ở màn nhận đồ (§5.3): vùng vừa xong có màn trùm chơi được mà chưa thắng. */
const decorBoss = computed(() => {
  for (const item of decorShown.value) {
    if (item.source !== 'region') continue;
    const id = `${item.regionId}-l7`;
    const found = findPlayableLevel(id);
    if (found && games.some((g) => g.kind === found.level.game) && activeDoc.value?.levels[id] === undefined) return id;
  }
  return null;
});

/**
 * **Đề xuất, chờ chủ sản phẩm quyết** (`docs/game-design.md` 12.2, P2-D1 (a)): Mầm đã xong vùng trước khi có Nhà nhận bù đồ
 * thưởng khi mở Nhà. Chỉ thêm đồ, nhưng đã đồng bộ thì không thu lại được (`decor.bonus` gộp bằng hợp): chủ sản phẩm không
 * đồng ý thì đặt `false` trước khi phát hành.
 */
const RETRO_LITTLE_BONUS = true;

/** Mở Nhà của Tomo (trang chủ, "Bày ngay"); Hạt không có Nhà (P2-Q24). */
function openHouse(slot?: string) {
  if (settings.ageGroup === 'hat') return;
  if (RETRO_LITTLE_BONUS && settings.ageGroup === 'mam' && activeDoc.value)
    void grantActiveBonusDecor(regionBonusDue(activeDoc.value));
  houseSlot.value = slot;
  screen.value = 'house';
}

defineExpose({ lastResult, nextStep, gameLevel, mode, countsForAds, openIslandEnd });

/** Màn nền cho bộ luật quảng cáo (spec mvp-ads); bảng kết quả, lời mời thưởng, cổng phụ huynh chồng lớp riêng. */
const AD_SCREEN: Record<Screen, AdScreen> = {
  home: 'home',
  // Quảng cáo vẫn bị từ chối vì tuổi (Hạt)
  abc: 'home',
  island: 'island-map',
  // Góc Luyện Gõ theo luật bản đồ (A-5): Cây có banner, trẻ nhỏ không có; trong bài là 'playing'
  typing: 'island-map',
  game: 'playing',
  settings: 'settings',
  picker: 'home',
  profileForm: 'settings',
  intro: 'home',
  credits: 'settings',
  // Màn Tài khoản là của người lớn: không quảng cáo (như Cài đặt)
  account: 'parent',
  // Màn mua: không quảng cáo
  buy: 'parent',
  // Góc phụ huynh: của người lớn, không quảng cáo (phase-2 design §8.1)
  parent: 'parent',
  // Cảnh kết đảo như cảnh mở đầu
  islandEnd: 'home',
  // Nhà của Tomo: không quảng cáo (đề xuất, như trang chủ: bộ luật không cho vị trí nào ở 'home')
  house: 'home',
  // Màn nhận đồ: chỗ mời nhân đôi đồ (`doubleDecor`, việc 19.3); bản thân màn không có banner
  decorReward: 'region-reward',
  // Kết quả bài Thử vượt: không quảng cáo (bộ luật không cho vị trí nào ở 'home')
  skipResult: 'home',
  // Bảng tuần: không quảng cáo (như trang chủ)
  weekBoard: 'home',
};
watch(screen, (s) => (adActivity.base = AD_SCREEN[s]), { immediate: true });
// Đèn Pin chỉ tắt trong lúc làm bài Thử vượt: rời màn trò (về đảo, xem kết quả, mở Cài đặt…) là bật lại
watch(screen, (s) => {
  if (s !== 'game') hintsOff.value = false;
});

// Thời gian chơi (CC-18) chỉ đếm khi đang ở màn trò.
watch(
  screen,
  (s) => {
    if (s === 'game') startPlayTime();
    else {
      stopPlayTime();
      lock.value = null;
      pendingStart = null;
    }
  },
  { immediate: true },
);

// Nhắc nghỉ (Chồi) do `playTime` đọc sẵn; Mầm hết giờ giữa lượt thì dừng trò dưới lớp nghỉ, qua cổng mới chơi tiếp.
const stopLimit = onPlayLimit((kind) => {
  if (kind === 'gate' && screen.value === 'game') showRest(null);
});

/** Nút phụ của lớp nghỉ: đang trong trò thì về đảo (trò vẫn khoá), ở ngoài thì chỉ đóng lớp nghỉ. */
function onRestLeave() {
  if (screen.value === 'game') exitGame();
  else closeLock();
}

function closeLock() {
  lock.value = null;
  pendingStart = null;
}

function onGatePass() {
  const next = pendingStart;
  closeLock();
  grantExtraTime();
  next?.();
}

/** "Thôi" chỉ đóng cổng (CC-27): giữa lượt chơi thì về lớp nghỉ (trò vẫn dừng), ở ngoài thì ở lại màn đang xem. */
function onGateCancel() {
  if (screen.value === 'game') lock.value = 'rest';
  else closeLock();
}

/**
 * Đang ở giữa một lượt chơi: chưa có kết quả, và không đứng ở bảng kết quả của trò chính (chờ bấm "Tiếp: Viết Lại Từ").
 * Thoát giữa chừng thì mất ván.
 */
const inRound = () =>
  screen.value === 'game' && lastResult.value === null && !(mainResult.value !== null && !writing.value);

/** Phần tử có focus (ô gõ Mưa Chữ) lúc App giữ trò: đóng hộp thì trả focus về đó để gõ tiếp ngay. */
let heldFocus: HTMLElement | null = null;

// "Thoát ván này?" / "Chơi tiếp" giữ trò đứng yên (Mưa Chữ, Hứng Sao đọc `gamePaused`)
watch(
  lock,
  (l) => {
    const holding = l === 'quit' || l === 'resume';
    if (holding && !heldFocus)
      heldFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    holdGame(holding);
  },
  { immediate: true },
);

/** Hộp thoại riêng của màn đang mở (vd. cổng phụ huynh trong Cài đặt): `role="dialog"` có `aria-modal`. */
const screenDialog = () => document.querySelector<HTMLElement>('.screens [role="dialog"][aria-modal="true"]');

/** App / tab ẩn: dừng đọc; giữa ván của trò chạy theo thời gian thì dừng trò. Hiện lại: Tomo nhắc bấm "Chơi tiếp". */
function onVisibility(visible: boolean) {
  if (!visible) {
    speaker.stop();
    const kind = writing.value ? 'write' : game.value;
    // Thử thách tốc độ của Luyện gõ cũng chạy theo giờ (60 giây, phase-2 design §2.5)
    const timed = TIMED_GAMES.includes(kind) || level.value.id === TYPING_SPEED_ID;
    if (inRound() && lock.value === null && timed) lock.value = 'resume';
    return;
  }
  if (lock.value === 'resume') void speaker.say([viSegment(phrases.resumeAsk)]);
}

/** Đóng hộp thoại đang mở, như nút huỷ / Esc của chính hộp thoại đó. */
function closeDialog() {
  if (settingsGate.value) {
    parentGateNext.value = null;
    return;
  }
  const own = screenDialog();
  if (lock.value === null && !safariPrompt.value && own) {
    // Hộp thoại của màn tự đóng khi nhấn Esc (như ParentGate)
    own.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return;
  }
  if (safariPrompt.value) void closeSafariPrompt();
  else if (lock.value === 'rest') onRestLeave();
  else if (lock.value === 'gate') onGateCancel();
  else closeLock();
}

/** Nút Back của Android (CC-11, `native/backButton.ts`); `false` = thoát app. */
function onBack(): boolean {
  const hasScreenBack =
    (screen.value === 'picker' && pickerBack.value) ||
    (screen.value === 'profileForm' && formCancelable.value) ||
    (screen.value === 'intro' && introFrom.value === 'settings') ||
    screen.value === 'credits' ||
    // Màn Tài khoản, màn mua luôn có nút quay lại (về màn đã mở nó)
    screen.value === 'account' ||
    screen.value === 'buy' ||
    screen.value === 'parent' ||
    // Cảnh kết đảo luôn có nút Bỏ qua
    screen.value === 'islandEnd' ||
    // Màn nhận đồ luôn có nút "Để sau"
    screen.value === 'decorReward' ||
    // Kết quả bài Thử vượt luôn có nút "Bản đồ"
    screen.value === 'skipResult';
  const next = backAction({
    screen: screen.value,
    dialogOpen: lock.value !== null || safariPrompt.value || settingsGate.value || screenDialog() !== null,
    inGame: inRound(),
    hasScreenBack,
  });
  switch (next.action) {
    case 'exit-app':
      return false;
    case 'close-dialog':
      closeDialog();
      break;
    case 'confirm-quit-game':
      speaker.stop();
      lock.value = 'quit';
      break;
    case 'go':
      if (next.to === 'island') exitGame();
      else screen.value = 'home';
      break;
    case 'screen-back':
      if (screen.value === 'picker') screen.value = 'home';
      else if (screen.value === 'profileForm') onFormCancel();
      else if (screen.value === 'credits') screen.value = 'settings';
      else if (screen.value === 'account') closeAccount();
      else if (screen.value === 'buy') closeBuy();
      else if (screen.value === 'parent') screen.value = 'settings';
      else if (screen.value === 'islandEnd') closeIslandEnd();
      else if (screen.value === 'decorReward') leaveDecorReward();
      else if (screen.value === 'skipResult') screen.value = 'island';
      else onIntroDone();
      break;
  }
  return true;
}

function quitRound() {
  closeLock();
  exitGame();
}

const stopLifecycle = [onAppVisibility(onVisibility), watchDocumentVisibility(), setBackHandler(onBack)];

// Lời báo lưu (Yêu cầu 8.3, 9.5): Tomo đọc một lần khi trạng thái bật lên; dải báo ở đầu trang còn hiện tới khi hết.
const saveNotice = computed(() => {
  if (progress.storeOff) return phrases.saveOff;
  if (progress.quotaError) return phrases.saveQuota;
  if (progress.unsaved) return phrases.saveRetry;
  if (progress.readOnly) return phrases.saveReadOnly;
  return '';
});
watch(saveNotice, (text) => {
  if (text) void speaker.say([viSegment(text)]);
});

// Đổi màn thì đưa focus về tiêu đề màn mới, để người dùng bàn phím / trình đọc màn hình không bị lạc.
// Màn trò chơi tải lazy: chờ chunk tải xong (lần đầu mở trò) rồi mới tìm tiêu đề.
watch(
  // Lượt mới / qua cổng phụ huynh: focus về tiêu đề màn (lớp nghỉ thì về nút "Nhờ bố mẹ").
  [screen, view, round, lock],
  async (_now, before) => {
    const resumed = heldFocus;
    if (lock.value === null) heldFocus = null;
    // Đóng "Thoát ván này?" / "Chơi tiếp" mà vẫn ở lượt đó: trả focus về chỗ cũ (ô gõ), không về tiêu đề
    if (lock.value === null && (before[3] === 'quit' || before[3] === 'resume') && resumed?.isConnected) {
      resumed.focus();
      return;
    }
    if (lock.value === 'rest') {
      restAsk.value?.focus();
      return;
    }
    if (lock.value || safariPrompt.value) return;
    if (screen.value === 'game') {
      await gameInfo(writing.value ? 'write' : game.value).load();
      // Màn lazy tự gắn sau vài lượt microtask khi chunk về; chờ hết lượt đó (một macrotask) rồi mới tìm tiêu đề.
      await new Promise((resolve) => setTimeout(resolve));
    }
    await nextTick();
    focusHeading();
  },
  { flush: 'post' },
);

function focusHeading(): void {
  // Lớp phủ kết quả đang mở (vd. vừa đóng cổng phụ huynh / lớp nghỉ): focus về lớp phủ, không về tiêu đề bị che bên dưới
  const result = document.querySelector<HTMLElement>('[data-testid="result"]');
  if (result) result.focus();
  else document.querySelector<HTMLElement>('main h1, main h2, .match h2, .rain h2, .game-view h2')?.focus();
}

/** Đóng hộp nhắc Safari (mở khi vừa về đảo): focus về màn vừa chơi trên bản đồ, không có thì về tiêu đề đảo. */
async function closeSafariPrompt() {
  safariPrompt.value = false;
  await nextTick();
  const played = focusLevelId.value && document.querySelector<HTMLElement>(`[data-level-id="${focusLevelId.value}"]`);
  if (played) played.focus();
  else focusHeading();
}

onMounted(() => {
  // Màn đầu tiên đã dựng (kể cả màn chọn hồ sơ) và không component nào lỗi khi dựng: lần khởi động này không lỗi, xoá cờ quay
  // lui gói nội dung (2026-12-17); có lỗi thì giữ cờ (`trackRenderErrors`)
  void nextTick(onFirstScreenShown);
  void loadManifest();
  if (progress.ready) void initAccount();
  // Quảng cáo khởi tạo sau khi màn đầu đã hiện, không chặn việc chơi (tầng 1 tắt thì không làm gì). Nạp quyền đã mua trên máy
  // trước (mvp-purchases), để người đã mua không thấy quảng cáo lóe lên.
  void initEntitlement().then(() => adService.init());
});
onBeforeUnmount(() => {
  stopLifecycle.forEach((stop) => stop());
  holdGame(false);
  stopLimit();
  stopPlayTime();
  stopAccount();
  stopEntitlement();
});
</script>

<template>
  <div v-if="updateReady" class="update" role="status" data-testid="update-banner">
    Đã có bản mới của game.
    <button type="button" class="primary" @click="reloadToUpdate">Tải lại</button>
  </div>
  <TomoBubble v-if="saveNotice" class="save-notice" role="status" data-testid="save-notice" :text="saveNotice" />
  <TomoBubble
    v-if="syncNotice && screen !== 'account'"
    tag="div"
    class="save-notice"
    role="status"
    data-testid="sync-notice"
  >
    {{ syncNotice }}
    <UiButton variant="primary" data-testid="sync-notice-open" @click="openAccountFromNotice">Mở Tài khoản</UiButton>
  </TomoBubble>
  <component :is="DraftBadge" v-if="DraftBadge && screen === 'game' && playingDraft" banner />
  <!-- Lớp nghỉ / cổng phụ huynh / hộp nhắc Safari đang mở: màn bên dưới vẫn gắn (giữ lượt chơi) nhưng không bấm, không focus được. -->
  <div class="screens" :inert="lock !== null || safariPrompt || settingsGate || undefined">
    <ProfileFormView
      v-if="screen === 'profileForm'"
      :key="formProfileId ?? 'new'"
      :profile-id="formProfileId"
      :cancelable="formCancelable"
      @done="onFormDone"
      @cancel="onFormCancel"
    />
    <ProfilePickerView
      v-else-if="screen === 'picker'"
      :show-back="pickerBack"
      @pick="enterProfile"
      @add="openForm(undefined, true)"
      @back="screen = 'home'"
    />
    <IntroView v-else-if="screen === 'intro'" @done="onIntroDone" />
    <IslandEndView v-else-if="screen === 'islandEnd'" :subject="islandEndOf" @done="closeIslandEnd" />
    <HomeView
      v-else-if="screen === 'home'"
      @open="openIsland"
      @settings="openSettings"
      @switch-profile="openPicker(true)"
      @play-level="playLevel"
      @play-review="playReview"
      @play-free="playFreeIn"
      @play-typing="playTyping"
      @typing="openTyping"
      @house="openHouse"
      @theme="playTheme"
      @week-board="screen = 'weekBoard'"
    />
    <AlphabetHomeView
      v-else-if="screen === 'abc'"
      @settings="openSettings"
      @switch-profile="openPicker(true)"
      @play-level="playLevel"
      @week-board="screen = 'weekBoard'"
    />
    <WeekBoardView v-else-if="screen === 'weekBoard'" @back="screen = 'home'" />
    <TypingHomeView
      v-else-if="screen === 'typing'"
      @play="playTyping"
      @speed="playTypingSpeed"
      @back="screen = 'home'"
    />
    <TomoHouseView
      v-else-if="screen === 'house'"
      :key="houseSlot ?? ''"
      :focus-slot="houseSlot"
      @back="screen = 'home'"
    />
    <DecorRewardView
      v-else-if="screen === 'decorReward'"
      :items="decorShown"
      :boss-level-id="decorBoss"
      :bonus-offer="decorBonusOffer"
      @place="openHouse"
      @boss="playLevel"
      @done="leaveDecorReward"
      @doubled="decorDoubled"
    />
    <IslandView
      v-else-if="screen === 'island'"
      :key="subject"
      :deck="deck"
      :focus-level-id="focusLevelId"
      @back="screen = 'home'"
      @play="playLevel"
      @free-play="playFree"
      @review="playIslandReview"
      @skip="playSkip"
    />
    <SkipResultView v-else-if="screen === 'skipResult'" :score="skipScoreShown" @done="screen = 'island'" />
    <component
      :is="view"
      v-else-if="screen === 'game'"
      :key="`${round}-${writing}`"
      class="game-view"
      :deck="deck"
      :level="gameLevel"
      :rounds="skipRounds"
      @finish="onFinish"
      @exit="exitGame"
    />
    <CreditsView v-else-if="screen === 'credits'" @back="screen = 'settings'" />
    <AccountView v-else-if="screen === 'account'" @done="closeAccount" />
    <BuyAdFree v-else-if="screen === 'buy'" @back="closeBuy" />
    <ParentCornerView
      v-else-if="screen === 'parent'"
      @back="screen = 'settings'"
      @buy="openAdFreeOffer"
      @account="openAccount({ reason: 'settings' })"
    />
    <SettingsView
      v-else
      :unlocked="parentUnlocked"
      @parent="openParentSettings"
      @back="screen = 'home'"
      @account="openAccount({ reason: 'settings' })"
      @buy="openAdFreeOffer"
      @edit-profile="progress.activeProfileId && openForm(progress.activeProfileId, true)"
      @intro="openIntroFromSettings"
      @credits="screen = 'credits'"
      @corner="screen = 'parent'"
      @deleted="onProfileDeleted"
    />
  </div>
  <div v-if="lock === 'rest'" class="backdrop">
    <section
      class="rest"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rest-title"
      data-testid="play-rest"
      @keydown.esc="onRestLeave"
    >
      <p class="moon" aria-hidden="true">🌙</p>
      <h2 id="rest-title" data-testid="play-rest-text">{{ phrases.playRest }}</h2>
      <div class="actions">
        <button ref="restAsk" type="button" class="primary" data-testid="rest-ask" @click="lock = 'gate'">
          👪 Nhờ bố mẹ
        </button>
        <button type="button" class="secondary" data-testid="rest-leave" @click="onRestLeave">
          {{ screen === 'game' ? '← Về đảo' : 'Thôi' }}
        </button>
      </div>
    </section>
  </div>
  <ParentGate v-else-if="lock === 'gate'" :ask="false" @pass="onGatePass" @cancel="onGateCancel" />
  <GameHoldDialog v-else-if="lock === 'quit' || lock === 'resume'" :kind="lock" @stay="closeLock" @quit="quitRound" />
  <SafariSavePrompt v-if="safariPrompt" @close="closeSafariPrompt" @account="safariToAccount" />
  <ParentGate v-if="settingsGate" @pass="onParentGatePass" @cancel="parentGateNext = null" />
</template>

<style scoped>
.update {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  margin: 0;
  padding: 8px 16px;
  background: var(--sun-soft);
}
/*
 * Ghép hai lớp: thắng `margin: 0` của TomoBubble (cùng độ ưu tiên một lớp). Nổi trên lớp phủ kết quả (z-index 15): lời báo
 * lưu thường hiện đúng lúc xong màn. Vẫn dưới các hộp thoại (20).
 */
.tomo-bubble.save-notice {
  position: relative;
  z-index: 16;
  max-width: 720px;
  margin: 0 auto;
  padding: var(--space-2) var(--space-4);
}
.screens {
  display: contents;
}
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  padding: 16px;
  background: var(--scrim);
}
.rest {
  width: min(420px, 100%);
  background: var(--paper);
  border-radius: 24px;
  padding: 20px;
  display: grid;
  gap: 12px;
  text-align: center;
  box-shadow: var(--e3);
}
.moon {
  margin: 0;
  font-size: 3rem;
}
.rest h2 {
  margin: 0;
  font-size: 1.3rem;
  line-height: 1.4;
}
.actions {
  display: flex;
  gap: 10px;
  justify-content: center;
  flex-wrap: wrap;
}
.secondary {
  font: inherit;
  font-weight: 700;
  min-height: 48px;
  padding: 12px 20px;
  border-radius: 16px;
  border: 2px solid var(--sea-200);
  background: var(--paper);
  cursor: pointer;
}
</style>
