import type { AgeGroup, GameKind, Subject } from '../types.js';

/** 'YYYY-MM-DD' theo lịch giờ máy, không theo UTC (CC-15). */
export type DayKey = string;
/** Thời điểm ISO 8601 có múi giờ. */
export type Iso = string;

/**
 * Phiên bản gói cao nhất bản này đọc được; bản sau thêm trường thì tăng số và thêm một bước vào `migrateProgress`.
 * Gói 3 có cùng trường với gói 2, chỉ hồ sơ Hạt mang số 3 để máy cũ thấy `'newer'` thay vì bỏ hồ sơ (alphabet AB-Q12).
 * Gói 4 khai báo một lần mọi trường của giai đoạn 2 (`typingBest`, `decor`, cài đặt mới), mọi hồ sơ đều mang số 4
 * (phase-2 design §3.2, X-2).
 * Gói 5 khai báo một lần mọi trường của learning-loop: thẻ ôn `ivl` / `ease` thay `step`, ba loại việc mới, `claims`
 * (learning-loop design §3.1, LL-Q4).
 * Gói 6 khai báo một lần mọi trường của engagement: Hạt Sáng theo máy (`xp`, `xpTotal`), lần thử vượt vùng (`skipTries`,
 * `skips`), Đèn Năng Lượng (`energy`), cài đặt `dailyGoal` / `energyOn` (engagement design §2, EN-Q27).
 */
export const PROGRESS_SCHEMA = 6;
/**
 * Mã một phần của lượt ôn: `review-<DayKey>-<lượt>-<phần>` (review-srs design §4.3); mã cũ `review-<DayKey>` của MVP vẫn
 * đọc được. Không ghi sao màn.
 */
export const REVIEW_PREFIX = 'review-';
/**
 * Mã lượt Thử thách tốc độ của Luyện gõ (phase-2 design §2.5): không ghi sao, không vào `levels`; kết quả là kỷ lục
 * `typingBest`.
 */
export const TYPING_SPEED_ID = 'typing-speed';

/**
 * Dấu thời điểm sửa để gộp theo "bản sửa sau cùng" (CC-20). `updatedBy` là `deviceId` của máy sửa.
 * Dùng `type` (không `interface`) để `{ … } & EditStamp` vẫn gán được cho `Record<string, unknown> & EditStamp`.
 */
export type EditStamp = {
  updatedAt: Iso;
  updatedBy: string;
};

/** Thông tin hồ sơ được đồng bộ. Không có biệt danh (CC-3): biệt danh chỉ lưu trên máy. */
export interface ProgressProfile extends EditStamp {
  ageGroup: AgeGroup;
  avatar: string;
}

export interface LevelProgress {
  bestStars: 1 | 2 | 3;
  firstDoneAt: Iso;
}

export interface ItemCounter {
  seen: number;
  wrong: number;
  lastDay: DayKey;
}

/** Bộ đếm theo từng máy của gói bản 1 (chỉ dùng làm đầu vào `migrateProgress`). */
export interface DeviceCountersV1 {
  /** levelId → số lần xong (chỉ màn thật). */
  plays: Record<string, number>;
  /** itemId → kết quả từng từ (CC-16). */
  items: Record<string, ItemCounter>;
  /** Phút chơi theo ngày (CC-18), giữ 30 ngày. */
  minutes: Record<DayKey, number>;
  /** Chỉ tăng; kho = 3 + |hintGiftDays| + Σ claims[*].hints + Σ adHints − Σ hintsUsed (Yêu cầu 12, learning-loop §5.3). */
  hintsUsed: number;
  /** Đèn Pin nhận từ quảng cáo có thưởng. */
  adHints: number;
}

/**
 * Bộ đếm gói 6 của một máy (engagement design §2): mỗi máy chỉ tăng phần của mình, nên gộp bằng max / hợp theo máy. Mọi trường
 * tuỳ chọn: thiếu = chưa có.
 */
export interface DeviceCountersV6 {
  /** Hạt Sáng theo ngày, giữ 30 ngày như `minutes`. */
  xp?: Record<DayKey, number>;
  /** Tổng Hạt Sáng máy này từng ghi. Chỉ tăng. */
  xpTotal?: number;
  /** Mã vùng đã thử vượt theo ngày (EN-Q22), tăng dần, không trùng; giữ 14 ngày. */
  skipTries?: Record<DayKey, string[]>;
}

/** Bộ đếm lượt ôn của một máy (review-srs design §3.1). */
export interface ReviewCounters {
  /** Tổng số lượt ôn máy này đã bắt đầu (xong phần 1). Chỉ tăng. Dùng để xoay trò (SR-Q5). */
  runs: number;
  /** Số thẻ đã ôn theo ngày (tính ở phần 1 của mỗi lượt), giữ 30 ngày. Dùng cho trần ngày (SR-Q3). */
  cards: Record<DayKey, number>;
}

/** Bộ đếm theo từng máy: mỗi máy chỉ tăng phần của mình, nên gộp bằng max theo máy, cộng khi hiển thị. */
export interface DeviceCounters extends DeviceCountersV1, DeviceCountersV6 {
  review: ReviewCounters;
}

/**
 * Thẻ ôn của một mục học (learning-loop design §2, §3.1). Chỉ có `LearnItem` (SR-Q6). Mọi số là số nguyên, để thẻ ghi ở
 * mọi máy và máy chủ giống hệt nhau.
 */
export interface SrsCard extends EditStamp {
  due: DayKey;
  /** Khoảng ngày hiện tại, 1…`IVL_MAX`. */
  ivl: number;
  /** Hệ số dễ, phần trăm `EASE_MIN`…`EASE_MAX`. */
  ease: number;
  /** Số lần quên (về 1 ngày). Dùng cho số liệu phụ huynh. */
  lapses: number;
  /** Loại thẻ; thiếu = 'item'. Câu, kana (SR-Q6) thêm sau bằng giá trị mới, không tăng schema: bản này giữ nguyên giá trị lạ. */
  kind?: string;
}

/** Thẻ ôn của gói 2…4 (review-srs design §3.1); chỉ còn dùng làm đầu vào `migrateProgress`. */
export interface SrsCardV4 extends EditStamp {
  /** Chỉ số trong `LEGACY_INTERVALS`. */
  step: number;
  due: DayKey;
  lapses: number;
  kind?: string;
}

/**
 * Một việc của nhiệm vụ. `stars` / `free` / `typing` có từ gói 5 (learning-loop design §4.1); mã chỉ phụ thuộc nội dung
 * việc, nên hai máy tạo cùng việc ra cùng mã.
 */
export type MissionTask =
  | { id: string; kind: 'level'; levelId: string }
  | { id: string; kind: 'review'; itemIds: string[] }
  | { id: string; kind: 'stars'; levelId: string }
  | { id: string; kind: 'free'; subject: Subject; game: GameKind }
  | { id: string; kind: 'typing'; levelId: string };

export interface Mission {
  createdAt: Iso;
  tasks: MissionTask[];
  /** Id task đã xong, sắp xếp tăng dần. */
  done: string[];
}

/** Gói tiến độ bản 1 (mvp-progress); chỉ còn dùng làm đầu vào `migrateProgress`. */
export interface ProgressDocV1<S extends object = Record<string, unknown>> {
  schema: 1;
  profileId: string;
  createdAt: Iso;
  profile: ProgressProfile;
  settings: S & EditStamp;
  levels: Record<string, LevelProgress>;
  /** Ngày học, tăng dần, không trùng (CC-14). */
  activeDays: DayKey[];
  /** Giữ 14 ngày gần nhất. */
  missions: Record<DayKey, Mission>;
  introSeen: boolean;
  /** Ngày nhóm Mầm đã nhận quà 1 Đèn Pin; gộp bằng hợp nên không nhân đôi quà. */
  hintGiftDays: DayKey[];
  byDevice: Record<string, DeviceCountersV1>;
}

/** Gói bản 2: thêm lịch ôn `srs` và bộ đếm lượt ôn của từng máy (review-srs design §3.1). */
export interface ProgressDocV2<S extends object = Record<string, unknown>> extends Omit<
  ProgressDocV1<S>,
  'schema' | 'byDevice'
> {
  schema: 2;
  byDevice: Record<string, DeviceCounters>;
  /** itemId → thẻ ôn. */
  srs: Record<string, SrsCardV4>;
}

/** Gói bản 3: cùng trường với bản 2; `schema` là 3 khi hồ sơ là Hạt, còn lại 2 (alphabet design §3.2). */
export interface ProgressDocV3<S extends object = Record<string, unknown>> extends Omit<ProgressDocV2<S>, 'schema'> {
  schema: 2 | 3;
}

/**
 * Trường cài đặt có từ gói 4 (`Settings` của game, phase-2 design §2.6, §8.3). App trước gói 4 bỏ các trường này khi đọc,
 * nên gói nó gửi lên (`schema` < `SETTINGS_V4_SCHEMA`) không được xoá chúng (`keepNewSettings`, phase-2 P2-4).
 */
export const SETTINGS_V4_KEYS = ['playLimit', 'playExtra', 'littleQwerty'] as const;
export const SETTINGS_V4_SCHEMA = 4;
/** Trường cài đặt có từ gói 6 (engagement design §2): mục tiêu ngày, công tắc Đèn Năng Lượng. Giữ như `SETTINGS_V4_KEYS`. */
export const SETTINGS_V6_KEYS = ['dailyGoal', 'energyOn'] as const;
export const SETTINGS_V6_SCHEMA = 6;

/** Trần từ / phút của kỷ lục (phase-2 P2-4): lớn hơn là số hỏng, bỏ khi đọc và khi gộp. */
export const TYPING_MAX_WPM = 200;

/** Kỷ lục Thử thách tốc độ của Luyện gõ (phase-2 P2-Q8, design §2.5). */
export interface TypingBest {
  /** Từ / phút = (số chữ gõ đúng / 5) / phút, 0…`TYPING_MAX_WPM`. */
  wpm: number;
  /** Độ chính xác của lượt lập kỷ lục, phân số 0…1 (phase-2 P2-4). */
  accuracy: number;
  /** Lúc lập kỷ lục. */
  at: Iso;
}

/** Mã một ô trong phòng của Tomo; danh sách ô (`SLOTS`) thêm ở P2-D (design §7.1). */
export type SlotId = string;

/** Nhà của Tomo (phase-2 design §7.1). Đồ vùng / trùm không lưu ở đây: suy từ `levels`. */
export interface DecorState {
  /** Đồ thưởng nhân đôi đã nhận (P2-Q25): id đồ → lúc nhận. Gộp: hợp, giữ lúc sớm hơn. */
  bonus: Record<string, Iso>;
  /** Đồ đang bày ở mỗi ô. Gộp: "sửa sau cùng" cả khối như settings. */
  room: Record<SlotId, string> & EditStamp;
}

/**
 * Gói bản 4 (phase-2 design §3.2): thêm `typingBest`, `decor`; cài đặt mới (`playLimit`, `playExtra`, `littleQwerty`)
 * nằm trong `settings`. Mọi trường mới tuỳ chọn, thiếu = mặc định, nên gói 2 / 3 lên 4 không thêm gì.
 */
export interface ProgressDocV4<S extends object = Record<string, unknown>> extends Omit<ProgressDocV3<S>, 'schema'> {
  schema: 4;
  /** Kỷ lục Thử thách tốc độ (P2-Q8). Gộp: lấy wpm cao hơn, bằng thì độ chính xác cao hơn. */
  typingBest?: TypingBest;
  /** Nhà của Tomo (§7). */
  decor?: DecorState;
}

/** Trần Đèn Pin của một rương khi đọc gói (learning-loop design §3.3): lớn hơn là gói hỏng / giả, bỏ rương đó. */
export const CLAIM_HINTS_MAX = 10;
/** Độ dài tối đa của mã đồ trong rương tuần khi đọc gói (`week-<n>`; 12 ký tự đủ tới `week-9999999`). */
export const CLAIM_DECOR_ID_MAX = 12;

/**
 * Một rương đã nhận (learning-loop design §5.1). Số thưởng ghi lúc nhận: đổi bảng thưởng sau này không đổi kho cũ.
 */
export interface RewardClaim {
  at: Iso;
  /** Số nguyên 0…`CLAIM_HINTS_MAX`. */
  hints: number;
  /** Đồ trang trí của rương tuần (LL-Q12), thêm khi có dữ liệu đồ (phase-2 việc 19.1). */
  decor?: string[];
}

/**
 * Gói bản 5 (learning-loop design §3.1): thẻ ôn `ivl` / `ease`, việc nhiệm vụ mới, `claims`. Gói 2…4 lên 5 thì thẻ đổi theo
 * `fromV4` (§3.3).
 */
export interface ProgressDocV5<S extends object = Record<string, unknown>> extends Omit<
  ProgressDocV4<S>,
  'schema' | 'srs'
> {
  schema: 5;
  /** itemId → thẻ ôn. */
  srs: Record<string, SrsCard>;
  /**
   * `day:<DayKey>` | `week:<DayKey thứ Hai>` → rương đã nhận. Thiếu = chưa nhận rương nào. Gộp: hợp, cùng khoá giữ lần nhận
   * sớm hơn (§3.2).
   */
  claims?: Record<string, RewardClaim>;
}

/** Trần Hạt Sáng một ngày của một máy khi đọc gói (engagement design §2.2): lớn hơn là số hỏng / giả, bỏ ngày đó. */
export const XP_DAY_MAX = 2000;
/** Trần tổng Hạt Sáng của một máy khi đọc gói. */
export const XP_TOTAL_MAX = 10_000_000;
/** Số mã vùng tối đa của một ngày trong `skipTries` khi đọc gói (chủ sản phẩm chốt 2026-12-15). */
export const SKIP_TRIES_DAY_IDS_MAX = 20;
/** Mã vùng dài hơn chừng này trong `skipTries` bị bỏ khi đọc gói. */
export const SKIP_TRIES_ID_MAX_LEN = 32;
/** Số câu của một bài kiểm tra vượt vùng (EN-Q19). */
export const SKIP_QUESTIONS = 12;
/** Số Đèn Năng Lượng đầy (EN-Q9). */
export const ENERGY_MAX = 5;

/** Một lần vượt vùng đạt (engagement design §5). */
export interface SkipResult {
  at: Iso;
  /** Số câu đúng, 0…`SKIP_QUESTIONS`. */
  score: number;
}

/** Đèn Năng Lượng (engagement design §6): còn `lamps` đèn lúc `at`; đèn hồi tính từ `at`. Gộp theo bản sửa sau cùng. */
export interface EnergyState extends EditStamp {
  lamps: number;
  at: Iso;
}

/** Gói bản 6 (engagement design §2): mọi trường mới tuỳ chọn, nên gói 5 lên 6 không thêm gì. */
export interface ProgressDocV6<S extends object = Record<string, unknown>> extends Omit<ProgressDocV5<S>, 'schema'> {
  schema: 6;
  /** regionId → lần vượt đạt. Gộp: hợp, cùng vùng giữ lần sớm hơn. */
  skips?: Record<string, SkipResult>;
  energy?: EnergyState;
}

/**
 * Gói tiến độ của một hồ sơ, cũng là đơn vị đồng bộ với máy chủ (mvp-progress design §3.1). Tên dùng trong code; tăng
 * `PROGRESS_SCHEMA` sau này thì chỉ đổi alias này.
 *
 * `S` là kiểu cài đặt của game. `Settings` thật nằm ở `apps/game/src/settings.ts`; gói `@study/content` dùng chung với
 * máy chủ nên không được import từ `apps`, vì vậy kiểu cài đặt là tham số: game dùng `ProgressDoc<Settings>`, máy chủ và
 * `migrateProgress` dùng mặc định `Record<string, unknown>` (chỉ cần dấu `updatedAt` / `updatedBy` để gộp).
 */
export type ProgressDoc<S extends object = Record<string, unknown>> = ProgressDocV6<S>;

/**
 * Phiên bản ghi ra của một gói: 6 cho mọi hồ sơ, kể cả Hạt (phase-2 P2-Q28 (a), learning-loop LL-Q4, engagement EN-Q27). Giữ tham số để chỗ gọi không đổi khi
 * sau này phiên bản lại phụ thuộc vào nội dung gói.
 */
export function schemaOf(_doc?: { profile: { ageGroup: AgeGroup } }): typeof PROGRESS_SCHEMA {
  return PROGRESS_SCHEMA;
}

/** Kỷ lục hợp lệ: wpm 0…`TYPING_MAX_WPM`, độ chính xác 0…1 (phase-2 P2-4). Không kiểm `at` (migrate kiểm khi đọc). */
export function validTypingBest(best: TypingBest): boolean {
  const { wpm, accuracy } = best;
  return Number.isFinite(wpm) && wpm >= 0 && wpm <= TYPING_MAX_WPM && accuracy >= 0 && accuracy <= 1;
}

/** Phần cần ghi của `LevelResult` (`apps/game/src/games/result.ts`); truyền thẳng `LevelResult` được. */
export interface LevelRecordInput {
  levelId?: string;
  stars: number;
  firstTry: string[];
  wrong: string[];
  hinted?: string[];
}

/** Vỏ gói đồng bộ giữ `schema: 1` (hình dạng vỏ không đổi); gói bên trong là `ProgressDoc` hiện tại. */
export interface SyncRequestV1 {
  schema: 1;
  deviceId: string;
  docs: ProgressDoc[];
}

export interface SyncResponseV1 {
  schema: 1;
  /** Mọi hồ sơ của tài khoản, đã gộp. */
  docs: ProgressDoc[];
  /** Hồ sơ đã bị xoá ở máy khác: máy nhận hỏi người chơi, không tự xoá (mvp-accounts CC-13). */
  deletedProfileIds?: string[];
  /**
   * Giờ máy chủ lúc xử lý yêu cầu (engagement design §2.1). Máy chạy giờ trước tính độ lệch và dời dấu sửa của gói trên máy
   * (`shiftOwnStamps`). Máy chủ cũ không gửi thì thiếu: máy giữ cách cũ.
   */
  serverNow?: Iso;
}
