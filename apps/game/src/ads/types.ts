import type { AgeGroup } from '@study/content';

/** Vị trí quảng cáo (design §Bộ luật): có thưởng, toàn màn hình ở tổng kết, banner ở bản đồ đảo. */
export type Placement = 'rewarded' | 'interstitial' | 'banner';

/** Màn đang đứng, theo cách bộ luật hiểu (không phải tên màn của `App.vue`). */
export type AdScreen =
  'home' | 'island-map' | 'playing' | 'result' | 'boss-hint' | 'region-reward' | 'settings' | 'parent';

/** Lời mời thưởng: +3 Đèn Pin, hồi 1 chậu hoa (Mưa Chữ), nhân đôi đồ trang trí. */
export type RewardKind = 'hint' | 'revive' | 'doubleDecor';

export type Platform = 'android' | 'ios' | 'web';

/** Đối xử trẻ em gửi kèm yêu cầu quảng cáo (CC-8). */
export interface AdTreatment {
  childDirected: boolean;
  maxRating: 'G' | 'PG' | 'T' | 'MA';
  /** Không cá nhân hoá. */
  npa: boolean;
}

/** Cấu hình từ xa `ads-config.json` sau khi kiểm lược đồ và kẹp giá trị (CC-4e: chỉ làm chặt hơn). */
export interface AdsRemoteConfig {
  schema: 1;
  enabled: boolean;
  placements: {
    rewarded: { enabled: boolean };
    interstitial: { enabled: boolean; everyLevels: number; minGapSeconds: number };
    banner: { enabled: boolean };
  };
  rewards: Record<RewardKind, boolean>;
  dailyCaps: { hint: number; total: number };
  platforms: Record<Platform, boolean>;
}

/** Bộ đếm tần suất và trần thưởng, lưu trên máy (`tomo.ads.counters.v1`). */
export interface AdCounters {
  levelsSinceInterstitial: number;
  /** Mốc giờ (ms) lần toàn màn hình gần nhất. */
  lastInterstitialAt: number | null;
  /** Ngày của `rewardsToday`, 'YYYY-MM-DD' giờ máy. */
  day: string;
  rewardsToday: Record<RewardKind, number>;
  /** Trận Mưa Chữ đã hồi chậu hoa (mỗi trận 1 lần). */
  reviveUsedMatchId: string | null;
}

export interface AdActivity {
  playing: boolean;
  typing: boolean;
  listening: boolean;
}

export interface AdContext {
  /** Tầng 1 (`__ADS_ENABLED__`). */
  buildEnabled: boolean;
  platform: Platform;
  /** `null`: chưa có hồ sơ / chưa trả lời tuổi (CC-7) — coi như Mầm về quảng cáo. */
  ageGroup: AgeGroup | null;
  screen: AdScreen;
  activity: AdActivity;
  online: boolean;
  /** Quyền "đã bỏ quảng cáo" (`mvp-purchases`). */
  noAdsEntitlement: boolean;
  /** UMP (CC-9); web và Chồi luôn `true`. */
  consentOk: boolean;
  config: AdsRemoteConfig | null;
  counters: AdCounters;
  /** Số lần tổng kết từ lúc mở app (CC-4c). */
  sessionResultCount: number;
  /** Giờ hiện tại (ms). */
  now: number;
  /** Ngày hiện tại 'YYYY-MM-DD' giờ máy (trần thưởng theo ngày). */
  today: string;
  reward?: RewardKind;
  /** Mã trận (hồi chậu hoa mỗi trận 1 lần); với `doubleDecor` là mã vùng của đồ thưởng (phase-2 việc 19.3). */
  matchId?: string;
}

export type AdDenyReason =
  | 'build-off'
  | 'no-config'
  | 'config-off'
  | 'placement-off'
  | 'platform-off'
  | 'entitled'
  | 'age'
  | 'screen'
  | 'busy'
  | 'offline'
  | 'consent'
  | 'frequency'
  | 'daily-cap'
  | 'revive-used';

export interface AdDecision {
  allowed: boolean;
  reason: 'ok' | AdDenyReason;
  treatment: AdTreatment;
}

/** Chỗ đặt khối quảng cáo trong trang: banner ở bản đồ đảo, khối web ở màn tổng kết (CC-10). */
export type BannerSlot = 'map' | 'result';

export type RewardedOutcome = 'rewarded' | 'closed' | 'failed';

/** Nhà cung cấp quảng cáo (design §Nhà cung cấp): `noop`, `admob` (app), `adsense` (web), `fake` (chỉ E2E). */
export interface AdProvider {
  readonly name: 'noop' | 'admob' | 'adsense' | 'fake';
  init(t: AdTreatment): Promise<void>;
  /** Đổi nhóm tuổi: áp lại cờ trẻ em trước yêu cầu kế tiếp. */
  applyTreatment(t: AdTreatment): Promise<void>;
  /** UMP; web / noop trả `true`. */
  consent(): Promise<boolean>;
  showRewarded(t: AdTreatment): Promise<RewardedOutcome>;
  showInterstitial(t: AdTreatment): Promise<void>;
  /** Vẽ khối quảng cáo vào `el`; trả hàm gỡ. */
  mountBanner(el: HTMLElement, t: AdTreatment, slot: BannerSlot): Promise<() => void>;
  /** UMP báo phải có nút "Tuỳ chọn quyền riêng tư quảng cáo" trong Cài đặt (CC-9); chỉ `admob`, đọc sau `consent()`. */
  privacyOptionsRequired?(): boolean;
  /** Mở form tuỳ chọn quyền riêng tư của UMP (chỉ `admob`). */
  showPrivacyOptions?(): Promise<void>;
}
