import { describe, expect, it } from 'vitest';
import { gameAllowed, playableDeck } from '../regions';
import { THEME_WORDS, themeWeek } from './themeWeek';
import type { SrsCard } from './types';

const card: SrsCard = {
  due: '2026-12-01',
  ivl: 1,
  ease: 250,
  lapses: 0,
  updatedAt: '2026-12-01T00:00:00.000Z',
  updatedBy: 'd',
};
const topicIds = (topic: string) =>
  playableDeck('en')
    .items.filter((i) => i.topic === topic)
    .map((i) => i.id);
const doc = (ids: readonly string[], extra: Partial<{ levels: Record<string, never>; profileId: string }> = {}) => ({
  profileId: 'p1',
  srs: Object.fromEntries(ids.map((id) => [id, card])),
  levels: {},
  ...extra,
});

describe('themeWeek (engagement Yêu cầu 2.3)', () => {
  const animals = topicIds('animal');
  const colors = topicIds('color');

  it('chưa chủ đề nào đủ từ đã gặp: không có thử thách', () => {
    expect(themeWeek(doc(animals.slice(0, THEME_WORDS - 1)), 'en', '2026-12-15')).toBeNull();
  });

  it('một chủ đề đủ: lượt 10 từ của chủ đề, mã theme-<thứ Hai>, cả tuần như nhau, chưa xong', () => {
    const tue = themeWeek(doc(animals), 'en', '2026-12-15')!;
    expect(tue.topic).toBe('animal');
    expect(tue.level.id).toBe('theme-2026-12-14');
    expect(tue.level.items).toHaveLength(THEME_WORDS);
    expect(tue.level.items!.every((id) => animals.includes(id))).toBe(true);
    expect(gameAllowed(tue.level.game, 'en')).toBe(true);
    expect(tue.done).toBe(false);
    expect(themeWeek(doc(animals), 'en', '2026-12-20')).toEqual(tue);
  });

  it('hai chủ đề đủ: đổi chủ đề và trò khi sang tuần mới', () => {
    const both = doc([...animals, ...colors]);
    // Tuần 0, 1, 2 từ mốc: bắt đầu xoay ở chủ đề thứ 0, 1, 2 của TOPICS (con vật, đồ ăn, màu sắc)
    const weeks = ['2026-01-05', '2026-01-12', '2026-01-19'].map((d) => themeWeek(both, 'en', d)!);
    expect(new Set(weeks.map((w) => w.topic))).toEqual(new Set(['animal', 'color']));
    expect(weeks[0]!.topic).not.toBe(weeks[1]!.topic);
    expect(new Set(weeks.map((w) => w.level.game)).size).toBe(3);
    // Tuần trước mốc cũng tính được
    expect(themeWeek(both, 'en', '2025-12-01')).not.toBeNull();
  });

  it('đã chơi lượt của tuần (màn theme-<thứ Hai> có trong levels) thì done', () => {
    const played = doc(animals, { levels: { 'theme-2026-12-14': {} as never } });
    expect(themeWeek(played, 'en', '2026-12-16')!.done).toBe(true);
    expect(themeWeek(played, 'en', '2026-12-21')!.done).toBe(false);
  });

  it('gặp thêm từ trong tuần: bộ từ của lượt chỉ đổi khi từ mới lọt vào, chủ đề giữ nguyên', () => {
    const before = themeWeek(doc(animals.slice(0, THEME_WORDS)), 'en', '2026-12-15')!;
    const after = themeWeek(doc(animals), 'en', '2026-12-15')!;
    expect(after.topic).toBe(before.topic);
    const added = new Set(animals.slice(THEME_WORDS));
    const kept = before.level.items!.filter((id) => after.level.items!.includes(id));
    expect(kept.length + after.level.items!.filter((id) => added.has(id)).length).toBe(THEME_WORDS);
  });
});
