import { describe, expect, it } from 'vitest';
import { playableDeck, playableRegions } from '../regions';
import type { SrsCard } from './types';
import { wordOfDay } from './wordOfDay';

const card: SrsCard = {
  due: '2026-12-01',
  ivl: 1,
  ease: 250,
  lapses: 0,
  updatedAt: '2026-12-01T00:00:00.000Z',
  updatedBy: 'd',
};
const words = playableDeck('en')
  .items.slice(0, 8)
  .map((i) => i.id);
const doc = (ids: readonly string[], profileId = 'p1') => ({
  profileId,
  srs: Object.fromEntries(ids.map((id) => [id, card])),
});

describe('wordOfDay (engagement Yêu cầu 2.1)', () => {
  it('chưa gặp từ nào: từ đầu tiên của màn đầu tiên trong vùng mở đầu', () => {
    const first = playableRegions('en')[0]!.levels[0]!;
    const id = first.newWords?.[0] ?? first.items?.[0];
    expect(wordOfDay(doc([]), 'en', '2026-12-15')?.id).toBe(id);
  });

  it('chỉ chọn từ đã gặp; cùng hồ sơ cùng ngày thì cùng từ dù thẻ ôn xếp khác thứ tự', () => {
    const today = wordOfDay(doc(words), 'en', '2026-12-15')!;
    expect(words).toContain(today.id);
    expect(wordOfDay(doc([...words].reverse()), 'en', '2026-12-15')!.id).toBe(today.id);
  });

  it('gặp thêm từ trong ngày: giữ từ cũ, hoặc đổi sang đúng từ vừa gặp', () => {
    const before = wordOfDay(doc(words.slice(0, 4)), 'en', '2026-12-15')!.id;
    for (const extra of words.slice(4)) {
      const after = wordOfDay(doc([...words.slice(0, 4), extra]), 'en', '2026-12-15')!.id;
      expect([before, extra]).toContain(after);
    }
  });

  it('đổi theo ngày và theo hồ sơ', () => {
    const days = Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
    const picked = new Set(days.map((d) => wordOfDay(doc(words), 'en', d)!.id));
    expect(picked.size).toBeGreaterThan(1);
    const profiles = new Set(
      ['a', 'b', 'c', 'd', 'e', 'f'].map((p) => wordOfDay(doc(words, p), 'en', '2026-12-15')!.id),
    );
    expect(profiles.size).toBeGreaterThan(1);
  });

  it('thẻ ôn của đảo khác hay mã lạ không tính', () => {
    const ja = playableDeck('ja').items[0]!.id;
    const first = wordOfDay(doc([]), 'en', '2026-12-15')!.id;
    expect(wordOfDay(doc([ja, 'không-có']), 'en', '2026-12-15')!.id).toBe(first);
  });

  it('đảo không có vùng nào hiện thì không có từ', () => {
    expect(wordOfDay(doc([]), 'it', '2026-12-15', [])).toBeNull();
  });
});
