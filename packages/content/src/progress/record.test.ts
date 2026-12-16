import { describe, expect, it } from 'vitest';
import { emptyProgress } from './migrate';
import { addSorted, emptyCounters, isStarLevel, recordLevel, type RecordContext } from './record';
import type { ProgressDoc } from './types';

const created = new Date(2026, 10, 1, 9);
const base = (): ProgressDoc =>
  emptyProgress({
    profileId: 'p1',
    deviceId: 'dev-a',
    now: created,
    ageGroup: 'choi',
    avatar: 'fox',
    settings: { rate: 1 },
  });
const at = (day: number, hour = 10): Date => new Date(2026, 10, day, hour);
const ctx = (now: Date, over: Partial<RecordContext> = {}): RecordContext => ({
  deviceId: 'dev-a',
  now,
  ageGroup: 'choi',
  ...over,
});
const play = (
  levelId: string | undefined,
  stars = 2,
  extra: { firstTry?: string[]; wrong?: string[]; hinted?: string[] } = {},
) => ({
  ...(levelId === undefined ? {} : { levelId }),
  stars,
  firstTry: extra.firstTry ?? [],
  wrong: extra.wrong ?? [],
  ...(extra.hinted ? { hinted: extra.hinted } : {}),
});

describe('isStarLevel', () => {
  it('chỉ màn thật mới ghi sao', () => {
    expect(isStarLevel('en-r1-1')).toBe(true);
    expect(isStarLevel('en-match-free')).toBe(false);
    expect(isStarLevel('review-2026-11-19')).toBe(false);
    // Thử thách tốc độ không ghi sao, không vào `levels` (phase-2 design §2.5)
    expect(isStarLevel('typing-speed')).toBe(false);
    expect(isStarLevel('typing-l1')).toBe(true);
    expect(isStarLevel(undefined)).toBe(false);
  });
});

describe('addSorted', () => {
  it('thêm và sắp xếp, không trùng, không sửa danh sách cũ', () => {
    const list = ['2026-11-02'];
    expect(addSorted(list, '2026-11-01')).toEqual(['2026-11-01', '2026-11-02']);
    expect(addSorted(list, '2026-11-02')).toEqual(['2026-11-02']);
    expect(list).toEqual(['2026-11-02']);
  });
});

describe('recordLevel', () => {
  it('lần xong đầu ghi sao, thời điểm xong đầu, ngày học và số lần chơi', () => {
    const now = at(19);
    const doc = recordLevel(base(), play('en-r1-1', 2), ctx(now));
    expect(doc.levels['en-r1-1']).toEqual({ bestStars: 2, firstDoneAt: now.toISOString() });
    expect(doc.activeDays).toEqual(['2026-11-19']);
    expect(doc.byDevice['dev-a']!.plays).toEqual({ 'en-r1-1': 1 });
  });

  it('sao chỉ tăng, không giảm; giữ thời điểm xong đầu', () => {
    let doc = recordLevel(base(), play('en-r1-1', 2), ctx(at(19)));
    doc = recordLevel(doc, play('en-r1-1', 1), ctx(at(20)));
    expect(doc.levels['en-r1-1']).toEqual({ bestStars: 2, firstDoneAt: at(19).toISOString() });
    doc = recordLevel(doc, play('en-r1-1', 3), ctx(at(21)));
    expect(doc.levels['en-r1-1']!.bestStars).toBe(3);
    expect(doc.byDevice['dev-a']!.plays['en-r1-1']).toBe(3);
    expect(doc.activeDays).toEqual(['2026-11-19', '2026-11-20', '2026-11-21']);
  });

  it('số sao lạ được đưa về 1–3', () => {
    expect(recordLevel(base(), play('a', 0), ctx(at(19))).levels.a!.bestStars).toBe(1);
    expect(recordLevel(base(), play('a', 7), ctx(at(19))).levels.a!.bestStars).toBe(3);
    expect(recordLevel(base(), play('a', 2.4), ctx(at(19))).levels.a!.bestStars).toBe(2);
    expect(recordLevel(base(), play('a', Number.NaN), ctx(at(19))).levels.a!.bestStars).toBe(1);
  });

  it('chơi hai lần trong ngày thì ngày học không trùng', () => {
    let doc = recordLevel(base(), play('a'), ctx(at(19, 8)));
    doc = recordLevel(doc, play('b'), ctx(at(19, 20)));
    expect(doc.activeDays).toEqual(['2026-11-19']);
  });

  it('kết quả từng từ: gặp cho đúng ngay ∪ sai ∪ được chỉ, sai cho từ sai, ngày gặp gần nhất', () => {
    let doc = recordLevel(
      base(),
      play('a', 2, { firstTry: ['x', 'y'], wrong: ['y', 'z'], hinted: ['h'] }),
      ctx(at(19)),
    );
    expect(doc.byDevice['dev-a']!.items).toEqual({
      x: { seen: 1, wrong: 0, lastDay: '2026-11-19' },
      y: { seen: 1, wrong: 1, lastDay: '2026-11-19' },
      z: { seen: 1, wrong: 1, lastDay: '2026-11-19' },
      h: { seen: 1, wrong: 0, lastDay: '2026-11-19' },
    });
    doc = recordLevel(doc, play('a', 3, { firstTry: ['z'] }), ctx(at(21)));
    expect(doc.byDevice['dev-a']!.items.z).toEqual({ seen: 2, wrong: 1, lastDay: '2026-11-21' });
    expect(doc.byDevice['dev-a']!.items.x).toEqual({ seen: 1, wrong: 0, lastDay: '2026-11-19' });
  });

  it('đếm theo từng máy, không đụng bộ đếm của máy khác', () => {
    let doc = recordLevel(base(), play('a'), ctx(at(19)));
    doc = recordLevel(doc, play('a'), ctx(at(19), { deviceId: 'dev-b' }));
    expect(doc.byDevice['dev-a']!.plays.a).toBe(1);
    expect(doc.byDevice['dev-b']!.plays.a).toBe(1);
  });

  it('Chơi tự do và trận ôn tập: ghi ngày học và từng từ, không ghi sao màn, không đếm lượt chơi', () => {
    for (const levelId of ['en-match-free', 'review-2026-11-19', undefined]) {
      const doc = recordLevel(base(), play(levelId, 3, { firstTry: ['x'] }), ctx(at(19)));
      expect(doc.levels).toEqual({});
      expect(doc.activeDays).toEqual(['2026-11-19']);
      expect(doc.byDevice['dev-a']!.plays).toEqual({});
      expect(doc.byDevice['dev-a']!.items.x!.seen).toBe(1);
    }
  });

  it('nhóm Mầm và Hạt được quà Đèn Pin một lần mỗi ngày học; Chồi / Cây không', () => {
    let doc = recordLevel(base(), play('a'), ctx(at(19, 8), { ageGroup: 'mam' }));
    doc = recordLevel(doc, play('b'), ctx(at(19, 9), { ageGroup: 'mam' }));
    expect(doc.hintGiftDays).toEqual(['2026-11-19']);
    doc = recordLevel(doc, play('c'), ctx(at(20), { ageGroup: 'choi' }));
    expect(doc.hintGiftDays).toEqual(['2026-11-19']);
    doc = recordLevel(doc, play('en-match-free'), ctx(at(21), { ageGroup: 'mam' }));
    expect(doc.hintGiftDays).toEqual(['2026-11-19', '2026-11-21']);
    doc = recordLevel(doc, play('d'), ctx(at(22), { ageGroup: 'hat' }));
    expect(doc.hintGiftDays).toEqual(['2026-11-19', '2026-11-21', '2026-11-22']);
  });

  it('đánh dấu task màn của nhiệm vụ hôm nay khi xong đúng màn đó', () => {
    const doc: ProgressDoc = {
      ...base(),
      missions: {
        '2026-11-19': {
          createdAt: at(19, 7).toISOString(),
          tasks: [
            { id: 'level:a', kind: 'level', levelId: 'a' },
            { id: 'level:b', kind: 'level', levelId: 'b' },
            { id: 'review', kind: 'review', itemIds: ['x'] },
          ],
          done: [],
        },
      },
    };
    let next = recordLevel(doc, play('b'), ctx(at(19)));
    expect(next.missions['2026-11-19']!.done).toEqual(['level:b']);
    next = recordLevel(next, play('b'), ctx(at(19)));
    expect(next.missions['2026-11-19']!.done).toEqual(['level:b']);
    next = recordLevel(next, play('a'), ctx(at(19)));
    expect(next.missions['2026-11-19']!.done).toEqual(['level:a', 'level:b']);
    next = recordLevel(next, play('zzz'), ctx(at(19)));
    expect(next.missions['2026-11-19']!.done).toEqual(['level:a', 'level:b']);
  });

  it('việc đổi món (learning-loop §4.3): Ba sao cần 3 sao, Chơi tự do theo mã -free, Luyện gõ theo bài', () => {
    const doc: ProgressDoc = {
      ...base(),
      missions: {
        '2026-11-19': {
          createdAt: at(19, 7).toISOString(),
          tasks: [
            { id: 'level:a', kind: 'level', levelId: 'a' },
            { id: 'stars:a', kind: 'stars', levelId: 'a' },
            { id: 'free:en-match', kind: 'free', subject: 'en', game: 'match' },
            { id: 'typing:typing-l2', kind: 'typing', levelId: 'typing-l2' },
            { id: 'review:2026-11-19', kind: 'review', itemIds: ['x'] },
          ],
          done: [],
        },
      },
    };
    const done = (d: ProgressDoc) => d.missions['2026-11-19']!.done;
    // 2 sao: xong việc màn, chưa xong Ba sao
    let next = recordLevel(doc, play('a', 2), ctx(at(19)));
    expect(done(next)).toEqual(['level:a']);
    // Một lượt 3 sao xong cả hai việc của cùng màn
    expect(done(recordLevel(doc, play('a', 3), ctx(at(19))))).toEqual(['level:a', 'stars:a']);
    next = recordLevel(next, play('a', 3), ctx(at(19)));
    expect(done(next)).toEqual(['level:a', 'stars:a']);
    // Chơi tự do trò khác, đảo khác: không xong; đúng `en-match-free` thì xong (lượt không ghi sao)
    next = recordLevel(next, play('ja-match-free'), ctx(at(19)));
    next = recordLevel(next, play('en-rain-free'), ctx(at(19)));
    expect(done(next)).toEqual(['level:a', 'stars:a']);
    next = recordLevel(next, play('en-match-free', 1), ctx(at(19)));
    expect(done(next)).toEqual(['free:en-match', 'level:a', 'stars:a']);
    expect(next.levels['en-match-free']).toBeUndefined();
    // Bài gõ khác không xong; đúng bài thì xong (1 sao cũng được)
    next = recordLevel(next, play('typing-l1', 3), ctx(at(19)));
    expect(done(next)).not.toContain('typing:typing-l2');
    next = recordLevel(next, play('typing-l2', 1), ctx(at(19)));
    expect(done(next)).toEqual(['free:en-match', 'level:a', 'stars:a', 'typing:typing-l2']);
    // Lượt ôn giữ luật cũ: chỉ phần 1 đánh dấu task ôn
    expect(done(recordLevel(next, play('review-2026-11-19-0-2', 3), ctx(at(19))))).not.toContain('review:2026-11-19');
    expect(done(recordLevel(next, play('review-2026-11-19-0-1', 3), ctx(at(19))))).toContain('review:2026-11-19');
    // Nhiệm vụ ngày khác không bị đánh dấu
    expect(recordLevel(doc, play('a', 3), ctx(at(20))).missions['2026-11-19']!.done).toEqual([]);
  });

  it('trận ôn tập đánh dấu task ôn tập của nhiệm vụ ngày ghi trong mã, kể cả khi xong sau nửa đêm', () => {
    const mission = {
      createdAt: at(19, 7).toISOString(),
      tasks: [
        { id: 'level:a', kind: 'level' as const, levelId: 'a' },
        { id: 'review', kind: 'review' as const, itemIds: ['x'] },
      ],
      done: [],
    };
    const doc: ProgressDoc = { ...base(), missions: { '2026-11-19': mission } };
    const next = recordLevel(doc, play('review-2026-11-19', 3), ctx(at(20, 0)));
    expect(next.missions['2026-11-19']!.done).toEqual(['review']);
    expect(next.activeDays).toEqual(['2026-11-20']);
    const noMission = recordLevel(base(), play('review-2026-11-19', 3), ctx(at(19)));
    expect(noMission.missions).toEqual({});
  });

  it('không có nhiệm vụ hôm nay thì không tạo nhiệm vụ', () => {
    expect(recordLevel(base(), play('a'), ctx(at(19))).missions).toEqual({});
  });

  it('cắt nhiệm vụ cũ hơn 14 ngày và phút chơi cũ hơn 30 ngày, ở mọi máy', () => {
    const mission = { createdAt: at(1).toISOString(), tasks: [], done: [] };
    const doc: ProgressDoc = {
      ...base(),
      missions: { '2026-11-06': mission, '2026-11-05': mission },
      byDevice: {
        'dev-a': { ...emptyCounters(), minutes: { '2026-10-21': 5, '2026-10-20': 7 } },
        'dev-b': { ...emptyCounters(), minutes: { '2026-10-21': 3, '2026-10-01': 9 }, hintsUsed: 2 },
      },
    };
    const next = recordLevel(doc, play('a'), ctx(at(19)));
    expect(Object.keys(next.missions)).toEqual(['2026-11-06']);
    expect(next.byDevice['dev-a']!.minutes).toEqual({ '2026-10-21': 5 });
    expect(next.byDevice['dev-b']).toEqual({ ...emptyCounters(), minutes: { '2026-10-21': 3 }, hintsUsed: 2 });
  });

  it('không sửa gói đầu vào', () => {
    const doc = recordLevel(base(), play('a', 1, { firstTry: ['x'] }), ctx(at(18), { ageGroup: 'mam' }));
    const snapshot = JSON.parse(JSON.stringify(doc)) as unknown;
    recordLevel(doc, play('a', 3, { firstTry: ['x'], wrong: ['y'] }), ctx(at(19), { ageGroup: 'mam' }));
    expect(doc).toEqual(snapshot);
  });
});

describe('recordLevel — lịch ôn (review-srs)', () => {
  const stamp = (now: Date, deviceId = 'dev-a') => ({ updatedAt: now.toISOString(), updatedBy: deviceId });

  it('mọi lượt cập nhật thẻ theo lịch thích ứng (learning-loop §2.1): màn thật, Chơi tự do', () => {
    // Màn thật: gặp lần đầu, kể cả sai hay nhờ Đèn Pin, đều là thẻ 1 ngày, ease 250, đến hạn ngày mai
    let doc = recordLevel(
      base(),
      play('en-r1-1', 3, { firstTry: ['en-apple', 'en-cat'], wrong: ['en-dog'], hinted: ['en-fish'] }),
      ctx(at(19)),
    );
    const day1 = { due: '2026-11-20', ivl: 1, ease: 250, lapses: 0, ...stamp(at(19)) };
    expect(doc.srs).toEqual({ 'en-apple': day1, 'en-cat': day1, 'en-dog': day1, 'en-fish': day1 });

    // Chơi tự do hôm sau: đến hạn → đúng: floor(1 × 250 / 100) = 2 ngày, ease 255; sai: 1 ngày, ease 230, thêm lần quên;
    // Đèn Pin: giữ khoảng và ease, ngày mai
    doc = recordLevel(
      doc,
      play('en-match-free', 2, { firstTry: ['en-apple'], wrong: ['en-cat'], hinted: ['en-dog'] }),
      ctx(at(20)),
    );
    expect(doc.srs['en-apple']).toEqual({ due: '2026-11-22', ivl: 2, ease: 255, lapses: 0, ...stamp(at(20)) });
    expect(doc.srs['en-cat']).toEqual({ due: '2026-11-21', ivl: 1, ease: 230, lapses: 1, ...stamp(at(20)) });
    expect(doc.srs['en-dog']).toEqual({ due: '2026-11-21', ivl: 1, ease: 250, lapses: 0, ...stamp(at(20)) });
    expect(doc.srs['en-fish']).toEqual(day1);

    // Đúng khi chưa đến hạn: lịch không đổi (chỉ bộ đếm tăng)
    const before = doc.srs['en-apple'];
    doc = recordLevel(doc, play('en-r1-1', 3, { firstTry: ['en-apple'] }), ctx(at(21)));
    expect(doc.srs['en-apple']).toBe(before);
    expect(doc.byDevice['dev-a']!.items['en-apple']!.seen).toBe(3);

    // Màn thật ôn trễ 2 ngày: base = 2 + floor(2 / 2) = 3, floor(3 × 255 / 100) = 7 ngày, ease 260
    doc = recordLevel(doc, play('en-r1-1', 3, { firstTry: ['en-apple'] }), ctx(at(24)));
    expect(doc.srs['en-apple']).toEqual({ due: '2026-12-01', ivl: 7, ease: 260, lapses: 0, ...stamp(at(24)) });
  });

  it('lượt ôn: phần 1 đúng làm thẻ thưa ra; phần 2 cùng ngày đúng thì không đổi, sai thì về 1 ngày và ease −20', () => {
    const due = {
      due: '2026-11-20',
      ivl: 5,
      ease: 260,
      lapses: 1,
      updatedAt: at(15).toISOString(),
      updatedBy: 'dev-b',
    };
    let doc: ProgressDoc = { ...base(), srs: { 'en-cat': due, 'en-dog': due } };
    doc = recordLevel(doc, play('review-2026-11-20-0-1', 3, { firstTry: ['en-cat', 'en-dog'] }), ctx(at(20)));
    const part1 = { due: '2026-12-03', ivl: 13, ease: 265, lapses: 1, ...stamp(at(20)) };
    expect(doc.srs).toEqual({ 'en-cat': part1, 'en-dog': part1 });
    doc = recordLevel(
      doc,
      play('review-2026-11-20-0-2', 3, { firstTry: ['en-cat'], wrong: ['en-dog'] }),
      ctx(at(20, 11)),
    );
    expect(doc.srs['en-cat']).toEqual(part1);
    expect(doc.srs['en-dog']).toEqual({ due: '2026-11-21', ivl: 1, ease: 245, lapses: 2, ...stamp(at(20, 11)) });
  });

  it('id câu, chữ kana, mê cung không có thẻ; bộ đếm từng id vẫn ghi', () => {
    const doc = recordLevel(base(), play('ja-r1-2', 3, { firstTry: ['あ', 's-1', 'maze-1'] }), ctx(at(19)));
    expect(doc.srs).toEqual({});
    expect(Object.keys(doc.byDevice['dev-a']!.items).sort()).toEqual(['maze-1', 's-1', 'あ']);
  });

  it('phần 1 của lượt ôn tăng số lượt và số thẻ hôm nay; phần 2 không; màn thường không', () => {
    let doc = recordLevel(base(), play('en-r1-1', 3, { firstTry: ['en-cat'] }), ctx(at(19)));
    expect(doc.byDevice['dev-a']!.review).toEqual({ runs: 0, cards: {} });
    const items = { firstTry: ['en-apple', 'en-cat', 's-1'], wrong: ['en-dog'], hinted: ['en-cat'] };
    doc = recordLevel(doc, play('review-2026-11-20-0-1', 3, items), ctx(at(20)));
    expect(doc.byDevice['dev-a']!.review).toEqual({ runs: 1, cards: { '2026-11-20': 3 } });
    doc = recordLevel(doc, play('review-2026-11-20-0-2', 3, items), ctx(at(20)));
    expect(doc.byDevice['dev-a']!.review).toEqual({ runs: 1, cards: { '2026-11-20': 3 } });
    doc = recordLevel(doc, play('review-2026-11-20-1-1', 3, { firstTry: ['en-sun'] }), ctx(at(20, 11)));
    expect(doc.byDevice['dev-a']!.review).toEqual({ runs: 2, cards: { '2026-11-20': 4 } });
    // Lượt ôn cũng cập nhật thẻ
    expect(doc.srs['en-sun']!.due).toBe('2026-11-21');
    // "Chơi lại" phần 1 (cùng mã, lượt đã đếm): không đếm lượt, không tính trần ngày lần nữa; thẻ vẫn cập nhật
    doc = recordLevel(doc, play('review-2026-11-20-1-1', 3, { wrong: ['en-sun'] }), ctx(at(20, 12)));
    expect(doc.byDevice['dev-a']!.review).toEqual({ runs: 2, cards: { '2026-11-20': 4 } });
    expect(doc.srs['en-sun']!.lapses).toBe(1);
    // Mã cũ `review-<ngày>` không có số lượt: luôn đếm
    doc = recordLevel(doc, play('review-2026-11-20', 3, { firstTry: ['en-cat'] }), ctx(at(20, 13)));
    expect(doc.byDevice['dev-a']!.review.runs).toBe(3);
  });

  it('task ôn của nhiệm vụ xong ở phần 1, phần 2 không đánh dấu lại', () => {
    const mission = {
      createdAt: at(19, 7).toISOString(),
      tasks: [{ id: 'review:2026-11-19', kind: 'review' as const, itemIds: ['en-cat'] }],
      done: [],
    };
    const doc: ProgressDoc = { ...base(), missions: { '2026-11-19': mission } };
    expect(recordLevel(doc, play('review-2026-11-19-4-2'), ctx(at(19))).missions['2026-11-19']!.done).toEqual([]);
    expect(recordLevel(doc, play('review-2026-11-19-4-1'), ctx(at(19))).missions['2026-11-19']!.done).toEqual([
      'review:2026-11-19',
    ]);
  });

  it('cắt số thẻ ôn theo ngày cũ hơn 30 ngày ở mọi máy, giữ số lượt', () => {
    const doc: ProgressDoc = {
      ...base(),
      byDevice: {
        'dev-a': { ...emptyCounters(), review: { runs: 5, cards: { '2026-10-21': 5, '2026-10-20': 7 } } },
        'dev-b': { ...emptyCounters(), review: { runs: 2, cards: { '2026-10-01': 9 } } },
      },
    };
    const next = recordLevel(doc, play('a'), ctx(at(19)));
    expect(next.byDevice['dev-a']!.review).toEqual({ runs: 5, cards: { '2026-10-21': 5 } });
    expect(next.byDevice['dev-b']!.review).toEqual({ runs: 2, cards: {} });
  });
});
