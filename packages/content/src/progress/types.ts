import type { AgeGroup } from '../types.js';

/** 'YYYY-MM-DD' theo lịch giờ máy, không theo UTC (CC-15). */
export type DayKey = string;
/** Thời điểm ISO 8601 có múi giờ. */
export type Iso = string;

/**
 * Phiên bản gói cao nhất bản này đọc được; bản sau thêm trường thì tăng số và thêm một bước vào `migrateProgress`.
 * Gói 3 có cùng trường với gói 2, chỉ hồ sơ Hạt mang số 3 để máy cũ thấy `'newer'` thay vì bỏ hồ sơ (alphabet AB-Q12).
 */
export const PROGRESS_SCHEMA = 3;
/**
 * Mã một phần của lượt ôn: `review-<DayKey>-<lượt>-<phần>` (review-srs design §4.3); mã cũ `review-<DayKey>` của MVP vẫn
 * đọc được. Không ghi sao màn.
 */
export const REVIEW_PREFIX = 'review-';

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
  /** Chỉ tăng; kho = 3 + |hintGiftDays| + Σ adHints − Σ hintsUsed (Yêu cầu 12). */
  hintsUsed: number;
  /** Đèn Pin nhận từ quảng cáo có thưởng. */
  adHints: number;
}

/** Bộ đếm lượt ôn của một máy (review-srs design §3.1). */
export interface ReviewCounters {
  /** Tổng số lượt ôn máy này đã bắt đầu (xong phần 1). Chỉ tăng. Dùng để xoay trò (SR-Q5). */
  runs: number;
  /** Số thẻ đã ôn theo ngày (tính ở phần 1 của mỗi lượt), giữ 30 ngày. Dùng cho trần ngày (SR-Q3). */
  cards: Record<DayKey, number>;
}

/** Bộ đếm theo từng máy: mỗi máy chỉ tăng phần của mình, nên gộp bằng max theo máy, cộng khi hiển thị. */
export interface DeviceCounters extends DeviceCountersV1 {
  review: ReviewCounters;
}

/** Thẻ ôn của một mục học (review-srs design §3.1). Chỉ có `LearnItem` (SR-Q6). */
export interface SrsCard extends EditStamp {
  /** Chỉ số trong `SRS_INTERVALS`. */
  step: number;
  due: DayKey;
  /** Số lần quên (về bậc 0). Dùng cho số liệu phụ huynh. */
  lapses: number;
  /** Loại thẻ; thiếu = 'item'. Câu, kana (SR-Q6) thêm sau bằng giá trị mới, không tăng schema: bản này giữ nguyên giá trị lạ. */
  kind?: string;
}

export type MissionTask =
  { id: string; kind: 'level'; levelId: string } | { id: string; kind: 'review'; itemIds: string[] };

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
  srs: Record<string, SrsCard>;
}

/** Gói bản 3: cùng trường với bản 2; `schema` là 3 khi hồ sơ là Hạt, còn lại 2 (`schemaOf`, alphabet design §3.2). */
export interface ProgressDocV3<S extends object = Record<string, unknown>> extends Omit<ProgressDocV2<S>, 'schema'> {
  schema: 2 | 3;
}

/**
 * Gói tiến độ của một hồ sơ, cũng là đơn vị đồng bộ với máy chủ (mvp-progress design §3.1). Tên dùng trong code; tăng
 * `PROGRESS_SCHEMA` sau này thì chỉ đổi alias này.
 *
 * `S` là kiểu cài đặt của game. `Settings` thật nằm ở `apps/game/src/settings.ts`; gói `@study/content` dùng chung với
 * máy chủ nên không được import từ `apps`, vì vậy kiểu cài đặt là tham số: game dùng `ProgressDoc<Settings>`, máy chủ và
 * `migrateProgress` dùng mặc định `Record<string, unknown>` (chỉ cần dấu `updatedAt` / `updatedBy` để gộp).
 */
export type ProgressDoc<S extends object = Record<string, unknown>> = ProgressDocV3<S>;

/** Phiên bản ghi ra của một gói: 3 khi hồ sơ là Hạt (máy cũ phải thấy `'newer'`), còn lại 2 như trước. */
export function schemaOf(doc: { profile: { ageGroup: AgeGroup } }): 2 | 3 {
  return doc.profile.ageGroup === 'hat' ? 3 : 2;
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
}
