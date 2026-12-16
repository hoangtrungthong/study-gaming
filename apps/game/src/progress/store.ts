import { reactive, ref, shallowRef, watch } from 'vue';
import {
  START_HINTS,
  addAdHints,
  FUTURE_STAMP_SLACK_MS,
  claimRewards,
  dayKey,
  shiftOwnStamps,
  grantBonusDecor,
  hintCount,
  mergeProgress,
  migrateProgress,
  placeDecor,
  recordLevel,
  recordSkip,
  recordTypingBest,
  startSkip,
  regionDecor,
  schemaOf,
  useHintIn,
  type AgeGroup,
  type DayKey,
  type LevelRecordInput,
  type SkipAnswers,
  type SlotId,
  type Subject,
  type TypingBest,
  type StampRange,
} from '@study/content';
import { isNativeApp } from '../platform';
import { SAVE_DELAY_MS, database, flushDatabase, loadDbEngine, type Db, type SqlValue } from '../db';
import { copyAccountTables } from '../account/state';
import { assignSettings, defaultSettings, parseSettings, settings, type Settings } from '../settings';
import { ageAnswers } from './ageAnswer';
import { now } from './clock';
import { taskOpensFor } from './missionTask';
import {
  DEFAULT_AVATAR,
  DEVICE_STATE_BACKUP_ID,
  LEGACY_SETTINGS_KEY,
  MAX_PROFILES,
  cleanNickname,
  deleteProgress,
  extraMinutesOn,
  isQuotaError,
  keepCorrupt,
  loadDeviceState,
  loadProfiles,
  newId,
  newProfileDoc,
  openChannel,
  openSavedFile,
  readCorruptRows,
  readDeviceRow,
  readLegacySettings,
  readProgressRows,
  requestPersist,
  saveDeviceState,
  saveProgress,
  saveRawDeviceState,
  saveRawProgress,
  toGameDoc,
  webLock,
  type DeviceStateV1,
  type GameDoc,
  type ProgressChannel,
  type ProgressLock,
  type SavedMessage,
  type TypingClock,
} from './repo';

export { MAX_PROFILES, NICKNAME_MAX } from './repo';
export type { GameDoc, TypingClock } from './repo';

/** Một hồ sơ cho màn chọn hồ sơ. */
export interface ProfileSummary {
  id: string;
  /** Biệt danh (chỉ trên máy); rỗng khi không đặt. */
  nickname: string;
  avatar: string;
  ageGroup: AgeGroup;
  /** Gói của bản game mới hơn: chơi được trong phiên nhưng không lưu (Yêu cầu 9.5). */
  readOnly: boolean;
}

/** Phụ thuộc thay được trong test; mặc định là DB của máy, IndexedDB, `localStorage`, `BroadcastChannel`, Web Locks. */
export interface ProgressDeps {
  db?: Db;
  /** Lưu ngay file DB (trả về khi IndexedDB đã chốt); lỗi (vd. hết chỗ) thì báo `unsaved`. */
  flush?: () => Promise<void>;
  /**
   * Không còn dùng: lớp DB không tự lưu nữa, mọi lần lưu do store chạy và tự bắt lỗi. Giữ để chỗ gọi cũ vẫn hợp kiểu.
   */
  onSaveError?: (listener: (error: unknown) => void) => () => void;
  storage?: Pick<Storage, 'getItem' | 'removeItem'> | null;
  channel?: ProgressChannel | null;
  /** Mở file DB mới nhất đã lưu (của tab bất kỳ); người gọi đóng sau khi đọc. */
  openSavedFile?: () => Promise<Db | null>;
  persist?: () => Promise<void>;
  newId?: () => string;
  /** Khoá chung của mọi tab quanh mỗi lần lưu; mặc định Web Locks (`webLock()`). */
  lock?: ProgressLock;
}

/**
 * Mở kho (IndexedDB + nạp hồ sơ) quá thời gian này thì app vẫn mở, ở chế độ chơi không lưu, có dải báo (`main.ts`). Chỉ
 * tính từ lúc đã tải xong sql.js + .wasm (`ENGINE_TIMEOUT_MS`): giới hạn này dành cho IndexedDB treo, không cho mạng chậm.
 */
export const INIT_TIMEOUT_MS = 8000;
/** Tải sql.js + .wasm (lần mở đầu qua mạng) quá thời gian này thì cũng mở app ở chế độ không lưu, có dải báo. */
export const ENGINE_TIMEOUT_MS = 60_000;
/**
 * Một lần lưu giữ khoá chung tối đa chừng này (đọc file, gộp, ghi IndexedDB): IndexedDB treo thì nhả khoá cho tab khác,
 * bật `unsaved` (dải báo "chưa lưu được") và lần sau thử lại.
 */
export const SAVE_TIMEOUT_MS = 10_000;
/**
 * Bảng kết quả chờ lưu xuống máy xong (Yêu cầu 5.3) tối đa chừng này: IndexedDB treo (hiếm) thì vẫn hiện kết quả, việc lưu
 * vẫn chạy tiếp và lỗi thì bật `unsaved`.
 */
export const RESULT_SAVE_WAIT_MS = 5000;

/** Trạng thái tiến độ cho giao diện. */
export const progress = reactive({
  /** Đã mở DB và nạp hồ sơ. */
  ready: false,
  deviceId: '',
  /** Theo thứ tự ở màn chọn hồ sơ. */
  profiles: [] as ProfileSummary[],
  activeProfileId: null as string | null,
  /** Hồ sơ đang chơi là gói của bản mới hơn: không lưu, báo "Cập nhật game" (Yêu cầu 9.5). */
  readOnly: false,
  /** Có thay đổi chưa lưu được xuống máy (giữ trong bộ nhớ, thử lại ở lần lưu sau). */
  unsaved: false,
  /** Lần lưu gần nhất lỗi vì hết chỗ: Tomo báo "Máy hết chỗ…" (Yêu cầu 8.3). */
  quotaError: false,
  /** Đảo chơi gần nhất của hồ sơ đang chơi (CC-13). */
  lastSubject: null as Subject | null,
  /** Đã nhắc "Thêm vào màn hình chính" trên Safari (CC-6). */
  safariSaveShown: false,
  /** Đồng hồ Luyện gõ của hồ sơ đang chơi (Chồi, phase-2 design §2.5); chưa có thì tắt, chưa có kỷ lục. */
  typingClock: { on: false, best: {} } as TypingClock,
  /** Không mở được kho tiến độ (lỗi / quá giờ, `initProgressWithin`): chơi được nhưng không lưu; App hiện dải báo. */
  storeOff: false,
});

/** Gói của hồ sơ đang chơi (chỉ đọc; đổi qua các hành động bên dưới). */
export const activeDoc = shallowRef<GameDoc | null>(null);

/** Số Đèn Pin còn lại hiển thị trên nút; `games/hints.ts` xuất lại thành `hints`. Chưa có hồ sơ thì chỉ đếm trong bộ nhớ. */
export const hintsLeft = ref(START_HINTS);

/** Các hồ sơ và trạng thái máy. Gói là giá trị bất biến: đổi thì thay bằng gói mới. */
interface View {
  docs: Map<string, GameDoc>;
  device: DeviceStateV1;
}

/**
 * Một hành động của người chơi, viết thành hàm áp lên `View` (đổi `docs`, gán lại `device`, không sửa đối tượng bên trong).
 * Hành động chưa vào file được chạy lại trên bản vừa gộp với file mỗi lần lưu: hai tab cùng `deviceId` cùng cộng một bộ đếm
 * thì cả hai lần cộng đều còn (bộ đếm gộp bằng max, design §5.2).
 */
type Op = (view: View) => void;

/** Lưu ngay (`now`), gom trong `SAVE_DELAY_MS` (`soon`), hoặc chỉ đổi trong bộ nhớ (`never`: hồ sơ chỉ đọc). */
type When = 'now' | 'soon' | 'never';

interface Session {
  db: Db;
  flush: () => Promise<void>;
  storage: Pick<Storage, 'getItem' | 'removeItem'> | null;
  channel: ProgressChannel | null;
  openSavedFile: () => Promise<Db | null>;
  persist: () => Promise<void>;
  newId: () => string;
  lock: ProgressLock;
  /** Bản đã khớp với file trên máy (không chứa hành động chưa lưu). */
  base: View;
  /** `base` + `ops`: cái giao diện thấy. */
  view: View;
  /** Hành động chưa vào file, theo thứ tự. */
  ops: Op[];
  readOnly: Set<string>;
  /** `device_state` là của bản game mới hơn: không ghi đè. */
  deviceReadOnly: boolean;
  /** JSON từng gói / trạng thái máy đã ghi vào DB của tab này, để chỉ ghi phần đổi. */
  written: Map<string, string>;
  writtenDevice: string;
  /** DB của tab đã đổi lúc mở (tạo `deviceId`, sửa gói hỏng) mà chưa lưu xuống máy. */
  needsSave: boolean;
  /** Hồ sơ vừa xoá, báo kèm tin `saved` cho tab chạy bản cũ chưa đọc dấu xoá trong `device_state`. */
  deleted: string[];
  persistAsked: boolean;
  stopPage: () => void;
}

let session: Session | null = null;
/** Hàng việc: mọi lần lưu / gộp chạy lần lượt; không bao giờ reject. */
let writing: Promise<void> = Promise.resolve();
/** Lần lưu đã hẹn mà chưa chạy, và giờ hẹn của nó. */
let queued: { done: Promise<boolean>; resolve: (ok: boolean) => void } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function defaultStorage(): Session['storage'] {
  // Bản xem trước bản nháp dùng kho riêng: không chép rồi xoá khoá cài đặt cũ của kho thật.
  if (__SHOW_DRAFTS__) return null;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Một số chế độ riêng tư chặn cả việc đọc localStorage
    return null;
  }
}

function settingsOf(doc: GameDoc): Settings {
  return parseSettings({ ...doc.settings, ageGroup: doc.profile.ageGroup });
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const cloneView = (view: View): View => ({ docs: new Map(view.docs), device: structuredClone(view.device) });

/**
 * Dựng lại trạng thái giao diện từ phiên. Đổi hồ sơ (hoặc `reloadSettings`: gói đang chơi đổi từ ngoài màn Cài đặt) thì nạp
 * cài đặt của hồ sơ vào `settings` (Yêu cầu 1.6).
 */
function refresh(reloadSettings = false): void {
  const s = session!;
  const { device, docs } = s.view;
  progress.deviceId = device.deviceId;
  progress.profiles = device.profileIds.flatMap((id) => {
    const doc = docs.get(id);
    if (!doc) return [];
    const { avatar, ageGroup } = doc.profile;
    return [{ id, nickname: device.nicknames[id] ?? '', avatar, ageGroup, readOnly: s.readOnly.has(id) }];
  });
  const activeId = device.activeProfileId;
  const doc = activeId === null ? null : (docs.get(activeId) ?? null);
  const switched = activeDoc.value?.profileId !== doc?.profileId;
  progress.activeProfileId = doc?.profileId ?? null;
  progress.readOnly = activeId !== null && s.readOnly.has(activeId);
  progress.lastSubject = (activeId !== null && device.lastSubject[activeId]) || null;
  progress.safariSaveShown = device.hints.safariSaveShown;
  progress.typingClock = (activeId !== null && device.typingClock[activeId]) || { on: false, best: {} };
  activeDoc.value = doc;
  if (doc) hintsLeft.value = hintCount(doc);
  if (switched || reloadSettings) assignSettings(settings, doc ? settingsOf(doc) : defaultSettings());
  if (switched && !doc) hintsLeft.value = START_HINTS;
}

function markSaveError(error: unknown): void {
  progress.unsaved = true;
  progress.quotaError = isQuotaError(error);
}

/** Hồ sơ được chọn sẵn khi mở app / sau khi xoá: hồ sơ đang chơi lần trước, hoặc hồ sơ duy nhất (CC-2: 1 hồ sơ vào thẳng). */
function chooseActive(device: DeviceStateV1): string | null {
  if (device.activeProfileId !== null && device.profileIds.includes(device.activeProfileId)) {
    return device.activeProfileId;
  }
  return device.profileIds.length === 1 ? device.profileIds[0]! : null;
}

/**
 * Dọn `view` sau khi gộp / xoá: bỏ hồ sơ có dấu xoá, khớp danh sách hồ sơ với các gói (hồ sơ mới thêm vào cuối), bỏ biệt
 * danh / đảo gần nhất / phút thêm của hồ sơ không còn, chọn lại hồ sơ đang chơi.
 */
function settle(s: Session, view: View): void {
  for (const id of Object.keys(view.device.deleted)) {
    view.docs.delete(id);
    s.readOnly.delete(id);
  }
  const ids = [...view.docs.keys()];
  const keep = <T>(record: Record<string, T>) =>
    Object.fromEntries(Object.entries(record).filter(([id]) => view.docs.has(id)));
  const device: DeviceStateV1 = {
    ...view.device,
    profileIds: [
      ...view.device.profileIds.filter((id) => view.docs.has(id)),
      ...ids.filter((id) => !view.device.profileIds.includes(id)),
    ],
    nicknames: keep(view.device.nicknames),
    lastSubject: keep(view.device.lastSubject),
    playExtra: keep(view.device.playExtra),
    typingClock: keep(view.device.typingClock),
  };
  device.activeProfileId = chooseActive(device);
  view.device = device;
}

function deferred() {
  let resolve!: (ok: boolean) => void;
  const done = new Promise<boolean>((r) => (resolve = r));
  return { done, resolve };
}

/** Hẹn lưu sau `delay` ms (0: lưu ngay); trả `true` khi lần lưu có chứa mọi thay đổi tới giờ đã xong, `false` khi lỗi. */
function requestSave(delay: number): Promise<boolean> {
  queued ??= deferred();
  const { done } = queued;
  clearTimeout(timer);
  if (delay > 0) timer = setTimeout(startSave, delay);
  else startSave();
  return done;
}

/** Chạy lần lưu đã hẹn (nếu có) ngay, xếp sau việc đang chạy. */
function startSave(): void {
  clearTimeout(timer);
  const job = queued;
  const s = session;
  queued = null;
  if (!job || !s) return;
  const run = writing.then(() => save(s));
  writing = run.then(() => {});
  void run.then(job.resolve);
}

/** Áp một hành động lên bộ nhớ ngay (giao diện đổi luôn) rồi hẹn lưu. */
function apply(op: Op, when: When, reloadSettings = false): Promise<boolean> {
  const s = session!;
  op(s.view);
  s.ops.push(op);
  refresh(reloadSettings);
  return when === 'never' ? Promise.resolve(true) : requestSave(when === 'now' ? 0 : SAVE_DELAY_MS);
}

/** Thay gói của một hồ sơ bằng hàm thuần; hồ sơ chỉ đọc thì chỉ đổi trong bộ nhớ. */
function changeDoc(
  profileId: string,
  change: (doc: GameDoc, view: View) => GameDoc,
  when: When = 'soon',
  reloadSettings = false,
): Promise<boolean> {
  const op: Op = (view) => {
    const doc = view.docs.get(profileId);
    if (doc) view.docs.set(profileId, change(doc, view));
  };
  return apply(op, session!.readOnly.has(profileId) ? 'never' : when, reloadSettings);
}

/**
 * Gộp file mới nhất trên máy vào `base` của tab này (design §3.4, Yêu cầu 8.4). File là bản mới nhất vì tab nào cũng gộp
 * trước khi lưu, dưới khoá chung: trạng thái máy lấy theo file (chỉ giữ hồ sơ đang chơi của tab này, hợp dấu xoá), gói từng
 * hồ sơ gộp bằng `mergeProgress`. Những gì tab này phải mang theo khi lưu cả file (gói / trạng thái máy của bản mới hơn, bản
 * gốc không đọc được) được chép thẳng vào DB của tab này.
 */
async function mergeFile(s: Session, file: Db): Promise<View> {
  const at = now();
  const stamp = at.toISOString();
  const rows = await readProgressRows(file, { deviceId: s.base.device.deviceId, now: at });
  const stored = await readDeviceRow(file);
  await copyAccountTables(file, s.db);
  for (const row of await readCorruptRows(file)) await keepCorrupt(s.db, row);
  const mine = s.base.device;
  let device = mine;
  if (stored.kind === 'invalid')
    await keepCorrupt(s.db, { profile_id: DEVICE_STATE_BACKUP_ID, raw: stored.raw, saved_at: stamp });
  if (stored.kind === 'newer') {
    s.deviceReadOnly = true;
    await saveRawDeviceState(s.db, stored.raw);
  }
  const theirs = stored.kind === 'ok' || stored.kind === 'newer' ? stored.state : null;
  if (theirs) {
    device = { ...theirs, activeProfileId: mine.activeProfileId, ...mergeDeleted(theirs, mine) };
  }
  const docs = new Map(s.base.docs);
  // Mốc "đã dời tới đâu" (engagement design §2.1): bên nào cũ hơn thì dời phần dấu của máy này nằm giữa hai mốc trước khi gộp,
  // để hai bên cùng một mốc; mốc mới hơn được giữ
  let fromFile = (doc: GameDoc) => doc;
  if (theirs && afterStamp(theirs.clockShiftedTo, mine.clockShiftedTo) && theirs.clockOffsetMs) {
    const range = { after: mine.clockShiftedTo, upTo: theirs.clockShiftedTo };
    shiftDocs(docs, s, mine.deviceId, range, theirs.clockOffsetMs);
  }
  if (theirs && afterStamp(mine.clockShiftedTo, theirs.clockShiftedTo)) {
    device = { ...device, clockShiftedTo: mine.clockShiftedTo };
    delete device.clockOffsetMs;
    const offset = mine.clockOffsetMs;
    if (offset) {
      device.clockOffsetMs = offset;
      const range = { after: theirs.clockShiftedTo, upTo: mine.clockShiftedTo };
      fromFile = (doc) => shiftOwnStamps(doc, mine.deviceId, range, offset);
    }
  }
  for (const row of rows) {
    if (Object.hasOwn(device.deleted, row.id)) continue;
    if (row.kind === 'invalid') {
      await keepCorrupt(s.db, { profile_id: row.id, raw: row.raw, saved_at: stamp });
      continue;
    }
    if (row.kind === 'newer') {
      await saveRawProgress(s.db, row.id, row.raw, at);
      s.written.delete(row.id);
      if (!s.readOnly.has(row.id)) docs.set(row.id, row.doc);
      s.readOnly.add(row.id);
      continue;
    }
    if (s.readOnly.has(row.id)) continue;
    const have = docs.get(row.id);
    const doc = fromFile(row.doc);
    docs.set(row.id, have ? mergeProgress(have, doc) : doc);
  }
  return { docs, device };
}

/**
 * File mang mốc "đã dời tới đâu" mới hơn mốc tab này biết (`shiftedTo`: tab khác vừa nhận gói từ máy chủ): dấu sửa do các hành
 * động chưa lưu của tab này ghi trước mốc đó chưa được dời, dời chúng theo độ lệch (engagement design §2.1). Chỉ dời khoảng
 * (mốc − độ lệch, mốc]: dấu đã dời luôn nằm trước khoảng này, nên không dời hai lần; hành động chưa lưu lâu hơn độ lệch (trên 5
 * phút) thì không được dời.
 */
function shiftReplayed(s: Session, view: View, shiftedTo: string | undefined): void {
  const { deviceId, clockShiftedTo: to, clockOffsetMs: offset } = view.device;
  if (!offset || !afterStamp(to, shiftedTo)) return;
  const floor = new Date(Date.parse(to!) - offset).toISOString();
  const after = afterStamp(shiftedTo, floor) ? shiftedTo : floor;
  shiftDocs(view.docs, s, deviceId, { after, upTo: to }, offset);
}

/**
 * Đọc file mới nhất, gộp vào `base`, chạy lại các hành động chưa lưu lên đó và cập nhật giao diện. `heardDeleted`: hồ sơ tab
 * khác báo vừa xoá. Trả bản để ghi (`snapshot`) và số hành động đã chứa trong đó.
 */
async function pull(
  s: Session,
  heardDeleted: readonly string[] = [],
  live: () => boolean = () => true,
): Promise<{ snapshot: View; replayed: number }> {
  let base = s.base;
  const shiftedTo = base.device.clockShiftedTo;
  const file = await s.openSavedFile();
  // Lần lưu đã quá giờ (`SAVE_TIMEOUT_MS`) và nhả khoá: file đọc muộn không được đụng phiên nữa
  if (file && !live()) file.close();
  if (!live()) throw new Error('progress: lưu quá lâu');
  if (file) {
    try {
      base = await mergeFile(s, file);
    } finally {
      // sql.js giữ cả file trong bộ nhớ WASM, GC không thu: phải đóng
      file.close();
    }
  }
  if (session !== s) throw new Error('progress: phiên đã đóng');
  const merged = cloneView(base);
  const at = now().toISOString();
  for (const id of heardDeleted) merged.device.deleted[id] ??= at;
  settle(s, merged);
  s.base = merged;
  const snapshot = cloneView(merged);
  for (const op of s.ops) op(snapshot);
  shiftReplayed(s, snapshot, shiftedTo);
  settle(s, snapshot);
  const before = activeDoc.value;
  s.view = cloneView(snapshot);
  const after = s.view.device.activeProfileId === null ? null : s.view.docs.get(s.view.device.activeProfileId);
  refresh(
    !!before && !!after && before.profileId === after.profileId && !sameJson(settingsOf(before), settingsOf(after)),
  );
  return { snapshot, replayed: s.ops.length };
}

/** Ghi `view` vào DB của tab này: chỉ gói / trạng thái máy đã đổi, bỏ hồ sơ có dấu xoá, không đụng bản của bản mới hơn. */
async function writeView(s: Session, view: View): Promise<void> {
  const { db } = s;
  const written = new Map(s.written);
  let writtenDevice = s.writtenDevice;
  await db.transaction(async () => {
    for (const { profile_id: id } of await db.all<{ profile_id: string }>('SELECT profile_id FROM progress')) {
      if (!Object.hasOwn(view.device.deleted, id)) continue;
      await deleteProgress(db, id);
      written.delete(id);
    }
    for (const [id, doc] of view.docs) {
      const json = JSON.stringify(doc);
      if (s.readOnly.has(id) || written.get(id) === json) continue;
      await saveProgress(db, doc, now());
      written.set(id, json);
    }
    const device = JSON.stringify(view.device);
    if (s.deviceReadOnly || writtenDevice === device) return;
    await saveDeviceState(db, view.device);
    writtenDevice = device;
  });
  s.written = written;
  s.writtenDevice = writtenDevice;
}

/**
 * Một lần lưu (design §3.4): dưới khoá chung của mọi tab, đọc file mới nhất, gộp vào bộ nhớ, chạy lại hành động chưa lưu,
 * ghi DB của tab này rồi lưu cả file vào IndexedDB; xong thì báo các tab khác. Vì mọi tab gộp trước khi lưu và không hai tab
 * nào lưu cùng lúc, file luôn chứa mọi thứ các tab đã lưu: không tab nào ghi đè mất kết quả của tab khác, kể cả tab vừa mở
 * hay tab lỡ mất tin `saved`. Lỗi chỉ bật `unsaved` / `quotaError`; hành động vẫn giữ để lần sau lưu lại.
 */
async function save(s: Session, extra?: (db: Db) => Promise<void>): Promise<boolean> {
  if (session !== s) return false;
  if (!s.ops.length && !s.needsSave && !extra) return true;
  try {
    await s.lock(() =>
      timeBox(async (live) => {
        const { snapshot, replayed } = await pull(s, [], live);
        await extra?.(s.db);
        await writeView(s, snapshot);
        await s.flush();
        if (!live()) throw new Error('progress: lưu quá lâu');
        s.base = snapshot;
        s.ops.splice(0, replayed);
        s.needsSave = false;
      }, SAVE_TIMEOUT_MS),
    );
    if (session !== s) return true;
    progress.unsaved = false;
    progress.quotaError = false;
    s.channel?.post({ type: 'saved', deleted: s.deleted.splice(0) });
    return true;
  } catch (e) {
    if (session === s) markSaveError(e);
    return false;
  }
}

/**
 * Chạy `work` tối đa `ms`: quá giờ thì trả lỗi ngay (người gọi nhả khoá), `live()` thành `false` để phần còn chạy muộn
 * không đụng phiên nữa.
 */
function timeBox(work: (live: () => boolean) => Promise<void>, ms: number): Promise<void> {
  let expired = false;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      expired = true;
      reject(new Error('progress: lưu quá lâu'));
    }, ms);
    work(() => !expired).then(
      () => {
        clearTimeout(timeout);
        resolve();
      },
      (e: unknown) => {
        clearTimeout(timeout);
        reject(e);
      },
    );
  });
}

/** Tab khác vừa lưu: gộp file của nó vào bộ nhớ (không cần lưu lại: file đã có đủ). */
function onSaved(s: Session, message: SavedMessage): void {
  const merged = writing.then(() => pull(s, message.deleted));
  writing = merged.then(
    () => {},
    (e: unknown) => console.warn('[progress] Không gộp được tiến độ từ tab khác.', e),
  );
}

/**
 * Thêm hồ sơ và chọn luôn. Chạy lại trên bản vừa gộp mỗi lần lưu: tab khác đã thêm đủ `MAX_PROFILES` hồ sơ (CC-2) thì bỏ,
 * để hai tab cùng thêm lúc 3/4 không thành 5. `onlyFirst`: chỉ thêm khi máy chưa có hồ sơ nào (hồ sơ chép từ cài đặt bản
 * cũ, CC-4): hai tab cùng mở lần đầu không tạo hai hồ sơ.
 */
function addProfile(view: View, doc: GameDoc, nickname: string, onlyFirst = false): void {
  const id = doc.profileId;
  const others = view.device.profileIds.filter((other) => other !== id).length;
  if (others >= (onlyFirst ? 1 : MAX_PROFILES)) return;
  view.docs.set(id, doc);
  view.device = {
    ...view.device,
    profileIds: [...view.device.profileIds.filter((other) => other !== id), id],
    nicknames: nickname ? { ...view.device.nicknames, [id]: nickname } : view.device.nicknames,
    activeProfileId: id,
  };
}

/** CC-4: máy còn cài đặt của bản cũ và chưa có hồ sơ thì tạo hồ sơ đầu mang cài đặt đó; xoá khoá cũ sau khi lưu xong. */
async function migrateLegacySettings(s: Session): Promise<void> {
  const legacy = readLegacySettings(s.storage);
  if (!legacy) return;
  if (s.view.device.profileIds.length === 0) {
    const doc = newProfileDoc({
      profileId: s.newId(),
      deviceId: s.view.device.deviceId,
      now: now(),
      ageGroup: legacy.ageGroup,
      avatar: DEFAULT_AVATAR,
      settings: legacy,
    });
    // Nhóm tuổi của bản cũ là mặc định, không phải câu trả lời: quảng cáo coi như Mầm tới khi chọn lại (mvp-ads CC-7)
    ageAnswers.markUnanswered(doc.profileId);
    // Chưa lưu được xuống máy: giữ khoá cũ để lần mở sau chép lại
    if (!(await apply((view) => addProfile(view, doc, '', true), 'now'))) return;
  }
  s.storage!.removeItem(LEGACY_SETTINGS_KEY);
}

/** DB ghi lại mọi lần `run` (để biết lúc mở app có đổi gì cần lưu không). */
function tracking(db: Db) {
  const tracked = {
    wrote: false,
    db: {
      ...db,
      run: (sql: string, params?: SqlValue[]) => {
        tracked.wrote = true;
        return db.run(sql, params);
      },
    },
  };
  return tracked;
}

/** iOS có thể dừng web app đang ẩn bất cứ lúc nào: trang ẩn / đóng thì lưu ngay phần đang hẹn hoặc lần lưu trước bị lỗi. */
function watchPage(): () => void {
  const flushNow = () => {
    if (queued || progress.unsaved) void requestSave(0);
  };
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') flushNow();
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', flushNow);
  return () => {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', flushNow);
  };
}

/** Cài đặt người chơi sửa (màn Cài đặt) được lưu vào gói của hồ sơ đang chơi, kèm dấu sửa để gộp (CC-4, CC-20). */
watch(
  settings,
  (value) => {
    const doc = activeDoc.value;
    if (!session || !doc) return;
    const next = parseSettings(value);
    if (sameJson(next, settingsOf(doc))) return;
    const edit = { updatedAt: now().toISOString(), updatedBy: session.view.device.deviceId };
    // Gom trong SAVE_DELAY_MS: kéo thanh tốc độ đọc chỉ lưu file một lần (design §3.4)
    void changeDoc(doc.profileId, (d) => {
      const profile =
        next.ageGroup === d.profile.ageGroup ? d.profile : { ...d.profile, ageGroup: next.ageGroup, ...edit };
      // Đổi Hạt ↔ nhóm khác đổi phiên bản ghi ra (alphabet AB-Q12)
      return { ...d, schema: schemaOf({ profile }), profile, settings: { ...next, ...edit } };
    });
  },
  { deep: true },
);

export interface InitOptions {
  /** Huỷ việc mở (quá giờ, `initProgressWithin`): dừng ở bước kế tiếp, đóng kênh, không đụng giao diện. */
  signal?: AbortSignal;
}

/**
 * Mở DB, nạp trạng thái máy và các hồ sơ, chép cài đặt bản cũ (CC-4). `main.ts` chờ hàm này trước khi dựng app để các màn
 * đọc `settings` / `hints` đồng bộ như trước. Kênh giữa các tab mở trước khi đọc DB để không lỡ tin `saved` nào.
 */
export async function initProgress(deps: ProgressDeps = {}, options: InitOptions = {}): Promise<void> {
  disposeProgress();
  const { signal } = options;
  const channel = deps.channel === undefined ? openChannel() : deps.channel;
  let mine: Session | null = null;
  let missed = false;
  const heard: string[] = [];
  channel?.listen((message) => {
    if (mine && session === mine && progress.ready) onSaved(mine, message);
    else {
      missed = true;
      heard.push(...message.deleted);
    }
  });
  const stop = () => {
    if (mine && session === mine) disposeProgress();
    else channel?.close();
  };
  signal?.addEventListener('abort', stop, { once: true });
  const check = () => {
    if (signal?.aborted || (mine && session !== mine)) throw new DOMException('Đã huỷ mở kho tiến độ.', 'AbortError');
  };
  try {
    const db = deps.db ?? (await database());
    check();
    const tracked = tracking(db);
    const loadedDevice = await loadDeviceState(tracked.db, deps.newId, now());
    const loaded = await loadProfiles(tracked.db, { deviceId: loadedDevice.state.deviceId, now: now() });
    check();
    const device = { ...loadedDevice.state, activeProfileId: chooseActive(loadedDevice.state) };
    const base: View = { docs: new Map(loaded.map((p) => [p.id, p.doc])), device };
    mine = session = {
      db,
      flush: deps.flush ?? flushDatabase,
      storage: deps.storage === undefined ? defaultStorage() : deps.storage,
      channel,
      // Bản app: một WebView, SQLite gốc là chính file trên máy, không có file của tab khác để gộp
      openSavedFile: deps.openSavedFile ?? (isNativeApp() ? async () => null : () => openSavedFile()),
      persist: deps.persist ?? (() => requestPersist(globalThis.navigator?.storage)),
      newId: deps.newId ?? (() => newId()),
      lock: deps.lock ?? webLock(),
      base,
      view: cloneView(base),
      ops: [],
      readOnly: new Set(loaded.filter((p) => p.readOnly).map((p) => p.id)),
      deviceReadOnly: loadedDevice.readOnly,
      written: new Map(loaded.filter((p) => !p.readOnly).map((p) => [p.id, JSON.stringify(p.doc)])),
      writtenDevice: JSON.stringify(loadedDevice.state),
      needsSave: tracked.wrote || device.activeProfileId !== loadedDevice.state.activeProfileId,
      deleted: [],
      persistAsked: false,
      stopPage: watchPage(),
    };
    await migrateLegacySettings(mine);
    check();
    refresh();
    progress.ready = true;
    signal?.removeEventListener('abort', stop);
    if (mine.needsSave) void requestSave(SAVE_DELAY_MS);
    if (missed) onSaved(mine, { type: 'saved', deleted: heard });
  } catch (e) {
    signal?.removeEventListener('abort', stop);
    stop();
    throw e;
  }
}

/** `true` khi `promise` xong trong `ms`, `false` khi quá giờ (phần chạy muộn bỏ qua); lỗi thì trả lỗi. */
function finishes(promise: Promise<unknown>, ms: number): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => resolve(false), ms);
    promise.then(
      () => {
        clearTimeout(timeout);
        resolve(true);
      },
      (e: unknown) => {
        clearTimeout(timeout);
        reject(e);
      },
    );
  });
}

/**
 * `initProgress` có giới hạn thời gian (`main.ts`, design §3.4). Trước hết tải sql.js + .wasm (`engine`; tối đa
 * `ENGINE_TIMEOUT_MS`, lần mở đầu qua mạng chậm có thể lâu), rồi mới tính `ms` cho việc mở IndexedDB và nạp hồ sơ. Quá giờ
 * thì huỷ việc mở và trả về luôn để app mở ở chế độ "kho chưa sẵn sàng" (chơi được, không lưu); lỗi thì trả lỗi. Cả hai
 * trường hợp bật `progress.storeOff` để App báo "không lưu" chứ không im lặng.
 */
export async function initProgressWithin(
  ms = INIT_TIMEOUT_MS,
  deps: ProgressDeps = {},
  engine: () => Promise<unknown> = loadDbEngine,
): Promise<void> {
  const controller = new AbortController();
  const giveUp = (why: string) => {
    console.warn(`[progress] ${why}; vẫn chơi được nhưng không lưu tiến độ.`);
    controller.abort();
    progress.storeOff = true;
  };
  try {
    if (!deps.db && !(await finishes(engine(), ENGINE_TIMEOUT_MS))) return giveUp('Tải bộ lưu tiến độ quá lâu');
    if (!(await finishes(initProgress(deps, { signal: controller.signal }), ms))) giveUp('Mở kho tiến độ quá lâu');
  } catch (e) {
    progress.storeOff = true;
    throw e;
  }
}

/** Lưu ngay phần đang hẹn rồi chờ mọi lần lưu / gộp đang chạy xong (test, hoặc trước khi đồng bộ). */
export function flushProgress(): Promise<void> {
  startSave();
  return writing;
}

/** Đóng phiên (test; hoặc trước khi mở lại). */
export function disposeProgress(): void {
  clearTimeout(timer);
  queued?.resolve(false);
  queued = null;
  session?.stopPage();
  session?.channel?.close();
  session = null;
  writing = Promise.resolve();
  Object.assign(progress, {
    ready: false,
    deviceId: '',
    profiles: [],
    activeProfileId: null,
    readOnly: false,
    unsaved: false,
    quotaError: false,
    lastSubject: null,
    safariSaveShown: false,
    typingClock: { on: false, best: {} },
    storeOff: false,
  });
  activeDoc.value = null;
  hintsLeft.value = START_HINTS;
}

function requireSession(): Session {
  if (!session) throw new Error('progress: chưa gọi initProgress()');
  return session;
}

export interface ProfileInput {
  ageGroup: AgeGroup;
  avatar: string;
  /** Tuỳ chọn, tối đa 12 ký tự, chỉ lưu trên máy (CC-3). */
  nickname?: string;
}

/** Tạo hồ sơ mới và chọn luôn; đủ `MAX_PROFILES` thì báo lỗi (màn chọn hồ sơ ẩn nút "Thêm hồ sơ"). Trả mã hồ sơ. */
export async function createProfile(input: ProfileInput): Promise<string> {
  const s = requireSession();
  if (s.view.device.profileIds.length >= MAX_PROFILES) throw new Error(`progress: tối đa ${MAX_PROFILES} hồ sơ`);
  const doc = newProfileDoc({
    profileId: s.newId(),
    deviceId: s.view.device.deviceId,
    now: now(),
    ageGroup: input.ageGroup,
    avatar: input.avatar,
  });
  const nickname = cleanNickname(input.nickname);
  void apply((view) => addProfile(view, doc, nickname), 'soon');
  return doc.profileId;
}

/** Chọn hồ sơ đang chơi; cài đặt và Đèn Pin đổi theo ngay. */
export async function selectProfile(profileId: string): Promise<void> {
  const s = requireSession();
  if (!s.view.docs.has(profileId)) throw new Error('progress: không có hồ sơ này');
  void apply((view) => {
    if (view.docs.has(profileId)) view.device = { ...view.device, activeProfileId: profileId };
  }, 'soon');
}

/** Sửa hồ sơ (màn sửa hồ sơ). Đổi nhóm tuổi giữ nguyên sao, màn đã mở, chuỗi (CC-12). */
export async function updateProfile(profileId: string, change: Partial<ProfileInput>): Promise<void> {
  const s = requireSession();
  if (!s.view.docs.has(profileId)) throw new Error('progress: không có hồ sơ này');
  if (change.nickname !== undefined) {
    const nickname = cleanNickname(change.nickname);
    void apply((view) => {
      const nicknames = { ...view.device.nicknames };
      if (nickname) nicknames[profileId] = nickname;
      else delete nicknames[profileId];
      view.device = { ...view.device, nicknames };
    }, 'soon');
  }
  if (change.ageGroup === undefined && change.avatar === undefined) return;
  const edit = { updatedAt: now().toISOString(), updatedBy: s.view.device.deviceId };
  void changeDoc(
    profileId,
    (doc) => {
      const ageGroup = change.ageGroup ?? doc.profile.ageGroup;
      const profile = { ...doc.profile, ageGroup, avatar: change.avatar ?? doc.profile.avatar, ...edit };
      const docSettings = ageGroup === doc.settings.ageGroup ? doc.settings : { ...doc.settings, ageGroup, ...edit };
      return { ...doc, schema: schemaOf({ profile }), profile, settings: docSettings };
    },
    'soon',
    true,
  );
}

/**
 * Xoá hồ sơ (sau cổng phụ huynh, CC-19), lưu ngay. Xoá hồ sơ đang chơi thì về màn chọn hồ sơ (hoặc vào thẳng hồ sơ còn
 * lại). Để lại dấu xoá trong `device_state` để không lần gộp nào làm hồ sơ sống lại.
 */
export async function deleteProfile(profileId: string): Promise<void> {
  const s = requireSession();
  if (!s.view.docs.has(profileId)) return;
  const at = now().toISOString();
  s.deleted.push(profileId);
  await apply((view) => {
    view.device = { ...view.device, deleted: { ...view.device.deleted, [profileId]: at } };
    settle(s, view);
  }, 'now');
  for (const listener of deleteListeners) await listener(profileId);
}

/**
 * Quên các dấu "đã xoá trên máy này" (mvp-accounts, khi đăng nhập): hồ sơ đã xoá lúc đang đăng nhập có dấu xoá trên máy chủ
 * nên không về lại; còn hồ sơ bị "Xoá dữ liệu trên máy này" sau khi đăng xuất thì đăng nhập lại cùng tài khoản phải nhận lại.
 */
export async function forgetDeletedProfiles(): Promise<void> {
  if (!session || Object.keys(session.view.device.deleted).length === 0) return;
  const at = now().toISOString();
  await apply((view) => {
    // Chạy lại trên bản mới của file (`pull`): giữ dấu xoá tab khác ghi sau lần quên này
    view.device = { ...view.device, ...mergeDeleted(view.device, { ...view.device, forgotDeletedAt: at }) };
  }, 'now');
}

/** Gộp dấu xoá của hai bản trạng thái máy: hợp lại, trừ dấu cũ hơn lần quên gần nhất (`forgetDeletedProfiles`). */
function mergeDeleted(a: DeviceStateV1, b: DeviceStateV1): Pick<DeviceStateV1, 'deleted' | 'forgotDeletedAt'> {
  const forgot = [a.forgotDeletedAt, b.forgotDeletedAt]
    .filter((t): t is string => !!t)
    .sort()
    .at(-1);
  const deleted = Object.fromEntries(
    Object.entries({ ...a.deleted, ...b.deleted }).filter(([, at]) => !forgot || at > forgot),
  );
  return forgot ? { deleted, forgotDeletedAt: forgot } : { deleted };
}

const deleteListeners = new Set<(profileId: string) => Promise<void> | void>();

/** Nghe việc người chơi xoá hồ sơ (tài khoản gửi yêu cầu xoá lên máy chủ, mvp-accounts Yêu cầu 9). Trả hàm bỏ nghe. */
export function onProfileDeleted(listener: (profileId: string) => Promise<void> | void): () => void {
  deleteListeners.add(listener);
  return () => deleteListeners.delete(listener);
}

/** Chờ `promise` tối đa `ms`. */
function within(promise: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timeout = setTimeout(resolve, ms);
    void promise.then(() => {
      clearTimeout(timeout);
      resolve();
    });
  });
}

/**
 * Nhận rương ngày đủ điều kiện của gói `d` (learning-loop design §5.2): cùng kiểm "việc mở được" với thẻ nhiệm vụ của hồ sơ
 * đó (`taskOpensFor`, LL-Q19). Không có gì mới thì trả đúng `d`.
 */
function withRewards(d: GameDoc, at: Date): GameDoc {
  const { ageGroup } = d.profile;
  return claimRewards(d, { today: dayKey(at), now: at, ageGroup, exists: taskOpensFor(d, ageGroup) });
}

/**
 * Nhận rương của hồ sơ đang chơi khi thẻ nhiệm vụ hiện (design §5.2): bắt trường hợp nhiệm vụ đủ nhờ gộp (mỗi máy làm một
 * nửa) hoặc việc vừa thành "Đã đổi bài". Không có rương mới thì không lưu.
 */
export function claimActiveRewards(): void {
  const doc = activeDoc.value;
  if (!doc) return;
  const at = now();
  if (withRewards(doc, at) === doc) return;
  void changeDoc(doc.profileId, (d) => withRewards(d, at), 'now');
}

/**
 * Ghi kết quả một màn xong hẳn (design §6); trả về khi đã lưu xuống máy (IndexedDB đã chốt), trước khi hiện bảng kết quả
 * (Yêu cầu 5.3; chờ tối đa `RESULT_SAVE_WAIT_MS`). Lần đầu có màn xong trong phiên thì xin lưu bền (design §3.5 bước 5).
 * Chưa có hồ sơ thì bỏ qua.
 */
export async function recordLevelResult(input: LevelRecordInput): Promise<void> {
  const doc = activeDoc.value;
  if (!doc) return;
  const s = session!;
  const at = now();
  const saved = changeDoc(
    doc.profileId,
    (d, view) =>
      withRewards(recordLevel(d, input, { deviceId: view.device.deviceId, now: at, ageGroup: d.profile.ageGroup }), at),
    'now',
  );
  if (!s.persistAsked) {
    s.persistAsked = true;
    s.persist().catch(() => {});
  }
  await within(saved, RESULT_SAVE_WAIT_MS);
}

/** Ghi lần thử vượt `regionId` hôm nay lúc bắt đầu bài (lưu ngay, không chờ). Chưa có hồ sơ thì bỏ qua. */
export function markSkipTry(regionId: string): void {
  const doc = activeDoc.value;
  if (!doc) return;
  const at = now();
  void changeDoc(
    doc.profileId,
    (d, view) => startSkip(d, regionId, { deviceId: view.device.deviceId, now: at }),
    'now',
  );
}

/**
 * Ghi một bài Thử vượt xong (engagement design §5): lần thử hôm nay, lần đạt, lịch ôn của các từ đã hỏi. Trả về khi đã lưu
 * xuống máy (chờ tối đa `RESULT_SAVE_WAIT_MS`), trước khi hiện kết quả. Chưa có hồ sơ thì bỏ qua.
 */
export async function recordSkipResult(regionId: string, answers: SkipAnswers): Promise<void> {
  const doc = activeDoc.value;
  if (!doc) return;
  const at = now();
  const saved = changeDoc(
    doc.profileId,
    (d, view) => recordSkip(d, regionId, answers, { deviceId: view.device.deviceId, now: at }),
    'now',
  );
  await within(saved, RESULT_SAVE_WAIT_MS);
}

/** Dùng một Đèn Pin của hồ sơ đang chơi (Yêu cầu 12); hết thì `false`. Chưa có hồ sơ thì trừ bộ đếm trong bộ nhớ. */
export function spendHint(): boolean {
  if (hintsLeft.value <= 0) return false;
  const doc = activeDoc.value;
  if (!doc) {
    hintsLeft.value--;
    return true;
  }
  if (!useHintIn(doc, { deviceId: session!.view.device.deviceId })) return false;
  void changeDoc(doc.profileId, (d, view) => useHintIn(d, { deviceId: view.device.deviceId }) ?? d);
  return true;
}

/** Cộng Đèn Pin từ quảng cáo có thưởng (spec quảng cáo gọi); lưu ngay. */
export async function addAdHintsToActive(amount?: number): Promise<void> {
  const doc = activeDoc.value;
  if (!doc) return;
  await changeDoc(doc.profileId, (d, view) => addAdHints(d, { deviceId: view.device.deviceId }, amount), 'now');
}

/** Đổi gói của hồ sơ đang chơi bằng một hàm thuần (vd. `introSeen`, nhiệm vụ). Bộ nhớ đổi ngay, lưu gom sau. */
export async function updateActiveDoc(change: (doc: GameDoc) => GameDoc): Promise<void> {
  const doc = activeDoc.value;
  if (!doc) return;
  void changeDoc(doc.profileId, (d) => change(d));
}

/** Ghi đảo vừa chơi của hồ sơ đang chơi (nhiệm vụ ưu tiên đảo gần nhất, CC-13). */
export async function setLastSubject(subject: Subject): Promise<void> {
  const s = requireSession();
  const id = s.view.device.activeProfileId;
  if (id === null || s.view.device.lastSubject[id] === subject) return;
  void apply((view) => {
    view.device = { ...view.device, lastSubject: { ...view.device.lastSubject, [id]: subject } };
  }, 'soon');
}

/**
 * Ghi kết quả Thử thách tốc độ của hồ sơ đang chơi (phase-2 design §2.5), lưu ngay; trả `true` khi đó là kỷ lục mới (cao hơn
 * kỷ lục đang có theo luật gộp). Chưa có hồ sơ thì không ghi.
 */
export function saveTypingBest(result: TypingBest): boolean {
  const doc = activeDoc.value;
  if (!doc) return false;
  const better = recordTypingBest(doc, result).typingBest === result;
  void changeDoc(doc.profileId, (d) => recordTypingBest(d, result), 'now');
  return better;
}

/** Đổi công tắc "Đếm giờ" của Luyện gõ cho hồ sơ đang chơi (Chồi, phase-2 design §2.5); chỉ trên máy. Chưa có hồ sơ thì thôi. */
export function setTypingClock(on: boolean): void {
  const id = session?.view.device.activeProfileId ?? null;
  if (id === null) return;
  void apply((view) => {
    const clock = view.device.typingClock[id] ?? { on: false, best: {} };
    view.device = { ...view.device, typingClock: { ...view.device.typingClock, [id]: { ...clock, on } } };
  }, 'soon');
}

/**
 * Ghi thời gian gõ một bài của hồ sơ đang chơi khi đồng hồ bật (A-3: chỉ là kỷ lục giờ, sao không đổi); trả `true` khi nhanh
 * hơn kỷ lục cũ của bài (hoặc bài chưa có kỷ lục). Chưa có hồ sơ thì không ghi.
 */
export function saveLessonTime(lessonId: string, ms: number): boolean {
  const id = session?.view.device.activeProfileId ?? null;
  if (id === null || !(ms > 0)) return false;
  const old = session!.view.device.typingClock[id]?.best[lessonId];
  if (old !== undefined && old <= ms) return false;
  void apply((view) => {
    const clock = view.device.typingClock[id] ?? { on: false, best: {} };
    const best = Math.min(ms, clock.best[lessonId] ?? ms);
    const next = { ...clock, best: { ...clock.best, [lessonId]: best } };
    view.device = { ...view.device, typingClock: { ...view.device.typingClock, [id]: next } };
  }, 'soon');
  return true;
}

/**
 * Bày đồ `itemId` vào ô `slot` của Nhà của Tomo cho hồ sơ đang chơi (`null` = cất đồ; phase-2 design §7.2), ghi dấu sửa của
 * máy này cho cả phòng (gộp "sửa sau cùng"). Đồ chưa có / sai ô thì `placeDecor` bỏ qua. Chưa có hồ sơ thì thôi.
 */
export function placeActiveDecor(slot: SlotId, itemId: string | null): void {
  const doc = activeDoc.value;
  if (!doc) return;
  void changeDoc(doc.profileId, (d, view) =>
    placeDecor(d, slot, itemId, { updatedAt: now().toISOString(), updatedBy: view.device.deviceId }),
  );
}

/**
 * Ghi đồ thưởng `itemIds` cho hồ sơ đang chơi (D-1: Mầm nhận luôn khi xong vùng), lưu ngay. Đồ đã có giữ lúc nhận cũ. Chưa
 * có hồ sơ hoặc không có đồ nào thì thôi.
 */
export async function grantActiveBonusDecor(itemIds: readonly string[]): Promise<void> {
  const doc = activeDoc.value;
  if (!doc || itemIds.length === 0) return;
  const at = now().toISOString();
  await changeDoc(doc.profileId, (d) => itemIds.reduce((x, id) => grantBonusDecor(x, id, at), d), 'now');
}

/**
 * Đồ thưởng nhân đôi của vùng `regionId` cho hồ sơ đang chơi (phase-2 việc 19.3: xem quảng cáo hoặc người đã mua nhận ngay),
 * lưu ngay như `addAdHintsToActive`. Đồ đã có giữ lúc nhận cũ. Chưa có hồ sơ hoặc vùng không có đồ thưởng thì ném lỗi: lượt
 * thưởng không bị tính khi không có gì được ghi.
 */
export function grantActiveRegionBonus(regionId: string): Promise<void> {
  const ids = regionDecor(regionId)
    .filter((i) => i.source === 'bonus')
    .map((i) => i.id);
  if (!activeDoc.value || ids.length === 0) return Promise.reject(new Error('Không ghi được đồ thưởng'));
  return grantActiveBonusDecor(ids);
}

/** Phút chơi thêm (qua cổng phụ huynh) của hồ sơ đang chơi trong `day` (CC-26); chưa có hồ sơ thì 0. */
export function playExtraToday(day: DayKey): number {
  const id = session?.view.device.activeProfileId ?? null;
  return id === null ? 0 : extraMinutesOn(session!.view.device, id, day);
}

/**
 * Mở thêm `minutes` phút chơi trong `day` cho hồ sơ đang chơi và lưu trên máy (không đồng bộ, CC-26): tải lại app trong
 * ngày vẫn còn, sang ngày khác thì hết. Đổi trong bộ nhớ ngay, lưu gom sau.
 */
export async function grantPlayExtra(day: DayKey, minutes: number): Promise<void> {
  const s = requireSession();
  const id = s.view.device.activeProfileId;
  if (id === null) return;
  void apply((view) => {
    const extra = { day, minutes: extraMinutesOn(view.device, id, day) + minutes };
    view.device = { ...view.device, playExtra: { ...view.device.playExtra, [id]: extra } };
  }, 'soon');
}

// ---- Đồng bộ tài khoản (mvp-accounts design §10) ------------------------------------------------------------------

/**
 * Ghi bảng tài khoản (`account/state.ts`) cùng một lần lưu: dưới khoá chung, sau khi đọc file mới nhất, rồi lưu cả file.
 * Chưa mở kho thì trả `false`.
 */
export function persistAccount(write: (db: Db) => Promise<void>): Promise<boolean> {
  const s = session;
  if (!s) return Promise.resolve(false);
  const run = writing.then(() => save(s, write));
  writing = run.then(() => {});
  return run;
}

/** DB của tab để đọc bảng tài khoản (đã gộp theo file mới nhất ở lần lưu / gộp gần nhất); chưa mở kho thì `null`. */
export function accountDb(): Db | null {
  return session?.db ?? null;
}

/**
 * Các gói gửi lên máy chủ: mọi hồ sơ trên máy, trừ gói của bản game mới hơn (chỉ đọc). Không có biệt danh (CC-3). Máy chạy
 * trước giờ máy chủ (`clockOffsetMs` đã lưu) thì dấu sửa của máy này ghi sau mốc đã dời (`clockShiftedTo`) dời theo độ lệch
 * (engagement design §2.1), kể cả khi phản hồi của lần trước bị mất.
 */
export function docsForSync(): GameDoc[] {
  if (!session) return [];
  const s = session;
  const docs = [...s.view.docs.values()].filter((doc) => !s.readOnly.has(doc.profileId));
  const { deviceId, clockOffsetMs: offset, clockShiftedTo: after } = s.view.device;
  if (!offset) return docs;
  return docs.map((doc) => shiftOwnStamps(doc, deviceId, { after }, offset));
}

/** Chuỗi giờ dạng `toISOString()` của máy chủ. */
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
/** Độ lệch giờ lớn hơn chừng này (cả hai chiều) thì coi `serverNow` sai, không dời (chủ sản phẩm chốt 2026-12-16). */
export const CLOCK_OFFSET_MAX_MS = 365 * 24 * 60 * 60_000;

/** Giờ máy chủ trong `serverNow` nếu đọc được: đúng dạng `toISOString()`, là ngày có thật. */
function serverTime(serverNow: unknown): number | null {
  if (typeof serverNow !== 'string' || !ISO_INSTANT.test(serverNow)) return null;
  const server = Date.parse(serverNow);
  return Number.isFinite(server) ? server : null;
}

/**
 * Giờ máy chạy trước giờ máy chủ bao nhiêu ms, đo theo lúc gửi yêu cầu (`sentAt`, giờ máy) và `serverNow` (giờ máy chủ lúc xử
 * lý): đo lúc gửi thì mọi bản sửa làm sau lúc gửi (chờ phản hồi, tab khác) dời ra sau bản máy chủ vừa lưu, không bị mất.
 * `serverNow` thiếu, không phải giờ ISO, hoặc lệch quá `CLOCK_OFFSET_MAX_MS` thì `null` (giữ độ lệch cũ); máy không chạy trước
 * quá `FUTURE_STAMP_SLACK_MS` thì 0.
 */
export function clockOffset(serverNow: unknown, sentAt: Date): number | null {
  const server = serverTime(serverNow);
  if (server === null) return null;
  const offset = sentAt.getTime() - server;
  if (Math.abs(offset) > CLOCK_OFFSET_MAX_MS) return null;
  return offset > FUTURE_STAMP_SLACK_MS ? offset : 0;
}

/** `a` muộn hơn `b` (thiếu = sớm nhất). */
const afterStamp = (a: string | undefined, b: string | undefined) =>
  a !== undefined && (b === undefined || Date.parse(a) > Date.parse(b));

/** Dời dấu sửa của máy này trong mọi gói (trừ gói chỉ đọc) của `docs`. */
function shiftDocs(docs: Map<string, GameDoc>, s: Session, deviceId: string, range: StampRange, offset: number): void {
  for (const [id, doc] of docs) {
    if (!s.readOnly.has(id)) docs.set(id, shiftOwnStamps(doc, deviceId, range, offset));
  }
}

/**
 * Gói của một hồ sơ trên máy, cho Bảng tuần (engagement design §7). Chỉ đọc, kể cả các phần bên trong: đây là gói của phiên,
 * đổi chỉ qua các hành động ở trên (kiểu `Readonly` chặn gán trường cấp một; `DeepReadonly` làm mảng thành `readonly` nên không
 * đưa được vào các hàm luật của `@study/content`). Không phản ứng: người gọi đọc lại khi `progress.profiles` đổi (mỗi lần dựng
 * lại trạng thái, kể cả khi nhận gói đồng bộ).
 */
export function profileDoc(profileId: string): Readonly<GameDoc> | null {
  return session?.view.docs.get(profileId) ?? null;
}

/**
 * Nhận gói đã gộp từ máy chủ (Yêu cầu 8.2): hồ sơ đã có thì gộp bằng `mergeProgress`, hồ sơ mới (từ máy khác) thì thêm vào
 * máy nếu còn chỗ (`MAX_PROFILES`), không đổi hồ sơ đang chơi. Hồ sơ đã xoá trên máy này, gói chỉ đọc thì bỏ qua. Trả
 * `newer` khi có gói của bản game mới hơn (cần cập nhật game). Có `clock` (giờ máy chủ, lúc gửi) thì lưu độ lệch giờ
 * (`clockOffset`) và, khi máy chạy trước, dời mọi dấu sửa do máy này ghi mà chưa dời (sau `clockShiftedTo`) trong mọi gói trên
 * máy (trừ gói chỉ đọc) theo độ lệch trước khi gộp (engagement design §2.1, cách (a)). Máy chủ cũ không gửi `serverNow` thì
 * giữ như cũ.
 */
export async function receiveSyncedDocs(
  docs: readonly unknown[],
  clock?: { serverNow?: unknown; sentAt: Date },
): Promise<{ newer: boolean }> {
  const s = requireSession();
  let newer = false;
  const parsed: GameDoc[] = [];
  // Dấu sửa ở tương lai kẹp về giờ máy chủ khi đọc được và độ lệch hợp lý, không thì giờ máy (engagement design §2.1)
  const offset = clock ? clockOffset(clock.serverNow, clock.sentAt) : null;
  const readAt = offset === null ? now() : new Date(serverTime(clock!.serverNow)!);
  const at = now().toISOString();
  for (const raw of docs) {
    const doc = migrateProgress(raw, readAt);
    if (doc === 'newer') newer = true;
    else if (doc !== 'invalid') parsed.push(toGameDoc(doc));
  }
  const claimAt = new Date(at);
  await apply((view) => {
    if (offset !== null) {
      // Dời mọi dấu của máy này ghi sau mốc đã dời tới giờ này, rồi dời mốc lên; mốc không lùi (đồng hồ chỉnh lại) để không
      // dời hai lần một dấu
      const device = { ...view.device };
      if (offset > 0) shiftDocs(view.docs, s, device.deviceId, { after: device.clockShiftedTo, upTo: at }, offset);
      delete device.clockOffsetMs;
      if (offset > 0) device.clockOffsetMs = offset;
      if (afterStamp(at, device.clockShiftedTo)) device.clockShiftedTo = at;
      view.device = device;
    }
    for (const doc of parsed) {
      const id = doc.profileId;
      if (Object.hasOwn(view.device.deleted, id) || s.readOnly.has(id)) continue;
      const have = view.docs.get(id);
      // Gộp xong mới đủ nhiệm vụ (mỗi máy một nửa) thì nhận rương ngay trong lần lưu này (learning-loop design §5.2)
      if (have) view.docs.set(id, withRewards(mergeProgress(have, doc), claimAt));
      else if (view.device.profileIds.length < MAX_PROFILES) {
        view.docs.set(id, withRewards(doc, claimAt));
        view.device = { ...view.device, profileIds: [...view.device.profileIds, id] };
      }
    }
  }, 'now');
  return { newer };
}

/**
 * Hồ sơ đã bị xoá ở máy khác mà người lớn chọn giữ trên máy này (CC-13): chép sang mã hồ sơ mới (thành hồ sơ chỉ trên máy,
 * lần đồng bộ sau gửi lên như hồ sơ mới), giữ biệt danh, đảo gần nhất, hồ sơ đang chơi; mã cũ đánh dấu xoá trên máy.
 */
export async function detachProfile(profileId: string): Promise<string | null> {
  const s = requireSession();
  if (!s.view.docs.has(profileId)) return null;
  const fresh = s.newId();
  const at = now().toISOString();
  const move = <T>(record: Record<string, T>) =>
    Object.fromEntries(Object.entries(record).map(([id, value]) => [id === profileId ? fresh : id, value]));
  await apply((view) => {
    const doc = view.docs.get(profileId);
    if (!doc) return;
    view.docs.set(fresh, { ...doc, profileId: fresh });
    const device = view.device;
    view.device = {
      ...device,
      profileIds: device.profileIds.map((id) => (id === profileId ? fresh : id)),
      nicknames: move(device.nicknames),
      lastSubject: move(device.lastSubject),
      playExtra: move(device.playExtra),
      typingClock: move(device.typingClock),
      activeProfileId: device.activeProfileId === profileId ? fresh : device.activeProfileId,
      deleted: { ...device.deleted, [profileId]: at },
    };
    settle(s, view);
  }, 'now');
  return fresh;
}

/** Đánh dấu đã nhắc "Thêm vào màn hình chính" trên Safari (CC-6, một lần mỗi máy). */
export async function markSafariSaveShown(): Promise<void> {
  const s = requireSession();
  if (s.view.device.hints.safariSaveShown) return;
  void apply((view) => {
    view.device = { ...view.device, hints: { safariSaveShown: true } };
  }, 'soon');
}
