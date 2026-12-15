import { describe, expect, it } from 'vitest';
import type { Level, Region, Subject } from '../types';
import { emptyCounters } from './record';
import { emptyProgress } from './migrate';
import { levelTaskId, makeMission, REVIEW_ITEM_COUNT, reviewTaskId, type MissionOptions } from './mission';
import type { ItemCounter, Mission, ProgressDoc } from './types';

const now = new Date(2026, 10, 19, 8);
const today = '2026-11-19';
const base = (ageGroup: 'mam' | 'choi' | 'cay' = 'choi'): ProgressDoc =>
  emptyProgress({ profileId: 'p1', deviceId: 'dev-a', now, ageGroup, avatar: 'fox', settings: {} });
const withDone = (doc: ProgressDoc, ids: Record<string, 1 | 2 | 3>): ProgressDoc => ({
  ...doc,
  levels: Object.fromEntries(Object.entries(ids).map(([id, bestStars]) => [id, { bestStars, firstDoneAt: 'x' }])),
});
const withItems = (doc: ProgressDoc, byDevice: Record<string, Record<string, ItemCounter>>): ProgressDoc => ({
  ...doc,
  byDevice: Object.fromEntries(Object.entries(byDevice).map(([dev, items]) => [dev, { ...emptyCounters(), items }])),
});
const lv = (id: string, items: string[] = ['en-apple']): Level => ({ id, game: 'match', items });
const region = (subject: Subject, id: string, levels: Level[]): Region => ({
  id,
  subject,
  order: 1,
  titleVi: id,
  titleTarget: id,
  levels,
});
const small: MissionOptions['regions'] = {
  en: [region('en', 'en-r1', [lv('e1'), lv('e2')])],
  ja: [region('ja', 'ja-r1', [lv('j1', ['ja-mizu'])])],
  it: [],
};
const opts = (over: Partial<MissionOptions> = {}): MissionOptions => ({ now, ...over });
const levelIds = (m: Mission) => m.tasks.flatMap((t) => (t.kind === 'level' ? [t.levelId] : []));
const review = (m: Mission) => m.tasks.find((t) => t.kind === 'review') as { itemIds: string[]; id: string };

describe('makeMission', () => {
  it('đã có nhiệm vụ hôm nay thì trả lại nguyên, không tạo lại', () => {
    const mission: Mission = { createdAt: 'x', tasks: [], done: [] };
    const doc = { ...base(), missions: { [today]: mission } };
    expect(makeMission(doc, today, 'en', opts())).toBe(mission);
  });

  it('hồ sơ mới: 3 màn mở theo đảo chơi gần nhất trước, ôn tập bằng từ màn 1 của đảo đó', () => {
    const m = makeMission(base(), today, 'ja', opts());
    expect(m.createdAt).toBe(now.toISOString());
    expect(m.done).toEqual([]);
    expect(m.tasks).toEqual([
      { id: 'level:ja-r1-l1', kind: 'level', levelId: 'ja-r1-l1' },
      { id: 'level:en-r1-l1', kind: 'level', levelId: 'en-r1-l1' },
      { id: 'level:it-r1-l1', kind: 'level', levelId: 'it-r1-l1' },
      { id: 'review:2026-11-19', kind: 'review', itemIds: expect.any(Array) },
    ]);
    expect(review(m).itemIds).toEqual(['ja-neko', 'ja-inu', 'ja-sakana', 'ja-tori', 'ja-usagi', 'ja-ringo']);
  });

  it('tất định: cùng đầu vào cho cùng kết quả', () => {
    const doc = withItems(withDone(base(), { 'en-r1-l1': 2 }), {
      a: { 'en-cat': { seen: 2, wrong: 1, lastDay: today } },
    });
    expect(makeMission(doc, today, 'en', opts())).toEqual(makeMission(doc, today, 'en', opts()));
  });

  it('mã task ổn định theo màn và theo ngày', () => {
    expect(levelTaskId('en-r1-l1')).toBe('level:en-r1-l1');
    expect(reviewTaskId(today)).toBe('review:2026-11-19');
  });

  it('màn đã vượt như màn mở, sau các màn mở (engagement chốt 2026-12-15)', () => {
    const regions: MissionOptions['regions'] = {
      en: [
        region('en', 'en-r1', [lv('a1'), lv('a2')]),
        { ...region('en', 'en-r2', [lv('b1'), lv('b2')]), order: 2 },
        { ...region('en', 'en-r3', [lv('c1')]), order: 3 },
      ],
      ja: [],
      it: [],
    };
    const doc = { ...withDone(base(), { a1: 3 }), skips: { 'en-r2': { at: 'x', score: 10 } } };
    // Vượt r2 mở luôn r3: màn mở a2, c1 trước, rồi màn đã vượt b1
    expect(levelIds(makeMission(doc, today, 'en', opts({ regions })))).toEqual(['a2', 'c1', 'b1']);
  });

  it('thiếu màn mở chưa xong thì lấy màn chưa đủ 3 sao, rồi màn sao thấp nhất, không lặp', () => {
    const doc = withDone(base(), { e1: 3, e2: 2, j1: 3 });
    expect(levelIds(makeMission(doc, today, 'en', opts({ regions: small })))).toEqual(['e2', 'e1', 'j1']);
    const full = withDone(base(), { e1: 3, e2: 3, j1: 1 });
    expect(levelIds(makeMission(full, today, 'en', opts({ regions: small })))).toEqual(['j1', 'e1', 'e2']);
  });

  it('nội dung ít hơn 3 màn thì nhiệm vụ có ít task màn hơn', () => {
    const tiny = { en: [region('en', 'en-r1', [lv('e1')])], ja: [], it: [] };
    expect(levelIds(makeMission(base(), today, 'en', opts({ regions: tiny })))).toEqual(['e1']);
  });

  it('màn mở chưa xong đứng trước màn chưa đủ sao, đảo gần nhất trước', () => {
    const doc = withDone(base(), { e1: 1 });
    expect(levelIds(makeMission(doc, today, 'ja', opts({ regions: small })))).toEqual(['j1', 'e2', 'e1']);
  });

  it('ôn tập: xếp tỉ lệ sai giảm dần, rồi ngày gặp cũ trước, cộng bộ đếm mọi máy, chỉ từ của đảo', () => {
    const doc = withItems(base(), {
      a: {
        'en-cat': { seen: 2, wrong: 1, lastDay: '2026-11-10' },
        'en-dog': { seen: 2, wrong: 0, lastDay: '2026-11-01' },
        'en-sun': { seen: 4, wrong: 1, lastDay: '2026-11-05' },
        'ja-mizu': { seen: 1, wrong: 1, lastDay: '2026-11-01' },
        'en-s1-sentence': { seen: 1, wrong: 1, lastDay: '2026-11-01' },
      },
      b: {
        'en-cat': { seen: 2, wrong: 2, lastDay: '2026-11-12' },
        'en-fish': { seen: 4, wrong: 1, lastDay: '2026-11-02' },
        'en-bird': { seen: 0, wrong: 0, lastDay: '2026-11-01' },
      },
    });
    // en-cat 3/4; en-fish và en-sun cùng 1/4 → ngày cũ trước; en-bird và en-dog cùng 0 → ngày rồi id.
    expect(review(makeMission(doc, today, 'en', opts())).itemIds).toEqual([
      'en-cat',
      'en-fish',
      'en-sun',
      'en-bird',
      'en-dog',
    ]);
  });

  it('ôn tập: tối đa 8 từ, nhóm Mầm 5, ghi đè được bằng reviewCount', () => {
    const words = ['en-apple', 'en-cat', 'en-dog', 'en-fish', 'en-bird', 'en-sun', 'en-tree', 'en-red', 'en-book'];
    const items = Object.fromEntries(words.map((w) => [w, { seen: 1, wrong: 0, lastDay: today }]));
    const doc = withItems(base(), { a: items });
    expect(REVIEW_ITEM_COUNT).toEqual({ hat: 5, mam: 5, choi: 8, cay: 8 });
    expect(review(makeMission(doc, today, 'en', opts())).itemIds).toHaveLength(8);
    expect(review(makeMission(doc, today, 'en', opts({ ageGroup: 'mam' }))).itemIds).toHaveLength(5);
    expect(review(makeMission(withItems(base('mam'), { a: items }), today, 'en', opts())).itemIds).toHaveLength(5);
    expect(review(makeMission(doc, today, 'en', opts({ reviewCount: 2 }))).itemIds).toEqual(['en-apple', 'en-bird']);
  });

  it('hồ sơ mới: màn 1 không có từ thì lấy màn có từ đầu tiên; đảo không có màn thì ôn tập rỗng', () => {
    const list = {
      en: [
        region('en', 'en-r1', [
          { id: 'k1', game: 'kana' as const },
          { id: 'e2', game: 'match' as const, newWords: ['en-cat'] },
        ]),
      ],
    };
    expect(review(makeMission(base(), today, 'en', opts({ regions: list }))).itemIds).toEqual(['en-cat']);
    expect(review(makeMission(base(), today, 'it', opts({ regions: small }))).itemIds).toEqual([]);
  });

  it('ôn tập lấy thẻ đến hạn của đảo gần nhất trước (SR-Q2), cắt theo số từ của nhóm tuổi', () => {
    const card = (due: string) => ({ due, ivl: 1, ease: 250, lapses: 0, updatedAt: 'x', updatedBy: 'a' });
    const words = ['en-apple', 'en-cat', 'en-dog', 'en-fish', 'en-bird', 'en-sun'];
    const doc: ProgressDoc = {
      ...withItems(base('mam'), { a: { 'en-red': { seen: 5, wrong: 5, lastDay: today } } }),
      srs: {
        ...Object.fromEntries(words.map((w, i) => [w, card(`2026-11-${10 + i}`)])),
        'en-tree': card('2026-11-20'),
        'ja-mizu': card('2026-11-01'),
      },
    };
    expect(review(makeMission(doc, today, 'en', opts())).itemIds).toEqual(words.slice(0, 5));
    expect(review(makeMission(doc, today, 'ja', opts({ regions: small }))).itemIds).toEqual(['ja-mizu']);
    // Không có thẻ đến hạn ở đảo đó: như cũ (từ hay sai)
    const notDue = { ...doc, srs: { 'en-apple': card('2026-11-20') } };
    expect(review(makeMission(notDue, today, 'en', opts())).itemIds).toEqual(['en-red']);
  });
});
