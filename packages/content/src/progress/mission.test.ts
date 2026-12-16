import { describe, expect, it } from 'vitest';
import { TYPING_LESSONS } from '../typing';
import type { Level, Region, Subject } from '../types';
import { emptyCounters } from './record';
import { emptyProgress } from './migrate';
import {
  dayIndex,
  freePlayId,
  freeTaskId,
  levelTaskId,
  makeMission,
  MISSION_LEVEL_TASKS,
  REVIEW_ITEM_COUNT,
  reviewTaskId,
  starsTaskId,
  typingTaskId,
  VARIETY_KINDS,
  type MissionOptions,
} from './mission';
import type { ItemCounter, Mission, ProgressDoc } from './types';

const now = new Date(2026, 10, 19, 8);
const today = '2026-11-19';
const base = (ageGroup: 'hat' | 'mam' | 'choi' | 'cay' = 'choi'): ProgressDoc =>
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
const variety = (m: Mission) => m.tasks.find((t) => t.kind !== 'level' && t.kind !== 'review');
const review = (m: Mission) => m.tasks.find((t) => t.kind === 'review') as { itemIds: string[]; id: string };

describe('makeMission', () => {
  it('đã có nhiệm vụ hôm nay thì trả lại nguyên, không tạo lại', () => {
    const mission: Mission = { createdAt: 'x', tasks: [], done: [] };
    const doc = { ...base(), missions: { [today]: mission } };
    expect(makeMission(doc, today, 'en', opts())).toBe(mission);
  });

  it('hồ sơ mới: 2 màn mở theo đảo chơi gần nhất trước, việc đổi món, ôn tập bằng từ màn 1 của đảo đó', () => {
    const m = makeMission(base(), today, 'ja', opts());
    expect(m.createdAt).toBe(now.toISOString());
    expect(m.done).toEqual([]);
    // Ngày này bắt đầu ở "Ba sao" (chưa có màn nào xong nên bỏ), sang "Chơi tự do" với trò của màn 1 đảo vừa chơi
    expect(m.tasks).toEqual([
      { id: 'level:ja-r1-l1', kind: 'level', levelId: 'ja-r1-l1' },
      { id: 'level:en-r1-l1', kind: 'level', levelId: 'en-r1-l1' },
      { id: 'free:ja-match', kind: 'free', subject: 'ja', game: 'match' },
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

  it('mã task ổn định theo màn, theo ngày, theo trò, theo bài', () => {
    expect(levelTaskId('en-r1-l1')).toBe('level:en-r1-l1');
    expect(reviewTaskId(today)).toBe('review:2026-11-19');
    expect(starsTaskId('en-r1-l1')).toBe('stars:en-r1-l1');
    expect(freeTaskId('en', 'match')).toBe('free:en-match');
    expect(freePlayId('en', 'match')).toBe('en-match-free');
    expect(typingTaskId('typing-l3')).toBe('typing:typing-l3');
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
    // Vượt r2 mở luôn r3: màn mở a2, c1 trước, rồi màn đã vượt b1 (Hạt không có việc đổi món nên thấy đủ 3 màn)
    expect(levelIds(makeMission(doc, today, 'en', opts({ regions, ageGroup: 'hat' })))).toEqual(['a2', 'c1', 'b1']);
    expect(levelIds(makeMission(doc, today, 'en', opts({ regions })))).toEqual(['a2', 'c1']);
    // Màn đã vượt không có sao (EN-Q20) nên không thành việc "Ba sao"; chỉ màn đã chơi chưa đủ sao
    const twoStars = { ...doc, levels: { a1: { bestStars: 2 as const, firstDoneAt: 'x' } } };
    expect(variety(makeMission(twoStars, today, 'en', opts({ regions })))).toEqual({
      id: 'stars:a1',
      kind: 'stars',
      levelId: 'a1',
    });
    expect(variety(makeMission(doc, today, 'en', opts({ regions })))?.kind).toBe('free');
  });

  it('thiếu màn mở chưa xong thì lấy màn chưa đủ 3 sao, rồi màn sao thấp nhất, không lặp', () => {
    expect(MISSION_LEVEL_TASKS).toBe(2);
    const doc = withDone(base(), { e1: 3, e2: 2, j1: 3 });
    expect(levelIds(makeMission(doc, today, 'en', opts({ regions: small })))).toEqual(['e2', 'e1']);
    const full = withDone(base(), { e1: 3, e2: 3, j1: 1 });
    expect(levelIds(makeMission(full, today, 'en', opts({ regions: small })))).toEqual(['j1', 'e1']);
  });

  it('nội dung ít hơn 3 màn thì nhiệm vụ có ít task màn hơn', () => {
    const tiny = { en: [region('en', 'en-r1', [lv('e1')])], ja: [], it: [] };
    expect(levelIds(makeMission(base(), today, 'en', opts({ regions: tiny })))).toEqual(['e1']);
  });

  it('màn mở chưa xong đứng trước màn chưa đủ sao, đảo gần nhất trước', () => {
    const doc = withDone(base(), { e1: 1 });
    const m = makeMission(doc, today, 'ja', opts({ regions: small }));
    expect(levelIds(m)).toEqual(['j1', 'e2']);
    // Màn chưa đủ sao còn lại thành việc "Ba sao"
    expect(variety(m)).toEqual({ id: 'stars:e1', kind: 'stars', levelId: 'e1' });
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

describe('việc đổi món (learning-loop design §4.2)', () => {
  /** Ngày thứ `i` tính từ mốc thứ Hai 2026-01-05. */
  const day = (i: number) => `2026-01-${String(5 + i).padStart(2, '0')}`;
  const at = (d: string) => opts({ now: new Date(`${d}T08:00:00`) });
  const four: MissionOptions['regions'] = {
    en: [region('en', 'en-r1', [lv('e1'), lv('e2'), lv('e3'), lv('e4')])],
    ja: [region('ja', 'ja-r1', [lv('j1', ['ja-mizu'])])],
    it: [],
  };
  // e1 2 sao: e2 và j1 là màn mở, e1 là ứng viên Ba sao; Chơi tự do có Ghép Đôi; Luyện gõ bài 1
  const doc = (ageGroup: 'hat' | 'mam' | 'choi' | 'cay' = 'choi') => withDone(base(ageGroup), { e1: 2 });
  const allTyping = withDone(base(), Object.fromEntries(TYPING_LESSONS.map((l) => [l.id, 3 as const]))).levels;

  it('dayIndex đếm từ thứ Hai 2026-01-05, ngày trước mốc âm', () => {
    expect(dayIndex('2026-01-05')).toBe(0);
    expect(dayIndex('2026-01-12')).toBe(7);
    expect(dayIndex('2026-01-04')).toBe(-1);
    expect(VARIETY_KINDS).toEqual({
      hat: [],
      mam: ['free', 'typing'],
      choi: ['stars', 'free', 'typing'],
      cay: ['stars', 'free', 'typing'],
    });
  });

  it('Chồi / Cây xoay Ba sao → Chơi tự do → Luyện gõ theo ngày, 7 ngày liền', () => {
    for (const group of ['choi', 'cay'] as const) {
      const kinds = [0, 1, 2, 3, 4, 5, 6].map((i) =>
        variety(makeMission(doc(group), day(i), 'en', { ...at(day(i)), regions: four })),
      );
      expect(kinds.map((t) => t?.kind)).toEqual(['stars', 'free', 'typing', 'stars', 'free', 'typing', 'stars']);
      expect(kinds[0]).toEqual({ id: 'stars:e1', kind: 'stars', levelId: 'e1' });
      expect(kinds[1]).toEqual({ id: 'free:en-match', kind: 'free', subject: 'en', game: 'match' });
      expect(kinds[2]).toEqual({ id: 'typing:typing-l1', kind: 'typing', levelId: 'typing-l1' });
    }
    // Ngày trước mốc vẫn xoay đúng vòng (không chỉ số âm)
    const before = makeMission(doc(), '2026-01-04', 'en', { ...at('2026-01-04'), regions: four });
    expect(variety(before)?.kind).toBe('typing');
  });

  it('Mầm không có Ba sao: xoay Chơi tự do → Luyện gõ; mỗi nhóm có 2 màn + đổi món + ôn', () => {
    const kinds = [0, 1, 2, 3, 4, 5, 6].map(
      (i) => variety(makeMission(doc('mam'), day(i), 'en', { ...at(day(i)), regions: four }))?.kind,
    );
    expect(kinds).toEqual(['free', 'typing', 'free', 'typing', 'free', 'typing', 'free']);
    for (const group of ['mam', 'choi', 'cay'] as const) {
      const m = makeMission(doc(group), day(0), 'en', { ...at(day(0)), regions: four });
      expect(m.tasks.map((t) => t.kind)).toEqual([
        'level',
        'level',
        expect.not.stringMatching(/level|review/),
        'review',
      ]);
      expect(levelIds(m)).toEqual(['e2', 'j1']);
    }
  });

  it('Hạt không có việc đổi món: thêm một màn nữa theo luật cũ', () => {
    const m = makeMission(doc('hat'), day(1), 'en', { ...at(day(1)), regions: four });
    expect(m.tasks.map((t) => t.kind)).toEqual(['level', 'level', 'level', 'review']);
    expect(levelIds(m)).toEqual(['e2', 'j1', 'e1']);
  });

  it('loại của ngày không có ứng viên thì thử loại sau; không loại nào có thì thêm màn thứ ba', () => {
    const withFour = (d: ProgressDoc, i: number, subject: Subject = 'en') =>
      makeMission(d, day(i), subject, { ...at(day(i)), regions: four });
    // Ngày của Luyện gõ mà đã xong hết bài → sang Ba sao
    const typed = { ...doc(), levels: { ...doc().levels, ...allTyping } };
    expect(variety(withFour(typed, 2))).toEqual({ id: 'stars:e1', kind: 'stars', levelId: 'e1' });
    // Ngày của Ba sao mà không có màn chưa đủ sao → Chơi tự do
    expect(variety(withFour(base(), 0))?.kind).toBe('free');
    // Đảo vừa chơi không có màn (Chơi tự do không có trò), không màn nào thiếu sao, đã gõ hết: màn thứ ba
    const none = { ...base(), levels: { ...allTyping, e1: { bestStars: 3 as const, firstDoneAt: 'x' } } };
    const m = withFour(none, 0, 'it');
    expect(m.tasks.map((t) => t.kind)).toEqual(['level', 'level', 'level', 'review']);
    expect(levelIds(m)).toEqual(['e2', 'j1', 'e1']);
  });

  it('Chơi tự do bỏ màn trùm, trò góc, trò không hợp đảo; chọn trò theo ngày', () => {
    const mixed: MissionOptions['regions'] = {
      en: [
        region('en', 'en-r1', [
          { id: 'k1', game: 'kana', kana: ['あ'] },
          { id: 't1', game: 'trace', items: ['en-apple'] },
          { id: 'g1', game: 'typing' },
          { id: 'r1', game: 'rain', items: ['en-apple'] },
          { id: 'm1', game: 'match', items: ['en-cat'] },
          { id: 'b1', game: 'boss', kind: 'boss', items: ['en-cat'] },
        ]),
      ],
      ja: [],
      it: [],
    };
    const done = withDone(base(), { k1: 3, t1: 3, g1: 3, r1: 3, m1: 3, b1: 3 });
    const free = (i: number) => variety(makeMission(done, day(i), 'en', { ...at(day(i)), regions: mixed }));
    // Trò xoay theo vòng loại việc (⌊dayIndex / 3⌋ với Chồi): ngày 1 vòng 0 = Mưa Chữ, ngày 4 vòng 1 = Ghép Đôi, ngày 7
    // vòng 2 = Mưa Chữ; ngày trước mốc (−2, vòng −1) vẫn ra trò hợp lệ
    expect(free(1)).toEqual({ id: 'free:en-rain', kind: 'free', subject: 'en', game: 'rain' });
    expect(free(4)).toEqual({ id: 'free:en-match', kind: 'free', subject: 'en', game: 'match' });
    expect(free(7)?.id).toBe('free:en-rain');
    const before = makeMission(done, '2026-01-03', 'en', { ...at('2026-01-03'), regions: mixed });
    expect(variety(before)?.id).toBe('free:en-match');
  });

  it('tất định, và nhiệm vụ đã có giữ nguyên dù ngày khác loại', () => {
    const d = doc();
    const o = { ...at(day(0)), regions: four };
    expect(makeMission(d, day(0), 'en', o)).toEqual(makeMission(d, day(0), 'en', o));
    const kept = { ...d, missions: { [day(1)]: makeMission(d, day(0), 'en', o) } };
    expect(makeMission(kept, day(1), 'en', o)).toBe(kept.missions[day(1)]);
  });
});
