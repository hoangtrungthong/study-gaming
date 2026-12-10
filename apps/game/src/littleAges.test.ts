import { describe, expect, it } from 'vitest';
import { AGE_GROUPS, isLittle, type AgeGroup } from '@study/content';
import { defaultConfig } from './ads/remoteConfig';
import { REWARD_SCREEN, canGrantWithoutAd, decide, emptyCounters, treatmentFor } from './ads/rules';
import type { AdContext, Placement } from './ads/types';
import { ageOptions } from './components/ageOptions';
import { DEFAULT_RATE } from './settings';

/**
 * Chặn bỏ sót nhóm tuổi (alphabet design §2.2): mọi luật "trẻ nhỏ" chạy với cả bốn nhóm, Hạt phải như Mầm.
 * Cổng phụ huynh của màn Tài khoản / mua có test riêng ở `AccountView.test.ts`, `BuyAdFree.test.ts`.
 */
const TODAY = '2026-12-10';
const PLACEMENTS: Placement[] = ['rewarded', 'interstitial', 'banner'];

function ctx(ageGroup: AgeGroup): AdContext {
  return {
    buildEnabled: true,
    platform: 'android',
    ageGroup,
    screen: REWARD_SCREEN.hint,
    activity: { playing: false, typing: false, listening: false },
    online: true,
    noAdsEntitlement: true,
    consentOk: true,
    config: defaultConfig(),
    counters: emptyCounters(TODAY),
    sessionResultCount: 5,
    now: Date.UTC(2026, 11, 10, 10),
    today: TODAY,
    reward: 'hint',
  };
}

describe('luật theo nhóm tuổi, đủ bốn nhóm', () => {
  it.each(AGE_GROUPS)('%s: quảng cáo, cờ trẻ em, nhận thưởng không xem quảng cáo', (age) => {
    const little = isLittle(age);
    const reasons = PLACEMENTS.map((p) => decide(p, { ...ctx(age), noAdsEntitlement: false }).reason);
    // Trẻ nhỏ bị từ chối ở mọi vị trí; Chồi / Cây ít nhất được quảng cáo có thưởng
    if (little) expect(reasons).toEqual(['age', 'age', 'age']);
    else expect(reasons[0]).not.toBe('age');
    expect(treatmentFor(age).childDirected).toBe(age !== 'cay');
    expect(canGrantWithoutAd({ ...ctx(age), screen: REWARD_SCREEN.hint })).toBe(!little);
  });

  it('Hạt giống Mầm ở mọi cột trẻ nhỏ; có lựa chọn và tốc độ đọc riêng', () => {
    expect(treatmentFor('hat')).toEqual(treatmentFor('mam'));
    expect(DEFAULT_RATE.hat).toBe(0.8);
    expect(ageOptions.map((o) => o.id)).toEqual([...AGE_GROUPS]);
  });
});
