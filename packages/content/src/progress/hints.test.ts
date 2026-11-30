import { describe, expect, it } from 'vitest';
import { AD_HINT_REWARD, START_HINTS, addAdHints, hintCount, useHintIn } from './hints';
import { mergeProgress } from './merge';
import { emptyProgress } from './migrate';
import { emptyCounters, recordLevel } from './record';
import type { ProgressDocV1 } from './types';

const base = (): ProgressDocV1 =>
  emptyProgress({
    profileId: 'p1',
    deviceId: 'dev-a',
    now: new Date(2026, 10, 1, 9),
    ageGroup: 'mam',
    avatar: 'fox',
    settings: {},
  });
const a = { deviceId: 'dev-a' };
const b = { deviceId: 'dev-b' };

describe('kho Đèn Pin', () => {
  it('hồ sơ mới có 3 Đèn Pin', () => {
    expect(START_HINTS).toBe(3);
    expect(hintCount(base())).toBe(3);
  });

  it('dùng một lần trừ 1, chỉ tăng bộ đếm của máy đang dùng', () => {
    const doc = useHintIn(base(), a)!;
    expect(hintCount(doc)).toBe(2);
    expect(doc.byDevice['dev-a']).toEqual({ ...emptyCounters(), hintsUsed: 1 });
    expect(hintCount(useHintIn(doc, b)!)).toBe(1);
  });

  it('hết Đèn Pin thì trả null và gói giữ nguyên', () => {
    let doc = base();
    for (let i = 0; i < 3; i++) doc = useHintIn(doc, a)!;
    expect(hintCount(doc)).toBe(0);
    const snapshot = JSON.parse(JSON.stringify(doc)) as unknown;
    expect(useHintIn(doc, a)).toBeNull();
    expect(doc).toEqual(snapshot);
  });

  it('quảng cáo có thưởng cộng 3 (hoặc số được truyền)', () => {
    expect(AD_HINT_REWARD).toBe(3);
    const doc = addAdHints(base(), a);
    expect(hintCount(doc)).toBe(6);
    expect(doc.byDevice['dev-a']!.adHints).toBe(3);
    expect(hintCount(addAdHints(doc, b, 1))).toBe(7);
  });

  it('quà Mầm mỗi ngày học cộng 1', () => {
    const doc = recordLevel(
      base(),
      { levelId: 'a', stars: 2, firstTry: [], wrong: [] },
      {
        deviceId: 'dev-a',
        now: new Date(2026, 10, 19, 10),
        ageGroup: 'mam',
      },
    );
    expect(hintCount(doc)).toBe(4);
  });

  it('không bao giờ âm khi hai máy cùng dùng lượt cuối rồi gộp', () => {
    let onA = base();
    let onB = base();
    for (let i = 0; i < 3; i++) {
      onA = useHintIn(onA, a)!;
      onB = useHintIn(onB, b)!;
    }
    const merged = mergeProgress(onA, onB);
    expect(hintCount(merged)).toBe(0);
    expect(useHintIn(merged, a)).toBeNull();
  });

  it('gộp không nhân đôi quà và không mất lượt đã dùng', () => {
    const gift = { levelId: 'a', stars: 2, firstTry: [], wrong: [] };
    const now = new Date(2026, 10, 19, 10);
    const onA = useHintIn(recordLevel(base(), gift, { deviceId: 'dev-a', now, ageGroup: 'mam' }), a)!;
    const onB = useHintIn(recordLevel(base(), gift, { deviceId: 'dev-b', now, ageGroup: 'mam' }), b)!;
    // 3 + 1 quà (cùng ngày, một lần) − 1 − 1.
    expect(hintCount(mergeProgress(onA, onB))).toBe(2);
  });
});
