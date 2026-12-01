import { describe, expect, it } from 'vitest';
import {
  DAILY_CAPS,
  MIN_GAP_SECONDS,
  canGrantWithoutAd,
  decide,
  emptyCounters,
  recordInterstitial,
  recordResult,
  recordReward,
  rollDay,
  treatmentFor,
} from './rules';
import { defaultConfig } from './remoteConfig';
import type { AdContext, AdScreen, Placement, Platform, RewardKind } from './types';

const TODAY = '2026-11-30';
const NOW = Date.UTC(2026, 10, 30, 10);

function ctx(over: Partial<AdContext> = {}): AdContext {
  return {
    buildEnabled: true,
    platform: 'android',
    ageGroup: 'cay',
    screen: 'island-map',
    activity: { playing: false, typing: false, listening: false },
    online: true,
    noAdsEntitlement: false,
    consentOk: true,
    config: defaultConfig(),
    counters: emptyCounters(TODAY),
    sessionResultCount: 5,
    now: NOW,
    today: TODAY,
    ...over,
  };
}

/** Ngữ cảnh cho toàn màn hình đã đủ 3 màn. */
const due = (over: Partial<AdContext> = {}) =>
  ctx({ screen: 'result', counters: { ...emptyCounters(TODAY), levelsSinceInterstitial: 3 }, ...over });

const reasonOf = (p: Placement, c: AdContext) => decide(p, c).reason;

describe('decide — thứ tự kiểm và lý do', () => {
  it('Cây ở bản đồ đảo có banner, đối xử không phải trẻ em', () => {
    expect(decide('banner', ctx())).toEqual({
      allowed: true,
      reason: 'ok',
      treatment: { childDirected: false, maxRating: 'T', npa: true },
    });
  });

  it('tầng 1 tắt thì luôn từ chối, kể cả khi mọi điều khác đều đạt', () => {
    expect(reasonOf('banner', ctx({ buildEnabled: false }))).toBe('build-off');
  });

  it('có quyền đã bỏ quảng cáo thì không quảng cáo nào', () => {
    for (const p of ['banner', 'interstitial', 'rewarded'] as const) {
      expect(reasonOf(p, ctx({ noAdsEntitlement: true }))).toBe('entitled');
    }
  });

  it('Mầm và chưa trả lời tuổi luôn bị từ chối ở mọi vị trí', () => {
    for (const ageGroup of ['mam', null] as const) {
      expect(reasonOf('banner', ctx({ ageGroup }))).toBe('age');
      expect(reasonOf('interstitial', due({ ageGroup }))).toBe('age');
      expect(reasonOf('rewarded', ctx({ ageGroup, screen: 'result', reward: 'revive' }))).toBe('age');
    }
  });

  it('Cài đặt và góc phụ huynh không có quảng cáo', () => {
    expect(reasonOf('banner', ctx({ screen: 'settings' }))).toBe('screen');
    expect(reasonOf('banner', ctx({ screen: 'parent' }))).toBe('screen');
  });

  it('đang chơi, đang gõ, đang nghe giải thích thì không quảng cáo', () => {
    const busy = (a: Partial<AdContext['activity']>) =>
      reasonOf('banner', ctx({ activity: { playing: false, typing: false, listening: false, ...a } }));
    expect(busy({ playing: true })).toBe('busy');
    expect(busy({ typing: true })).toBe('busy');
    expect(busy({ listening: true })).toBe('busy');
  });

  it('mất mạng thì không quảng cáo', () => {
    expect(reasonOf('banner', ctx({ online: false }))).toBe('offline');
  });

  it('chưa từng đọc được cấu hình, cấu hình tắt chung / tắt nền tảng / tắt vị trí / tắt phần thưởng', () => {
    expect(reasonOf('banner', ctx({ config: null }))).toBe('no-config');
    const off = defaultConfig();
    off.enabled = false;
    expect(reasonOf('banner', ctx({ config: off }))).toBe('config-off');
    const noAndroid = defaultConfig();
    noAndroid.platforms.android = false;
    expect(reasonOf('banner', ctx({ config: noAndroid }))).toBe('platform-off');
    const noBanner = defaultConfig();
    noBanner.placements.banner.enabled = false;
    expect(reasonOf('banner', ctx({ config: noBanner }))).toBe('placement-off');
    const noRevive = defaultConfig();
    noRevive.rewards.revive = false;
    expect(reasonOf('rewarded', ctx({ config: noRevive, screen: 'result', reward: 'revive' }))).toBe('placement-off');
  });

  it('UMP chưa cho phép thì từ chối (lý do consent)', () => {
    expect(reasonOf('banner', ctx({ consentOk: false }))).toBe('consent');
  });
});

describe('decide — bảng vị trí × nhóm × màn × nền tảng', () => {
  const screens: AdScreen[] = ['home', 'island-map', 'playing', 'result', 'boss-hint', 'region-reward'];

  it('Chồi chỉ có quảng cáo có thưởng; toàn màn hình và banner bị từ chối vì nhóm', () => {
    expect(reasonOf('banner', ctx({ ageGroup: 'choi' }))).toBe('age');
    expect(reasonOf('interstitial', due({ ageGroup: 'choi' }))).toBe('age');
    const rewarded = decide('rewarded', ctx({ ageGroup: 'choi', screen: 'result', reward: 'revive', matchId: 'm1' }));
    expect(rewarded).toEqual({
      allowed: true,
      reason: 'ok',
      treatment: { childDirected: true, maxRating: 'G', npa: true },
    });
  });

  it('banner chỉ ở bản đồ đảo, toàn màn hình chỉ ở tổng kết', () => {
    for (const screen of screens.filter((s) => s !== 'playing')) {
      expect(decide('banner', ctx({ screen })).allowed).toBe(screen === 'island-map');
      expect(decide('interstitial', due({ screen })).allowed).toBe(screen === 'result');
    }
  });

  it('mỗi phần thưởng chỉ ở màn của nó; có thưởng không ghi loại thì nhận mọi màn có thưởng', () => {
    const at: Record<RewardKind, AdScreen> = { revive: 'result', hint: 'result', doubleDecor: 'region-reward' };
    for (const [reward, right] of Object.entries(at) as [RewardKind, AdScreen][]) {
      for (const screen of screens.filter((s) => s !== 'playing')) {
        expect(decide('rewarded', ctx({ screen, reward })).allowed).toBe(screen === right);
      }
    }
    expect(decide('rewarded', ctx({ screen: 'region-reward' })).allowed).toBe(true);
    expect(reasonOf('rewarded', ctx({ screen: 'boss-hint' }))).toBe('screen');
    expect(reasonOf('rewarded', ctx({ screen: 'home' }))).toBe('screen');
  });

  it('web chưa có quảng cáo có thưởng ở MVP; banner và toàn màn hình (khối trong trang) có trên web', () => {
    const web: Platform = 'web';
    expect(reasonOf('rewarded', ctx({ platform: web, screen: 'result', reward: 'revive' }))).toBe('platform-off');
    expect(decide('banner', ctx({ platform: web })).allowed).toBe(true);
    expect(decide('interstitial', due({ platform: web })).allowed).toBe(true);
    expect(decide('banner', ctx({ platform: 'ios', config: { ...defaultConfig(), platforms: allOn() } })).allowed).toBe(
      true,
    );
  });
});

const allOn = () => ({ android: true, ios: true, web: true });

describe('decide — tần suất toàn màn hình (Cây, 1 lần mỗi 3 màn)', () => {
  it('chưa đủ 3 màn thì chưa hiện; đủ 3 thì hiện', () => {
    let counters = emptyCounters(TODAY);
    const seen: boolean[] = [];
    for (let i = 0; i < 3; i++) {
      counters = recordResult(counters);
      seen.push(decide('interstitial', ctx({ screen: 'result', counters })).allowed);
    }
    expect(seen).toEqual([false, false, true]);
    expect(reasonOf('interstitial', ctx({ screen: 'result', counters: emptyCounters(TODAY) }))).toBe('frequency');
  });

  it('vừa hiện thì đếm lại từ 0 và phải cách tối thiểu 3 phút', () => {
    let counters = recordInterstitial(emptyCounters(TODAY), NOW);
    expect(counters.levelsSinceInterstitial).toBe(0);
    for (let i = 0; i < 3; i++) counters = recordResult(counters);
    expect(reasonOf('interstitial', ctx({ screen: 'result', counters, now: NOW + 60_000 }))).toBe('frequency');
    expect(decide('interstitial', ctx({ screen: 'result', counters, now: NOW + MIN_GAP_SECONDS * 1000 })).allowed).toBe(
      true,
    );
  });

  it('không hiện ở lần tổng kết đầu tiên sau khi mở app', () => {
    expect(reasonOf('interstitial', due({ sessionResultCount: 1 }))).toBe('frequency');
    expect(decide('interstitial', due({ sessionResultCount: 2 })).allowed).toBe(true);
  });

  it('cấu hình chặt hơn (1 lần mỗi 4 màn) được áp dụng', () => {
    const strict = defaultConfig();
    strict.placements.interstitial.everyLevels = 4;
    expect(reasonOf('interstitial', due({ config: strict }))).toBe('frequency');
  });
});

describe('decide — quảng cáo có thưởng: mỗi trận, trần ngày', () => {
  const revive = (over: Partial<AdContext> = {}) =>
    ctx({ ageGroup: 'choi', screen: 'result', reward: 'revive', matchId: 'm1', ...over });

  it('hồi chậu hoa mỗi trận 1 lần; trận khác lại được', () => {
    const counters = recordReward(emptyCounters(TODAY), 'revive', 'm1', TODAY);
    expect(reasonOf('rewarded', revive({ counters }))).toBe('revive-used');
    expect(decide('rewarded', revive({ counters, matchId: 'm2' })).allowed).toBe(true);
  });

  it('+3 Đèn Pin tối đa 3 lần/ngày; sang ngày khác thì lại được', () => {
    let counters = emptyCounters(TODAY);
    for (let i = 0; i < DAILY_CAPS.hint; i++) counters = recordReward(counters, 'hint', undefined, TODAY);
    const hint = (over: Partial<AdContext>) => ctx({ screen: 'result', reward: 'hint', counters, ...over });
    expect(reasonOf('rewarded', hint({}))).toBe('daily-cap');
    expect(decide('rewarded', hint({ today: '2026-12-01' })).allowed).toBe(true);
  });

  it('tổng tối đa 10 quảng cáo có thưởng mỗi ngày', () => {
    const counters = { ...emptyCounters(TODAY), rewardsToday: { hint: 0, revive: 6, doubleDecor: 4 } };
    expect(reasonOf('rewarded', revive({ counters }))).toBe('daily-cap');
    const nine = { ...emptyCounters(TODAY), rewardsToday: { hint: 0, revive: 5, doubleDecor: 4 } };
    expect(decide('rewarded', revive({ counters: nine })).allowed).toBe(true);
  });

  it('không có cấu hình thì trần mặc định vẫn áp cho người đã mua', () => {
    let counters = emptyCounters(TODAY);
    for (let i = 0; i < 3; i++) counters = recordReward(counters, 'hint', undefined, TODAY);
    expect(
      canGrantWithoutAd(
        ctx({ config: null, noAdsEntitlement: true, screen: 'result', reward: 'hint', counters, online: false }),
      ),
    ).toBe(false);
  });
});

describe('canGrantWithoutAd — người đã mua nhận ngay (CC-15)', () => {
  const paid = (over: Partial<AdContext> = {}) =>
    ctx({ noAdsEntitlement: true, ageGroup: 'choi', screen: 'result', reward: 'revive', matchId: 'm1', ...over });

  it('Chồi / Cây đúng màn, chưa vượt trần thì nhận ngay kể cả khi offline, không có cấu hình', () => {
    expect(canGrantWithoutAd(paid())).toBe(true);
    expect(canGrantWithoutAd(paid({ ageGroup: 'cay', online: false, config: null }))).toBe(true);
  });

  it('không nhận khi: tầng 1 tắt, chưa mua, không có loại thưởng, Mầm / chưa trả lời tuổi, sai màn, đã hồi trong trận', () => {
    expect(canGrantWithoutAd(paid({ buildEnabled: false }))).toBe(false);
    expect(canGrantWithoutAd(paid({ noAdsEntitlement: false }))).toBe(false);
    expect(canGrantWithoutAd(paid({ reward: undefined }))).toBe(false);
    expect(canGrantWithoutAd(paid({ ageGroup: 'mam' }))).toBe(false);
    expect(canGrantWithoutAd(paid({ ageGroup: null }))).toBe(false);
    expect(canGrantWithoutAd(paid({ screen: 'island-map' }))).toBe(false);
    const counters = recordReward(emptyCounters(TODAY), 'revive', 'm1', TODAY);
    expect(canGrantWithoutAd(paid({ counters }))).toBe(false);
  });
});

describe('hàm bộ đếm thuần', () => {
  it('rollDay giữ nguyên trong ngày, sang ngày thì xoá trần thưởng', () => {
    const c = recordReward(emptyCounters(TODAY), 'hint', undefined, TODAY);
    expect(rollDay(c, TODAY)).toBe(c);
    expect(rollDay(c, '2026-12-01')).toEqual({
      ...c,
      day: '2026-12-01',
      rewardsToday: { hint: 0, revive: 0, doubleDecor: 0 },
    });
  });

  it('recordReward cộng đúng loại, sang ngày thì đếm lại, ghi trận hồi chậu hoa', () => {
    const c = recordReward(emptyCounters('2026-11-29'), 'revive', 'm9', TODAY);
    expect(c).toMatchObject({ day: TODAY, rewardsToday: { revive: 1, hint: 0 }, reviveUsedMatchId: 'm9' });
    expect(recordReward(c, 'hint', undefined, TODAY).reviveUsedMatchId).toBe('m9');
    expect(recordReward(c, 'revive', undefined, TODAY).reviveUsedMatchId).toBeNull();
  });

  it('không sửa bộ đếm cũ', () => {
    const c = emptyCounters(TODAY);
    recordResult(c);
    recordInterstitial(c, NOW);
    recordReward(c, 'hint', undefined, TODAY);
    expect(c).toEqual(emptyCounters(TODAY));
  });

  it('treatmentFor: Cây không gắn cờ trẻ em nhưng không cá nhân hoá (CK-5); Chồi, Mầm, chưa trả lời tuổi gắn cờ, G', () => {
    expect(treatmentFor('cay')).toEqual({ childDirected: false, maxRating: 'T', npa: true });
    for (const age of ['choi', 'mam', null] as const) {
      expect(treatmentFor(age)).toEqual({ childDirected: true, maxRating: 'G', npa: true });
    }
  });
});
