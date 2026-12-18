import {
  PROGRESS_SCHEMA,
  emptyProgress,
  isDayKey,
  isIslandId,
  isSubject,
  migrateProgress,
  type AgeGroup,
  type DayKey,
  type IslandId,
  type ProgressDoc,
  type Subject,
} from '@study/content';
import { deviceFileStore, type Db, type FileStore } from '../db';
import { storageName } from '../preview/draftPreview';
import { DEFAULT_RATE, defaultSettings, parseSettings, type Settings } from '../settings';

/** Gói tiến độ của game: cài đặt là `Settings` của game. */
export type GameDoc = ProgressDoc<Settings>;

/** Trạng thái riêng của máy, không đồng bộ (design §3.2). */
export interface DeviceStateV1 {
  schema: 1;
  /** UUID ngẫu nhiên, không gắn phần cứng. */
  deviceId: string;
  /** Thứ tự ở màn chọn hồ sơ, tối đa `MAX_PROFILES` (CC-2). */
  profileIds: string[];
  activeProfileId: string | null;
  /** Biệt danh chỉ lưu trên máy, không vào gói đồng bộ (CC-3). */
  nicknames: Record<string, string>;
  hints: { safariSaveShown: boolean };
  /**
   * Đảo bộ từ chơi gần nhất của từng hồ sơ (CC-13): Từ của ngày, Thử thách tuần, mặc định "Tên quân" đọc trường này. Không
   * gồm đảo cờ (spec `chess` design §2.2).
   */
  lastSubject: Record<string, Subject>;
  /**
   * Đảo chơi gần nhất kể cả đảo cờ, theo hồ sơ (spec `chess` CH-Q42 câu 2): nút "Chơi" / "Tiếp tục" ở trang chủ, việc "màn"
   * của nhiệm vụ. Chỉ trên máy. Bản lưu trước khi có trường này: trống.
   */
  lastIsland: Record<string, IslandId>;
  /** Phút Mầm được chơi thêm sau cổng phụ huynh, theo hồ sơ, chỉ còn trong ngày ghi (CC-26). Chỉ trên máy. */
  playExtra: Record<string, PlayExtra>;
  /** Đồng hồ Luyện gõ của Chồi theo hồ sơ (phase-2 design §2.5, A-3): công tắc và kỷ lục giờ từng bài. Chỉ trên máy. */
  typingClock: Record<string, TypingClock>;
  /**
   * Hồ sơ đã xoá trên máy này (mã → lúc xoá), để lần gộp với file / bộ nhớ của tab khác không làm hồ sơ sống lại (CC-19).
   * Giữ mãi: mã hồ sơ là UUID ngẫu nhiên nên không bao giờ dùng lại, mỗi dấu chỉ khoảng 70 byte và việc xoá hồ sơ hiếm
   * (sau cổng phụ huynh). Chỉ trên máy, không vào gói đồng bộ.
   */
  deleted: Record<string, string>;
  /**
   * Lúc quên các dấu xoá (đăng nhập lại sau "Xoá dữ liệu trên máy này", mvp-accounts): khi gộp với tab khác, dấu xoá cũ hơn
   * mốc này bị bỏ để hồ sơ nhận lại từ máy chủ không bị tab còn giữ dấu cũ xoá lần nữa.
   */
  forgotDeletedAt?: string;
  /**
   * Giờ máy chạy trước giờ máy chủ bao nhiêu ms, đo ở lần đồng bộ gần nhất có `serverNow` (engagement design §2.1). Gói gửi lên
   * dời dấu sửa theo số này, kể cả khi phản hồi của lần trước bị mất. Thiếu = máy không chạy trước. Chỉ trên máy.
   */
  clockOffsetMs?: number;
  /**
   * Mốc "đã dời tới đâu" (giờ máy, ISO): mọi dấu sửa do máy này ghi không muộn hơn mốc này đã được dời theo độ lệch (hoặc ghi
   * lúc đồng hồ đúng); dấu muộn hơn thì chưa. Để không dời một dấu hai lần. Thiếu = chưa dời lần nào. Chỉ trên máy.
   */
  clockShiftedTo?: string;
}

/**
 * Đồng hồ Luyện gõ của một hồ sơ. Không nằm trong gói đồng bộ: gói 4 không có trường cho kỷ lục giờ của bài, thêm trường
 * là phải nâng gói (phase-2 design §3.1).
 */
export interface TypingClock {
  /** Công tắc "Đếm giờ" (mặc định tắt). */
  on: boolean;
  /** Mã bài → thời gian gõ nhanh nhất (ms). */
  best: Record<string, number>;
}

/** Phút chơi thêm của một hồ sơ trong một ngày. */
export interface PlayExtra {
  day: DayKey;
  minutes: number;
}

/** Số hồ sơ tối đa trên một máy (CC-2). */
export const MAX_PROFILES = 4;
/** Độ dài biệt danh tối đa (CC-3). */
export const NICKNAME_MAX = 12;
/** Phiên bản `DeviceStateV1` bản này hiểu; lớn hơn là của bản game mới hơn: chỉ đọc, không ghi đè. */
export const DEVICE_STATE_SCHEMA = 1;
/**
 * Mã dòng trong `progress_corrupt` giữ bản gốc `device_state` không đọc được (Yêu cầu 8.2). Không trùng mã hồ sơ được
 * vì mã hồ sơ là UUID; dùng lại bảng có sẵn để không phải thêm bước chuyển phiên bản DB.
 */
export const DEVICE_STATE_BACKUP_ID = 'device_state';
/** Khoá cài đặt của bản trước khi có hồ sơ (CC-4). */
export const LEGACY_SETTINGS_KEY = 'tomo.settings.v1';
/** Hình đại diện khi hồ sơ được tạo tự động (chép từ bản cũ, gói hỏng); người chơi đổi được ở màn sửa hồ sơ. */
export const DEFAULT_AVATAR = 'tomo';
/** Kênh báo giữa các tab cùng máy (design §3.4). */
export const CHANNEL_NAME = 'tomo-progress';
/** Tên khoá Web Locks: mọi lần lưu file tiến độ của mọi tab chạy lần lượt dưới khoá này. */
export const LOCK_NAME = 'tomo-progress';

type Obj = Record<string, unknown>;
const isObj = (value: unknown): value is Obj => value !== null && typeof value === 'object' && !Array.isArray(value);

/** UUID v4. `randomUUID` chỉ có trên https / localhost; mở bằng IP trong mạng nhà (http) thì tự ghép từ `getRandomValues`. */
export function newId(source: Pick<Crypto, 'getRandomValues'> & Partial<Pick<Crypto, 'randomUUID'>> = crypto): string {
  if (source.randomUUID) return source.randomUUID();
  const bytes = source.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Biệt danh đã gọt: bỏ khoảng trắng hai đầu, tối đa 12 ký tự. */
export function cleanNickname(nickname: string | undefined): string {
  return [...(nickname ?? '').trim()].slice(0, NICKNAME_MAX).join('');
}

export function emptyDeviceState(deviceId: string): DeviceStateV1 {
  return {
    schema: 1,
    deviceId,
    profileIds: [],
    activeProfileId: null,
    nicknames: {},
    hints: { safariSaveShown: false },
    lastSubject: {},
    lastIsland: {},
    playExtra: {},
    typingClock: {},
    deleted: {},
  };
}

/** Phút chơi thêm của hồ sơ trong `day`; ghi của ngày khác (hoặc chưa có) là 0 (CC-26). */
export function extraMinutesOn(state: Pick<DeviceStateV1, 'playExtra'>, profileId: string, day: DayKey): number {
  const extra = state.playExtra[profileId];
  return extra?.day === day ? extra.minutes : 0;
}

/** Đọc `device_state` đã lưu; không đọc được (thiếu `deviceId`, JSON hỏng) thì `null`. Trường khác hỏng thì lấy trống. */
export function parseDeviceState(raw: unknown): DeviceStateV1 | null {
  if (!isObj(raw) || typeof raw.deviceId !== 'string' || raw.deviceId === '') return null;
  const state = emptyDeviceState(raw.deviceId);
  if (Array.isArray(raw.profileIds)) {
    state.profileIds = [...new Set(raw.profileIds.filter((id): id is string => typeof id === 'string'))];
  }
  if (typeof raw.activeProfileId === 'string') state.activeProfileId = raw.activeProfileId;
  if (isObj(raw.nicknames)) {
    for (const [id, name] of Object.entries(raw.nicknames))
      if (typeof name === 'string') state.nicknames[id] = cleanNickname(name);
  }
  state.hints.safariSaveShown = isObj(raw.hints) && raw.hints.safariSaveShown === true;
  if (isObj(raw.lastSubject)) {
    for (const [id, subject] of Object.entries(raw.lastSubject)) {
      if (isSubject(subject)) state.lastSubject[id] = subject;
    }
  }
  if (isObj(raw.lastIsland)) {
    for (const [id, island] of Object.entries(raw.lastIsland)) if (isIslandId(island)) state.lastIsland[id] = island;
  }
  // Bản lưu trước CC-26 không có `playExtra`: coi như chưa mở thêm phút nào.
  if (isObj(raw.playExtra)) {
    for (const [id, extra] of Object.entries(raw.playExtra)) {
      if (isObj(extra) && isDayKey(extra.day) && Number.isInteger(extra.minutes) && (extra.minutes as number) > 0) {
        state.playExtra[id] = { day: extra.day, minutes: extra.minutes as number };
      }
    }
  }
  // Bản lưu trước phase-2 việc 4 không có `typingClock`: đồng hồ tắt, chưa có kỷ lục giờ.
  if (isObj(raw.typingClock)) {
    for (const [id, clock] of Object.entries(raw.typingClock)) {
      if (!isObj(clock)) continue;
      const best = Object.entries(isObj(clock.best) ? clock.best : {}).filter(
        (entry): entry is [string, number] => Number.isFinite(entry[1]) && (entry[1] as number) > 0,
      );
      state.typingClock[id] = { on: clock.on === true, best: Object.fromEntries(best) };
    }
  }
  if (isObj(raw.deleted)) {
    for (const [id, at] of Object.entries(raw.deleted)) if (typeof at === 'string') state.deleted[id] = at;
  }
  if (typeof raw.forgotDeletedAt === 'string') state.forgotDeletedAt = raw.forgotDeletedAt;
  const offset = raw.clockOffsetMs;
  if (typeof offset === 'number' && Number.isFinite(offset) && offset > 0) state.clockOffsetMs = offset;
  const shiftedTo = raw.clockShiftedTo;
  if (typeof shiftedTo === 'string' && Number.isFinite(Date.parse(shiftedTo))) state.clockShiftedTo = shiftedTo;
  return state;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const isNewerDeviceState = (parsed: unknown) =>
  isObj(parsed) && typeof parsed.schema === 'number' && parsed.schema > DEVICE_STATE_SCHEMA;

export type StoredDeviceState =
  | { kind: 'none' }
  | { kind: 'ok'; state: DeviceStateV1 }
  /** Của bản game mới hơn: đọc tạm phần hiểu được (`state`, có thể không có), không bao giờ ghi đè `raw`. */
  | { kind: 'newer'; state: DeviceStateV1 | null; raw: string }
  | { kind: 'invalid'; raw: string };

/** Dòng `device_state` đã lưu, không ghi gì. */
export async function readDeviceRow(db: Db): Promise<StoredDeviceState> {
  const row = await db.get<{ doc: string }>('SELECT doc FROM device_state WHERE id = 1');
  if (!row) return { kind: 'none' };
  const parsed = parseJson(row.doc);
  const state = parseDeviceState(parsed);
  if (isNewerDeviceState(parsed)) return { kind: 'newer', state, raw: row.doc };
  return state ? { kind: 'ok', state } : { kind: 'invalid', raw: row.doc };
}

/** `device_state` đã lưu (hoặc `null` khi chưa có / hỏng), không ghi gì. Bản mới hơn trả phần đọc được. */
export async function readDeviceState(db: Db): Promise<DeviceStateV1 | null> {
  const row = await readDeviceRow(db);
  return row.kind === 'ok' || row.kind === 'newer' ? row.state : null;
}

/** Ghi `device_state`. Dòng đang lưu là của bản game mới hơn thì không ghi đè, trả `false` (như gói tiến độ, Yêu cầu 9.5). */
export async function saveDeviceState(db: Db, state: DeviceStateV1): Promise<boolean> {
  return db.transaction(async () => {
    if ((await readDeviceRow(db)).kind === 'newer') return false;
    await db.run('INSERT OR REPLACE INTO device_state (id, doc) VALUES (1, ?)', [JSON.stringify(state)]);
    return true;
  });
}

/** Chép nguyên văn `device_state` của bản mới hơn từ file tab khác (như `saveRawProgress`). */
export async function saveRawDeviceState(db: Db, raw: string): Promise<void> {
  await db.run('INSERT OR REPLACE INTO device_state (id, doc) VALUES (1, ?)', [raw]);
}

/** Một bản gốc không đọc được đã giữ lại (Yêu cầu 8.2). */
export interface CorruptRow {
  profile_id: string;
  raw: string;
  saved_at: string;
}

export async function readCorruptRows(db: Db): Promise<CorruptRow[]> {
  return db.all<CorruptRow>('SELECT profile_id, raw, saved_at FROM progress_corrupt ORDER BY rowid');
}

/**
 * Giữ một bản gốc không đọc được vào `progress_corrupt`; đã có đúng bản đó (cùng mã, cùng nội dung) thì thôi. Dùng cả khi
 * gộp file tab khác: tab này lưu cả file nên phải mang theo các bản gốc tab kia đã giữ.
 */
export async function keepCorrupt(db: Db, row: CorruptRow): Promise<void> {
  const params = [row.profile_id, row.raw];
  if (await db.get('SELECT 1 FROM progress_corrupt WHERE profile_id = ? AND raw = ?', params)) return;
  await db.run('INSERT INTO progress_corrupt (profile_id, raw, saved_at) VALUES (?, ?, ?)', [...params, row.saved_at]);
}

export interface LoadedDeviceState {
  state: DeviceStateV1;
  /** `device_state` của bản game mới hơn: dùng tạm trong phiên, không bao giờ ghi đè. */
  readOnly: boolean;
}

/**
 * Trạng thái máy khi mở app: chưa có thì tạo `deviceId` mới. Hỏng (JSON hỏng, thiếu `deviceId`) thì giữ bản gốc trong
 * `progress_corrupt` (mã `DEVICE_STATE_BACKUP_ID`), `console.warn` không kèm nội dung, rồi tạo mới (Yêu cầu 8.2). Danh sách
 * hồ sơ khớp lại với bảng `progress`: bỏ mã không còn gói, thêm gói chưa có trong danh sách để không mất hồ sơ nào.
 */
export async function loadDeviceState(
  db: Db,
  makeId: () => string = newId,
  now = new Date(),
): Promise<LoadedDeviceState> {
  const saved = await readDeviceRow(db);
  const state = (saved.kind === 'ok' || saved.kind === 'newer' ? saved.state : null) ?? emptyDeviceState(makeId());
  const rows = await db.all<{ profile_id: string }>('SELECT profile_id FROM progress ORDER BY rowid');
  const stored = rows.map((row) => row.profile_id);
  const profileIds = [
    ...state.profileIds.filter((id) => stored.includes(id)),
    ...stored.filter((id) => !state.profileIds.includes(id)),
  ];
  const next = { ...state, profileIds };
  if (next.activeProfileId !== null && !profileIds.includes(next.activeProfileId)) next.activeProfileId = null;
  if (saved.kind === 'newer') return { state: next, readOnly: true };
  if (saved.kind === 'invalid') {
    await db.transaction(async () => {
      await keepCorrupt(db, { profile_id: DEVICE_STATE_BACKUP_ID, raw: saved.raw, saved_at: now.toISOString() });
      await saveDeviceState(db, next);
    });
    console.warn('[progress] Trạng thái máy không đọc được; đã giữ bản gốc và tạo mới.');
  } else if (saved.kind === 'none' || JSON.stringify(next) !== JSON.stringify(saved.state)) {
    await saveDeviceState(db, next);
  }
  return { state: next, readOnly: false };
}

/** Cài đặt trong gói đọc theo `Settings` của game; nhóm tuổi theo `profile` (một nguồn duy nhất cho nhóm tuổi). */
export function toGameDoc(doc: ProgressDoc): GameDoc {
  const { updatedAt, updatedBy } = doc.settings;
  const settings = { ...parseSettings(doc.settings), ageGroup: doc.profile.ageGroup, updatedAt, updatedBy };
  return { ...doc, settings };
}

export interface NewProfileInit {
  profileId: string;
  deviceId: string;
  now: Date;
  ageGroup: AgeGroup;
  avatar: string;
  /** Không truyền thì cài đặt mặc định theo nhóm tuổi (tốc độ đọc Mầm 0,8×). */
  settings?: Settings;
}

/** Gói trống của một hồ sơ mới. */
export function newProfileDoc(init: NewProfileInit): GameDoc {
  const settings = init.settings ?? { ...defaultSettings(), rate: DEFAULT_RATE[init.ageGroup] };
  return emptyProgress({ ...init, settings: { ...settings, ageGroup: init.ageGroup } });
}

export type StoredProgress =
  | { id: string; kind: 'ok'; doc: GameDoc }
  /** Gói của bản game mới hơn: đọc tạm được phần hiểu được, không bao giờ ghi đè (Yêu cầu 9.5). */
  | { id: string; kind: 'newer'; doc: GameDoc; raw: string }
  | { id: string; kind: 'invalid'; raw: string };

/** Đọc phần hiểu được của gói bản mới hơn để vẫn chơi được trong phiên (không lưu). Không đọc được thì gói trống. */
function readNewer(id: string, parsed: unknown, deviceId: string, now: Date): GameDoc {
  const doc = migrateProgress({ ...(parsed as Obj), schema: PROGRESS_SCHEMA }, now);
  if (typeof doc === 'object') return toGameDoc(doc);
  return newProfileDoc({ profileId: id, deviceId, now, ageGroup: 'choi', avatar: DEFAULT_AVATAR });
}

/** Đọc mọi dòng `progress` theo thứ tự thêm, không ghi gì. */
export async function readProgressRows(db: Db, ctx: { deviceId: string; now: Date }): Promise<StoredProgress[]> {
  const rows = await db.all<{ profile_id: string; doc: string }>('SELECT profile_id, doc FROM progress ORDER BY rowid');
  return rows.map(({ profile_id: id, doc: raw }) => {
    const parsed = parseJson(raw);
    const result = migrateProgress(parsed, ctx.now);
    if (result === 'newer') return { id, kind: 'newer', doc: readNewer(id, parsed, ctx.deviceId, ctx.now), raw };
    // Gói đọc được nhưng mang mã khác dòng của nó cũng coi là hỏng: không để hai dòng cùng một hồ sơ
    if (result === 'invalid' || result.profileId !== id) return { id, kind: 'invalid', raw };
    return { id, kind: 'ok', doc: toGameDoc(result) };
  });
}

export interface LoadedProfile {
  id: string;
  doc: GameDoc;
  readOnly: boolean;
}

/**
 * Đọc mọi hồ sơ khi mở app (design §3.5 bước 3). Gói hỏng: chép bản gốc vào `progress_corrupt`, thay bằng gói trống cùng
 * mã, `console.warn` chỉ có mã hồ sơ (không có nội dung, Yêu cầu 8.2).
 */
export async function loadProfiles(db: Db, ctx: { deviceId: string; now: Date }): Promise<LoadedProfile[]> {
  const out: LoadedProfile[] = [];
  for (const row of await readProgressRows(db, ctx)) {
    if (row.kind !== 'invalid') {
      out.push({ id: row.id, doc: row.doc, readOnly: row.kind === 'newer' });
      continue;
    }
    const doc = newProfileDoc({ profileId: row.id, ...ctx, ageGroup: 'choi', avatar: DEFAULT_AVATAR });
    const at = ctx.now.toISOString();
    await db.transaction(async () => {
      await db.run('INSERT INTO progress_corrupt (profile_id, raw, saved_at) VALUES (?, ?, ?)', [row.id, row.raw, at]);
      await db.run('UPDATE progress SET doc = ?, updated_at = ? WHERE profile_id = ?', [
        JSON.stringify(doc),
        at,
        row.id,
      ]);
    });
    console.warn(`[progress] Gói tiến độ của hồ sơ ${row.id} không đọc được; đã giữ bản gốc và tạo gói trống.`);
    out.push({ id: row.id, doc, readOnly: false });
  }
  return out;
}

/**
 * Ghi gói của một hồ sơ. Dòng đang lưu là gói của bản game mới hơn (vd. tab khác chạy bản mới) thì không ghi đè, trả
 * `false` (Yêu cầu 9.5).
 */
export async function saveProgress(db: Db, doc: GameDoc, now: Date): Promise<boolean> {
  return db.transaction(async () => {
    const row = await db.get<{ doc: string }>('SELECT doc FROM progress WHERE profile_id = ?', [doc.profileId]);
    if (row && migrateProgress(parseJson(row.doc), now) === 'newer') return false;
    const params = [JSON.stringify(doc), now.toISOString(), doc.profileId];
    if (row) await db.run('UPDATE progress SET doc = ?, updated_at = ? WHERE profile_id = ?', params);
    else await db.run('INSERT INTO progress (doc, updated_at, profile_id) VALUES (?, ?, ?)', params);
    return true;
  });
}

/**
 * Chép nguyên văn gói bản mới hơn từ file của tab khác vào DB của tab này: tab này lưu cả file DB nên phải mang theo bản
 * mới, nếu không lần lưu sau của tab này sẽ ghi đè mất nó.
 */
export async function saveRawProgress(db: Db, profileId: string, raw: string, now: Date): Promise<void> {
  await db.run('INSERT OR REPLACE INTO progress (profile_id, doc, updated_at) VALUES (?, ?, ?)', [
    profileId,
    raw,
    now.toISOString(),
  ]);
}

export async function deleteProgress(db: Db, profileId: string): Promise<void> {
  await db.run('DELETE FROM progress WHERE profile_id = ?', [profileId]);
}

/** Cài đặt của bản cũ (CC-4); không có khoá thì `null`. JSON hỏng vẫn trả cài đặt mặc định để hồ sơ đầu vẫn được tạo. */
export function readLegacySettings(storage: Pick<Storage, 'getItem'> | null): Settings | null {
  const raw = storage?.getItem(LEGACY_SETTINGS_KEY) ?? null;
  return raw === null ? null : parseSettings(parseJson(raw));
}

/** Lỗi hết chỗ khi lưu (IndexedDB / Safari báo mã 22). */
export function isQuotaError(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'QuotaExceededError' || error.code === 22);
}

/** Tin báo giữa các tab: tab gửi đã lưu file DB; `deleted` là hồ sơ vừa xoá (để tab kia không giữ lại khi gộp). */
export interface SavedMessage {
  type: 'saved';
  deleted: string[];
}

export interface ProgressChannel {
  post(message: SavedMessage): void;
  listen(handler: (message: SavedMessage) => void): void;
  close(): void;
}

type ChannelCtor = new (name: string) => Pick<BroadcastChannel, 'postMessage' | 'close' | 'onmessage'>;

/** `BroadcastChannel('tomo-progress')`; trình duyệt / môi trường không có thì `null` (chỉ mất phần gộp giữa các tab). */
export function openChannel(
  Ctor: ChannelCtor | null = (globalThis as { BroadcastChannel?: ChannelCtor }).BroadcastChannel ?? null,
): ProgressChannel | null {
  if (!Ctor) return null;
  const channel = new Ctor(storageName(CHANNEL_NAME));
  return {
    post: (message) => channel.postMessage(message),
    listen(handler) {
      channel.onmessage = (event: MessageEvent) => {
        const data: unknown = event.data;
        if (isObj(data) && data.type === 'saved') {
          handler({
            type: 'saved',
            deleted: Array.isArray(data.deleted) ? data.deleted.filter((id) => typeof id === 'string') : [],
          });
        }
      };
    },
    close: () => channel.close(),
  };
}

/**
 * Mở bản DB mà tab khác vừa lưu (đọc file, không đụng DB của tab này); chưa có file thì `null`. Người gọi phải `close()`
 * khi đọc xong (sql.js giữ cả file trong bộ nhớ WASM).
 */
export async function openSavedFile(store: FileStore = deviceFileStore()): Promise<Db | null> {
  const data = await store.load();
  if (!data) return null;
  const { openSqlJs } = await import('../db/sqljs');
  return openSqlJs({ data });
}

/** Chạy `fn` khi giữ khoá chung của mọi tab; trả kết quả của `fn`. */
export type ProgressLock = <T>(fn: () => Promise<T>) => Promise<T>;

/**
 * Khoá giữa các tab bằng Web Locks (`navigator.locks`). Trình duyệt không có (Safari < 15.4) thì chạy luôn: trong một tab
 * các lần lưu vẫn lần lượt (hàng ghi của store), chỉ còn khả năng hai tab lưu chen nhau.
 */
export function webLock(locks: Pick<LockManager, 'request'> | undefined = globalThis.navigator?.locks): ProgressLock {
  if (!locks) return (fn) => fn();
  return (fn) => locks.request(storageName(LOCK_NAME), () => fn());
}

/** Xin trình duyệt lưu bền (Yêu cầu 8.5). Không có / bị từ chối / lỗi thì thôi, không ảnh hưởng luồng chơi. */
export async function requestPersist(storage: Partial<Pick<StorageManager, 'persist'>> | undefined): Promise<void> {
  try {
    await storage?.persist?.();
  } catch {
    // Trình duyệt từ chối: dữ liệu vẫn lưu bình thường, chỉ có thể bị xoá khi máy thiếu chỗ
  }
}
