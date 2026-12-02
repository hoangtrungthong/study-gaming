import type { AgeGroup } from '../types.js';

/** 'YYYY-MM-DD' theo lịch giờ máy, không theo UTC (CC-15). */
export type DayKey = string;
/** Thời điểm ISO 8601 có múi giờ. */
export type Iso = string;

/** Số phiên bản gói hiện tại; bản sau thêm trường thì tăng số và thêm một bước vào `migrateProgress`. */
export const PROGRESS_SCHEMA = 1;
/** Mã trận ôn tập của nhiệm vụ: `review-<DayKey>` (CC-13): không ghi sao màn. */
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

/** Bộ đếm theo từng máy: mỗi máy chỉ tăng phần của mình, nên gộp bằng max theo máy, cộng khi hiển thị. */
export interface DeviceCounters {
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

export type MissionTask =
  { id: string; kind: 'level'; levelId: string } | { id: string; kind: 'review'; itemIds: string[] };

export interface Mission {
  createdAt: Iso;
  tasks: MissionTask[];
  /** Id task đã xong, sắp xếp tăng dần. */
  done: string[];
}

/**
 * Gói tiến độ của một hồ sơ, cũng là đơn vị đồng bộ với máy chủ (design §3.1).
 *
 * `S` là kiểu cài đặt của game. `Settings` thật nằm ở `apps/game/src/settings.ts`; gói `@study/content` dùng chung với
 * máy chủ nên không được import từ `apps`, vì vậy kiểu cài đặt là tham số: game dùng `ProgressDocV1<Settings>`, máy chủ và
 * `migrateProgress` dùng mặc định `Record<string, unknown>` (chỉ cần dấu `updatedAt` / `updatedBy` để gộp).
 */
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
  byDevice: Record<string, DeviceCounters>;
}

/** Phần cần ghi của `LevelResult` (`apps/game/src/games/result.ts`); truyền thẳng `LevelResult` được. */
export interface LevelRecordInput {
  levelId?: string;
  stars: number;
  firstTry: string[];
  wrong: string[];
  hinted?: string[];
}

export interface SyncRequestV1 {
  schema: 1;
  deviceId: string;
  docs: ProgressDocV1[];
}

export interface SyncResponseV1 {
  schema: 1;
  /** Mọi hồ sơ của tài khoản, đã gộp. */
  docs: ProgressDocV1[];
  /** Hồ sơ đã bị xoá ở máy khác: máy nhận hỏi người chơi, không tự xoá (mvp-accounts CC-13). */
  deletedProfileIds?: string[];
}
