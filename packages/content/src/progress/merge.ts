import {
  schemaOf,
  type DecorState,
  type DeviceCounters,
  type EditStamp,
  type EnergyState,
  type Iso,
  type ItemCounter,
  type LevelProgress,
  type Mission,
  type ProgressDoc,
  type ReviewCounters,
  type RewardClaim,
  type SkipResult,
  type TypingBest,
  SETTINGS_V4_KEYS,
  SETTINGS_V4_SCHEMA,
  SETTINGS_V6_KEYS,
  SETTINGS_V6_SCHEMA,
  validTypingBest,
} from './types.js';

/** JSON với khoá sắp xếp, để so hai giá trị bằng nhau về nội dung mà khác thứ tự khoá. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, inner]) => `${JSON.stringify(key)}:${canonical(inner)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** So hai thời điểm theo thời gian thật (múi giờ khác nhau vẫn đúng); bằng nhau hoặc không đọc được thì so chuỗi. */
export function compareIso(a: Iso, b: Iso): number {
  const diff = Date.parse(a) - Date.parse(b);
  return diff ? Math.sign(diff) : compareText(a, b);
}

const earlier = (a: Iso, b: Iso) => (compareIso(a, b) <= 0 ? a : b);

/**
 * Bản sửa sau cùng; cùng thời điểm thì `updatedBy` lớn hơn; vẫn bằng thì so nội dung, để thứ tự gộp không đổi kết quả.
 */
function latest<T extends EditStamp>(a: T, b: T): T {
  const order =
    compareIso(a.updatedAt, b.updatedAt) ||
    compareText(a.updatedBy, b.updatedBy) ||
    compareText(canonical(a), canonical(b));
  return order >= 0 ? a : b;
}

const union = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])].sort();

function mergeRecord<T>(a: Record<string, T>, b: Record<string, T>, both: (x: T, y: T) => T): Record<string, T> {
  const out: Record<string, T> = { ...a };
  for (const [key, value] of Object.entries(b)) {
    // Chỉ khoá của chính bản ghi: khoá trùng tên thuộc tính kế thừa (`constructor`, `toString`) không được đọc nhầm.
    const mine = Object.hasOwn(out, key) ? out[key] : undefined;
    out[key] = mine === undefined ? value : both(mine, value);
  }
  return out;
}

const max = (a: number, b: number) => Math.max(a, b);

const mergeLevel = (a: LevelProgress, b: LevelProgress): LevelProgress => ({
  bestStars: max(a.bestStars, b.bestStars) as LevelProgress['bestStars'],
  firstDoneAt: earlier(a.firstDoneAt, b.firstDoneAt),
});

const mergeItem = (a: ItemCounter, b: ItemCounter): ItemCounter => ({
  seen: max(a.seen, b.seen),
  wrong: max(a.wrong, b.wrong),
  lastDay: a.lastDay > b.lastDay ? a.lastDay : b.lastDay,
});

const mergeReview = (a: ReviewCounters, b: ReviewCounters): ReviewCounters => ({
  runs: max(a.runs, b.runs),
  cards: mergeRecord(a.cards, b.cards, max),
});

const mergeDays = (a: Record<string, string[]>, b: Record<string, string[]>) => mergeRecord(a, b, union);

/** Bộ đếm theo máy; trường gói 6 chỉ có mặt khi một bên có (gói giữ hình dạng, engagement design §2.1). */
function mergeCounters(a: DeviceCounters, b: DeviceCounters): DeviceCounters {
  const out: DeviceCounters = {
    plays: mergeRecord(a.plays, b.plays, max),
    items: mergeRecord(a.items, b.items, mergeItem),
    minutes: mergeRecord(a.minutes, b.minutes, max),
    hintsUsed: max(a.hintsUsed, b.hintsUsed),
    adHints: max(a.adHints, b.adHints),
    review: mergeReview(a.review, b.review),
  };
  const xp = mergeOptional(a.xp, b.xp, (x, y) => mergeRecord(x, y, max));
  const xpTotal = mergeOptional(a.xpTotal, b.xpTotal, max);
  const skipTries = mergeOptional(a.skipTries, b.skipTries, mergeDays);
  if (xp) out.xp = xp;
  if (xpTotal !== undefined) out.xpTotal = xpTotal;
  if (skipTries) out.skipTries = skipTries;
  return out;
}

/**
 * `tasks` của nhiệm vụ tạo sớm hơn. `done` là hợp của cả hai và **không** lọc theo `tasks` đã chọn: lọc làm mất tính kết
 * hợp (id bị bỏ ở lần gộp giữa có thể khớp `tasks` được chọn ở lần gộp sau). Chỗ đọc chỉ tính id có trong `tasks`.
 */
function mergeMission(a: Mission, b: Mission): Mission {
  const order = compareIso(a.createdAt, b.createdAt) || compareText(canonical(a.tasks), canonical(b.tasks));
  const chosen = order <= 0 ? a : b;
  return { createdAt: chosen.createdAt, tasks: chosen.tasks, done: union(a.done, b.done) };
}

/** Trường tuỳ chọn: thiếu ở một bên thì lấy bên kia (thiếu là phần tử trung hoà, nên vẫn kết hợp). */
function mergeOptional<T>(a: T | undefined, b: T | undefined, both: (x: T, y: T) => T): T | undefined {
  if (a === undefined) return b;
  return b === undefined ? a : both(a, b);
}

/**
 * Kỷ lục cao hơn: wpm cao hơn, bằng thì độ chính xác cao hơn (design §3.2); vẫn bằng thì lần lập sớm hơn, rồi so nội dung,
 * để thứ tự gộp không đổi kết quả.
 */
function mergeTypingBest(a: TypingBest, b: TypingBest): TypingBest {
  const order =
    a.wpm - b.wpm || a.accuracy - b.accuracy || compareIso(b.at, a.at) || compareText(canonical(a), canonical(b));
  return order >= 0 ? a : b;
}

/** Đồ thưởng: hợp, giữ lúc nhận sớm hơn; phòng: bản sửa sau cùng cả khối (design §7.1). */
const mergeDecor = (a: DecorState, b: DecorState): DecorState => ({
  bonus: mergeRecord(a.bonus, b.bonus, earlier),
  room: latest(a.room, b.room),
});

/**
 * Cùng một rương nhận ở hai máy (cùng khoá): giữ lần nhận sớm hơn (`at`, `hints`); cùng lúc thì ít Đèn Pin hơn. Chọn phần tử nhỏ
 * nhất theo một thứ tự toàn phần nên giao hoán, kết hợp, chạy lại không đổi, và kho Đèn Pin chỉ cộng một lần (learning-loop
 * design §3.2).
 *
 * `decor` (đồ của tuần, việc 9.2) tính riêng: mã nhỏ nhất (so chuỗi) trong các bản có đồ. Như vậy bản sớm hơn mà không có đồ
 * (vd. app bản #119 chưa có đồ của tuần) không làm mất đồ máy kia đã nhận và đã bày. Không lấy "đồ của bản sớm hơn" vì sau một
 * lần gộp không còn biết đồ thuộc lần nhận nào, gộp ba máy theo thứ tự khác sẽ ra khác (không kết hợp); "nhỏ nhất trong các
 * bản có đồ" thì giao hoán, kết hợp, chạy lại không đổi. Lấy mã nhỏ nhất chỉ để kết quả tất định: đồ đã có chỉ phụ thuộc
 * việc rương có đồ hay không (`weekDecorByClaim`), nên đừng "sửa" để ưu tiên một mã có nghĩa hơn.
 */
function firstClaim(a: RewardClaim, b: RewardClaim): RewardClaim {
  // Chọn bản giữ chỉ theo `at`, `hints` (không theo `decor`: `decor` của bản đã gộp có thể là của bản khác, so theo nó thì gộp
  // ba máy cùng `at` theo thứ tự khác sẽ ra khác). `at` bằng nhau theo chuỗi và `hints` bằng nhau thì hai bản như nhau ngoài
  // `decor`, chọn bản nào cũng được.
  const first = (compareIso(a.at, b.at) || a.hints - b.hints) <= 0 ? a : b;
  const decor = [a.decor, b.decor]
    .filter((d): d is string[] => d !== undefined && d.length > 0)
    .sort((x, y) => compareText(canonical(x), canonical(y)))[0];
  if (decor === first.decor || (decor === undefined && first.decor === undefined)) return first;
  if (decor !== undefined) return { ...first, decor };
  // Bản giữ có `decor` rỗng (gói cũ), không bản nào có đồ: bỏ trường `decor`
  const rest = { ...first };
  delete rest.decor;
  return rest;
}

const mergeClaims = (a: Record<string, RewardClaim>, b: Record<string, RewardClaim>) => mergeRecord(a, b, firstClaim);

/** Cùng một vùng vượt ở hai máy: giữ lần đạt sớm hơn; cùng lúc thì so nội dung (thứ tự toàn phần, engagement design §2.1). */
const firstSkip = (a: SkipResult, b: SkipResult): SkipResult =>
  (compareIso(a.at, b.at) || compareText(canonical(a), canonical(b))) <= 0 ? a : b;

const mergeSkips = (a: Record<string, SkipResult>, b: Record<string, SkipResult>) => mergeRecord(a, b, firstSkip);

/** Kỷ lục ngoài khoảng (lỗi hoặc gói giả) coi như không có, để không ở lại mãi khi gộp lấy số cao hơn (phase-2 P2-4). */
const typingBestOf = (doc: ProgressDoc<object>) =>
  doc.typingBest && validTypingBest(doc.typingBest) ? doc.typingBest : undefined;

/**
 * Ghi kết quả một lượt Thử thách tốc độ vào gói (phase-2 design §2.5): giữ kỷ lục cao hơn theo đúng luật gộp, nên ghi trên
 * máy rồi gộp với máy khác cho cùng một kết quả. Kết quả ngoài khoảng (`validTypingBest`) bị bỏ. Không sửa `doc`.
 */
export function recordTypingBest<S extends object>(doc: ProgressDoc<S>, result: TypingBest): ProgressDoc<S> {
  const best = mergeOptional(typingBestOf(doc), validTypingBest(result) ? result : undefined, mergeTypingBest);
  return best === undefined || best === doc.typingBest ? doc : { ...doc, typingBest: best };
}

/** Trường cài đặt mà app gửi gói `schema` không biết: app đó bỏ chúng khi đọc. */
export function unknownSettingKeys(schema: number): readonly string[] {
  return [
    ...(schema < SETTINGS_V4_SCHEMA ? SETTINGS_V4_KEYS : []),
    ...(schema < SETTINGS_V6_SCHEMA ? SETTINGS_V6_KEYS : []),
  ];
}

/**
 * Gói gửi lên từ app cũ hơn (`uploadSchema` là `schema` gốc của gói gửi lên): trường cài đặt mà app đó không biết
 * (`unknownSettingKeys`: gói 4 thì `SETTINGS_V4_KEYS`, gói 6 thì `SETTINGS_V6_KEYS`) lấy theo gói đang lưu, vì app cũ bỏ các
 * trường đó khi đọc; nếu không, một lần sửa cài đặt trên app cũ (sửa sau cùng, thắng cả khối) xoá giới hạn giờ / mục tiêu ngày
 * phụ huynh đặt ở máy mới (phase-2 P2-4). Gọi trước `mergeProgress(stored, …)`; dấu sửa của khối giữ nguyên.
 */
export function keepNewSettings<S extends object>(
  upload: ProgressDoc<S>,
  stored: ProgressDoc<S>,
  uploadSchema: number,
): ProgressDoc<S> {
  const settings: Record<string, unknown> = { ...upload.settings };
  const kept = stored.settings as Record<string, unknown>;
  for (const key of unknownSettingKeys(uploadSchema)) {
    if (Object.hasOwn(kept, key)) settings[key] = kept[key];
    else delete settings[key];
  }
  return { ...upload, settings: settings as ProgressDoc<S>['settings'] };
}

/**
 * Gộp hai gói của cùng một hồ sơ theo từng trường (mvp-progress design §5.2, CC-20; thẻ ôn theo bản sửa sau cùng, bộ đếm
 * lượt ôn theo max: review-srs design §3.3; `typingBest`, `decor`: phase-2 design §3.2; `claims`: learning-loop design §3.2;
 * `xp`, `skipTries`, `skips`, `energy`: engagement design §2.1). Giao hoán, kết hợp, gộp lại chính nó không đổi
 * (với gói đã chuẩn hoá: danh sách tăng dần, không trùng), nên máy và máy chủ gộp theo thứ tự nào cũng ra một kết quả.
 * Không cắt dữ liệu cũ ở đây (cắt khi ghi, `recordLevel`).
 */
export function mergeProgress<S extends object>(a: ProgressDoc<S>, b: ProgressDoc<S>): ProgressDoc<S> {
  if (a.profileId !== b.profileId) throw new Error('mergeProgress: hai gói khác profileId');
  const profile = latest(a.profile, b.profile);
  const merged: ProgressDoc<S> = {
    schema: schemaOf({ profile }),
    profileId: a.profileId,
    createdAt: earlier(a.createdAt, b.createdAt),
    profile,
    settings: latest(a.settings, b.settings),
    levels: mergeRecord(a.levels, b.levels, mergeLevel),
    activeDays: union(a.activeDays, b.activeDays),
    missions: mergeRecord(a.missions, b.missions, mergeMission),
    introSeen: a.introSeen || b.introSeen,
    hintGiftDays: union(a.hintGiftDays, b.hintGiftDays),
    byDevice: mergeRecord(a.byDevice, b.byDevice, mergeCounters),
    srs: mergeRecord(a.srs, b.srs, latest),
  };
  const typingBest = mergeOptional(typingBestOf(a), typingBestOf(b), mergeTypingBest);
  const decor = mergeOptional(a.decor, b.decor, mergeDecor);
  const claims = mergeOptional(a.claims, b.claims, mergeClaims);
  const skips = mergeOptional(a.skips, b.skips, mergeSkips);
  const energy = mergeOptional<EnergyState>(a.energy, b.energy, latest);
  if (typingBest) merged.typingBest = typingBest;
  if (decor) merged.decor = decor;
  if (claims) merged.claims = claims;
  if (skips) merged.skips = skips;
  if (energy) merged.energy = energy;
  return merged;
}
