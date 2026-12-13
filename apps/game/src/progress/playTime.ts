import { readonly, ref } from 'vue';
import { dayKey, emptyCounters, isLittle, phrases, viSegment, type AgeGroup, type DayKey } from '@study/content';
import { speaker } from '../audio';
import { parseSettings, type Settings } from '../settings';
import { now } from './clock';
import { activeDoc, grantPlayExtra, playExtraToday, progress, updateActiveDoc, type GameDoc } from './store';

/** Kết quả luật thời gian chơi (design §4.5): không gì / nhắc nghỉ (chơi tiếp được) / cần cổng phụ huynh. */
export type PlayLimit = 'none' | 'remind' | 'gate';

/**
 * Số phút mỗi ngày mặc định trước khi nhắc (Chồi) hoặc chặn bằng cổng phụ huynh (Hạt, Mầm); Cây không giới hạn (CC-18,
 * alphabet AB-Q10). Phụ huynh đặt khác cho từng hồ sơ thì theo `settings.playLimit` (`limitMinutes`, phase-2 P2-Q31).
 */
export const PLAY_LIMIT_MINUTES: Record<AgeGroup, number | null> = { hat: 15, mam: 20, choi: 30, cay: null };
/** Qua cổng phụ huynh thì trẻ nhỏ được chơi thêm bấy nhiêu phút: Hạt 15 cho khớp giới hạn của Hạt (chủ sản phẩm chốt
 * 2026-12-10), Mầm 20. Chồi / Cây không có cổng giờ chơi, giữ 20 cho đủ kiểu. */
export const EXTRA_MINUTES: Record<AgeGroup, number> = { hat: 15, mam: 20, choi: 20, cay: 20 };

const TICK_MS = 1000;
const SECONDS_PER_MINUTE = 60;

/**
 * Giới hạn phút mỗi ngày của hồ sơ (phase-2 P2-Q31, design §8.3): phụ huynh đặt (`playLimit`, `null` = không giới hạn / tắt
 * nhắc) hoặc mặc định theo nhóm khi chưa đặt. Giá trị đã được `parseSettings` kiểm theo nhóm.
 */
export function limitMinutes(profile: Pick<Settings, 'ageGroup' | 'playLimit'>): number | null {
  return profile.playLimit === undefined ? PLAY_LIMIT_MINUTES[profile.ageGroup] : profile.playLimit;
}

/** Số phút mở thêm mỗi lần qua cổng phụ huynh: phụ huynh chọn (`playExtra`) hoặc mặc định theo nhóm. */
export function extraMinutes(profile: Pick<Settings, 'ageGroup' | 'playExtra'>): number {
  return profile.playExtra ?? EXTRA_MINUTES[profile.ageGroup];
}

/**
 * Luật nhắc nghỉ (CC-18): trẻ nhỏ (Hạt, Mầm) tới giới hạn + phút đã mở thêm thì `gate`; nhóm lớn (Chồi, Cây khi phụ huynh
 * bật) tới giới hạn thì `remind`; giới hạn `null` thì không. `limit` thiếu = mặc định của nhóm.
 */
export function playLimit(
  ageGroup: AgeGroup,
  minutesToday: number,
  extraGranted = 0,
  limit: number | null = PLAY_LIMIT_MINUTES[ageGroup],
): PlayLimit {
  if (limit === null || minutesToday < limit + extraGranted) return 'none';
  return isLittle(ageGroup) ? 'gate' : 'remind';
}

/** Phút chơi trong ngày của hồ sơ, cộng mọi máy (mỗi máy chỉ tăng phần của mình). */
export function minutesOn(doc: GameDoc, day: DayKey): number {
  return Object.values(doc.byDevice).reduce((sum, counters) => sum + (counters.minutes[day] ?? 0), 0);
}

/** Gói mới đã cộng một phút chơi vào phần của máy này (hàm thuần). */
export function addPlayMinute(doc: GameDoc, deviceId: string, day: DayKey): GameDoc {
  const counters = doc.byDevice[deviceId] ?? emptyCounters();
  const minutes = { ...counters.minutes, [day]: (counters.minutes[day] ?? 0) + 1 };
  return { ...doc, byDevice: { ...doc.byDevice, [deviceId]: { ...counters, minutes } } };
}

/**
 * Cài đặt giờ chơi của hồ sơ đang chơi, đọc từ gói (không từ `settings` đang sửa, để luật theo đúng hồ sơ). Kiểm lại theo
 * nhóm tuổi trong hồ sơ: vừa đổi nhóm thì giá trị không hợp nhóm mới về mặc định (design §8.3).
 */
function limitsOf(doc: GameDoc): Settings {
  return parseSettings({ ...doc.settings, ageGroup: doc.profile.ageGroup });
}

/** Luật của hồ sơ `doc` hôm nay. */
function limitOn(doc: GameDoc, day: DayKey): PlayLimit {
  const profile = limitsOf(doc);
  return playLimit(profile.ageGroup, minutesOn(doc, day), playExtraToday(day), limitMinutes(profile));
}

type LimitListener = (kind: Exclude<PlayLimit, 'none'>) => void;

const state = {
  /** Đang ở màn chơi (App gọi `startPlayTime` / `stopPlayTime`). */
  active: false,
  /** Đang chờ cổng phụ huynh: không đếm. */
  gated: false,
  seconds: 0,
  timer: undefined as ReturnType<typeof setInterval> | undefined,
  listeners: new Set<LimitListener>(),
  /** Hồ sơ + ngày đã nhắc nghỉ trong phiên (Chồi nhắc một lần). */
  reminded: new Set<string>(),
};

const keyOf = (doc: GameDoc, day: DayKey) => `${doc.profileId}|${day}`;
const visible = () => document.visibilityState === 'visible';

function pause(): void {
  clearInterval(state.timer);
  state.timer = undefined;
}

function resume(): void {
  if (!state.active || state.gated || !visible() || state.timer !== undefined) return;
  state.timer = setInterval(tick, TICK_MS);
}

function onVisibility(): void {
  if (visible()) resume();
  else pause();
}

const paused = ref(false);
/**
 * Đang chờ cổng phụ huynh giữa lượt chơi (Mầm hết giờ): App phủ lớp nghỉ lên màn trò (trò vẫn gắn, `inert`, không bấm
 * được). Trò có vòng lặp thời gian (Mưa Chữ, Hứng Sao vẽ bằng Phaser) cần đọc cờ này để dừng rơi; trò bấm từng lượt thì
 * không cần.
 */
export const playPaused = readonly(paused);

function setGated(value: boolean): void {
  state.gated = value;
  paused.value = value;
}

function notify(kind: Exclude<PlayLimit, 'none'>): void {
  for (const listener of state.listeners) listener(kind);
}

/**
 * Xét luật với số phút hiện có; tới giới hạn thì báo cho App (mỗi lần chặn / mỗi ngày nhắc một lần). Nhắc nghỉ (Chồi, Cây) thì
 * Tomo đọc luôn ở đây; hết giờ (Mầm) thì App hiện lời nghỉ và tự đọc (CC-27), để lời đó không bị câu khác cắt ngang.
 */
function check(): PlayLimit {
  const doc = activeDoc.value;
  if (!doc) return 'none';
  const day = dayKey(now());
  const key = keyOf(doc, day);
  const limit = limitOn(doc, day);
  if (limit === 'gate' && !state.gated) {
    setGated(true);
    pause();
    notify('gate');
  } else if (limit === 'remind' && !state.reminded.has(key)) {
    state.reminded.add(key);
    void speaker.say([viSegment(phrases.playRemind)]);
    notify('remind');
  }
  return limit;
}

function tick(): void {
  if (!activeDoc.value) return;
  state.seconds += 1;
  if (state.seconds < SECONDS_PER_MINUTE) return;
  state.seconds = 0;
  const day = dayKey(now());
  // `updateActiveDoc` đổi gói trong bộ nhớ ngay (ghi DB chạy sau), nên xét luật được luôn.
  void updateActiveDoc((doc) => addPlayMinute(doc, progress.deviceId, day));
  check();
}

/**
 * Vào một màn chơi: bắt đầu đếm (chỉ khi trang đang hiện). Trả luật hiện tại; đã tới giới hạn thì báo luôn qua
 * `onPlayLimit` (Mầm hết giờ thì App hiện cổng phụ huynh trước khi cho chơi).
 */
export function startPlayTime(): PlayLimit {
  if (!state.active) {
    state.active = true;
    document.addEventListener('visibilitychange', onVisibility);
  }
  const limit = check();
  resume();
  return limit;
}

/** Rời màn chơi: dừng đếm (giây lẻ giữ lại cho lần sau). Đang chờ cổng mà rời màn thì lần vào sau xét lại. */
export function stopPlayTime(): void {
  state.active = false;
  setGated(false);
  pause();
  document.removeEventListener('visibilitychange', onVisibility);
}

/**
 * Phụ huynh đã qua cổng (`ParentGate` phát `pass`): mở thêm `extraMinutes` (phụ huynh chọn, mặc định theo nhóm) phút hôm nay cho hồ sơ đang chơi, đếm tiếp.
 * Phút thêm lưu trên máy theo hồ sơ, tải lại app trong ngày vẫn còn (CC-26). Khoá từ hôm trước mà qua cổng sau nửa đêm thì
 * hôm nay chưa hết giờ: chỉ mở khoá, không cộng phút thêm vào ngày mới.
 */
export function grantExtraTime(): void {
  if (!activeDoc.value) return;
  if (playLocked()) void grantPlayExtra(dayKey(now()), extraMinutes(limitsOf(activeDoc.value)));
  setGated(false);
  resume();
}

/** Nghe lúc tới giới hạn: `remind` (Chồi, chơi tiếp được) hoặc `gate` (Mầm, cần cổng phụ huynh). Trả hàm huỷ nghe. */
export function onPlayLimit(listener: LimitListener): () => void {
  state.listeners.add(listener);
  return () => state.listeners.delete(listener);
}

/**
 * Hồ sơ đang chơi đã hết giờ hôm nay mà chưa qua cổng phụ huynh (Mầm, CC-27): mọi trò khoá tới hết ngày, vào lượt nào cũng
 * phải qua cổng trước. Phút đã chơi và phút mở thêm đều được lưu, nên tải lại app trong ngày vẫn khoá.
 */
export function playLocked(): boolean {
  const doc = activeDoc.value;
  if (!doc) return false;
  return limitOn(doc, dayKey(now())) === 'gate';
}

/** Phút chơi hôm nay của hồ sơ đang chơi. */
export function playMinutesToday(): number {
  const doc = activeDoc.value;
  return doc ? minutesOn(doc, dayKey(now())) : 0;
}

/** Về trạng thái đầu (test). */
export function disposePlayTime(): void {
  stopPlayTime();
  state.seconds = 0;
  state.listeners.clear();
  state.reminded.clear();
}
