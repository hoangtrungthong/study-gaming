import { describe, expect, it } from 'vitest';
import { addDays } from './day';
import {
  FUTURE_STAMP_SLACK_MS,
  MISSING_STAMP_AT,
  emptyProgress,
  migrateProgress as migrateAt,
  shiftOwnStamps,
} from './migrate';
import { regions } from '../regions';
import { canTrySkip } from './skipTest';
import { PROGRESS_SCHEMA, schemaOf, type ProgressDoc } from './types';

const now = new Date('2026-11-19T03:00:00.000Z');
/** Giờ đọc của các test không nói về kẹp: muộn hơn mọi dấu sửa / khoá ngày của mẫu, nên không có gì bị kẹp. */
const READ_AT = new Date('2030-01-01T00:00:00.000Z');
const migrateProgress = (raw: unknown, at: Date = READ_AT) => migrateAt(raw, at);
const fresh = () =>
  emptyProgress({
    profileId: 'p1',
    deviceId: 'dev-a',
    now,
    ageGroup: 'mam',
    avatar: 'fox',
    settings: { rate: 0.8, voices: { en: 'x' } },
  });

describe('emptyProgress', () => {
  it('tạo gói trống với dấu sửa là máy tạo, lúc tạo', () => {
    expect(fresh()).toEqual({
      schema: 6,
      profileId: 'p1',
      createdAt: '2026-11-19T03:00:00.000Z',
      profile: { ageGroup: 'mam', avatar: 'fox', updatedAt: '2026-11-19T03:00:00.000Z', updatedBy: 'dev-a' },
      settings: { rate: 0.8, voices: { en: 'x' }, updatedAt: '2026-11-19T03:00:00.000Z', updatedBy: 'dev-a' },
      levels: {},
      activeDays: [],
      missions: {},
      introSeen: false,
      hintGiftDays: [],
      byDevice: {},
      srs: {},
    });
  });
});

describe('emptyProgress — hồ sơ Hạt', () => {
  it('mọi hồ sơ, kể cả Hạt, mang schema 6 (phase-2 P2-Q28 (a), learning-loop LL-Q4, engagement EN-Q27)', () => {
    const hat = emptyProgress({
      profileId: 'p2',
      deviceId: 'dev-a',
      now,
      ageGroup: 'hat',
      avatar: 'fox',
      settings: {},
    });
    expect(hat).toMatchObject({ schema: 6, profile: { ageGroup: 'hat' } });
    expect(schemaOf(hat)).toBe(6);
    expect(schemaOf(fresh())).toBe(6);
    expect(schemaOf()).toBe(6);
  });
});

describe('migrateProgress', () => {
  it('gói đúng đọc lại y nguyên (qua JSON)', () => {
    const full: ProgressDoc = {
      ...fresh(),
      levels: { a: { bestStars: 3, firstDoneAt: '2026-11-19T03:00:00.000Z' } },
      activeDays: ['2026-11-18', '2026-11-19'],
      missions: {
        '2026-11-19': {
          createdAt: '2026-11-19T01:00:00.000Z',
          tasks: [
            { id: 'level:a', kind: 'level', levelId: 'a' },
            { id: 'stars:a', kind: 'stars', levelId: 'a' },
            { id: 'free:en-match', kind: 'free', subject: 'en', game: 'match' },
            { id: 'typing:t1', kind: 'typing', levelId: 't1' },
            { id: 'review', kind: 'review', itemIds: ['x', 'y'] },
          ],
          done: ['level:a'],
        },
      },
      introSeen: true,
      hintGiftDays: ['2026-11-19'],
      byDevice: {
        'dev-a': {
          plays: { a: 2 },
          items: { x: { seen: 3, wrong: 1, lastDay: '2026-11-19' } },
          minutes: { '2026-11-19': 14 },
          hintsUsed: 2,
          adHints: 3,
          review: { runs: 4, cards: { '2026-11-19': 8 } },
        },
      },
      srs: {
        'en-apple': {
          due: '2026-11-26',
          ivl: 13,
          ease: 265,
          lapses: 1,
          updatedAt: '2026-11-19T03:00:00.000Z',
          updatedBy: 'dev-a',
        },
        'en-cat': {
          due: '2026-11-20',
          ivl: 1,
          ease: 130,
          lapses: 0,
          updatedAt: '2026-11-19T03:00:00.000Z',
          updatedBy: 'dev-a',
          kind: 'item',
        },
      },
      claims: {
        'day:2026-11-19': { at: '2026-11-19T03:00:00.000Z', hints: 1 },
        'week:2026-11-16': { at: '2026-11-19T03:00:00.000Z', hints: 3, decor: ['week-1'] },
      },
    };
    expect(migrateProgress(JSON.parse(JSON.stringify(full)))).toEqual(full);
  });

  it.each([
    ['null', null],
    ['chuỗi', 'abc'],
    ['mảng', []],
    ['thiếu schema', { profileId: 'p1' }],
    ['schema không phải số nguyên', { schema: 1.5 }],
    ['schema cũ hơn 1', { schema: 0 }],
  ])('gói hỏng (%s) là invalid', (_, raw) => {
    expect(migrateProgress(raw)).toBe('invalid');
  });

  it('gói 2 / 3 / 4 / 5 (Hạt hoặc nhóm khác) lên 6 không thêm trường nào (phase-2 design §3.2, learning-loop §3.1, engagement §2)', () => {
    expect(PROGRESS_SCHEMA).toBe(6);
    const hat = { ...fresh(), profile: { ...fresh().profile, ageGroup: 'hat' as const } };
    for (const schema of [2, 3, 4, 5]) {
      expect(migrateProgress(JSON.parse(JSON.stringify({ ...hat, schema })))).toEqual(hat);
      const up = migrateProgress(JSON.parse(JSON.stringify({ ...fresh(), schema })));
      expect(up).toEqual(fresh());
      expect(Object.keys(up as object)).toEqual(Object.keys(fresh()));
    }
  });

  it('schema mới hơn bản app hiểu là newer, kể cả khi thiếu trường', () => {
    expect(migrateProgress({ schema: 7 })).toBe('newer');
    expect(migrateProgress({ ...fresh(), schema: 7 })).toBe('newer');
    expect(migrateProgress({ ...fresh(), schema: 99 })).toBe('newer');
  });

  it('gói 4 đọc lại y nguyên typingBest, decor và cài đặt mới (qua JSON)', () => {
    const doc: ProgressDoc = {
      ...fresh(),
      settings: { ...fresh().settings, playLimit: 30, playExtra: 15, littleQwerty: false },
      typingBest: { wpm: 32.5, accuracy: 0.96, at: '2026-12-10T08:00:00.000Z' },
      decor: {
        bonus: { 'en-r1-bonus': '2026-12-09T08:00:00.000Z' },
        room: { shelf: 'en-r1-region', updatedAt: '2026-12-10T09:00:00.000Z', updatedBy: 'dev-a' },
      },
    };
    expect(migrateProgress(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });

  it('typingBest ở biên (wpm 0 / 200, độ chính xác 0 / 1) vẫn giữ', () => {
    const at = '2026-12-10T08:00:00.000Z';
    for (const typingBest of [
      { wpm: 200, accuracy: 1, at },
      { wpm: 0, accuracy: 0, at },
    ]) {
      expect((migrateProgress({ ...fresh(), schema: 4, typingBest }) as ProgressDoc).typingBest).toEqual(typingBest);
    }
  });

  it('typingBest hỏng thì bỏ; decor hỏng từng phần thì bỏ phần đó; thiếu room là phòng trống dấu sớm nhất', () => {
    const at = '2026-12-10T08:00:00.000Z';
    for (const typingBest of [
      'nhanh',
      { wpm: -1, accuracy: 0.9, at },
      { wpm: 30, accuracy: Number.NaN, at },
      { wpm: 30, accuracy: 0.9, at: 'hôm qua' },
      { wpm: '30', accuracy: 0.9, at },
      // Ngoài khoảng (phase-2 P2-4): wpm > 200, độ chính xác ngoài 0…1
      { wpm: 201, accuracy: 0.9, at },
      { wpm: 30, accuracy: 1.5, at },
      { wpm: 30, accuracy: 95, at },
    ]) {
      expect(migrateProgress({ ...fresh(), schema: 4, typingBest })).toEqual(fresh());
    }
    expect(migrateProgress({ ...fresh(), schema: 4, decor: [] })).toEqual(fresh());
    const doc = migrateProgress({
      ...fresh(),
      schema: 4,
      decor: { bonus: { a: at, b: 'hôm qua', c: 3 }, room: { floor: 'rug', wall: 7, updatedAt: 'x' } },
    });
    expect((doc as ProgressDoc).decor).toEqual({
      bonus: { a: at },
      room: { floor: 'rug', updatedAt: MISSING_STAMP_AT, updatedBy: '' },
    });
    expect((migrateProgress({ ...fresh(), schema: 4, decor: {} }) as ProgressDoc).decor).toEqual({
      bonus: {},
      room: { updatedAt: MISSING_STAMP_AT, updatedBy: '' },
    });
  });

  it('nâng thẳng 1 → 6 tạo thẻ gói 5; đọc lại gói đã nâng không đổi', () => {
    const v1: Record<string, unknown> = {
      ...fresh(),
      schema: 1,
      byDevice: {
        'dev-a': {
          plays: {},
          items: { 'en-cat': { seen: 2, wrong: 1, lastDay: '2026-11-10' } },
          minutes: {},
          hintsUsed: 0,
          adHints: 0,
        },
      },
    };
    delete v1.srs;
    const direct = migrateProgress(JSON.parse(JSON.stringify(v1))) as ProgressDoc;
    expect(direct.schema).toBe(6);
    expect(direct.srs['en-cat']).toMatchObject({ ivl: 1, ease: 250, due: '2026-11-11' });
    expect(migrateProgress(JSON.parse(JSON.stringify(direct)))).toEqual(direct);
  });

  it.each([
    ['thiếu profileId', { profileId: undefined }],
    ['profileId rỗng', { profileId: '' }],
    ['createdAt hỏng', { createdAt: 'hôm qua' }],
    ['thiếu profile', { profile: undefined }],
    ['nhóm tuổi lạ', { profile: { ageGroup: 'baby', avatar: 'fox' } }],
  ])('thiếu trường định danh (%s) là invalid', (_, over) => {
    expect(migrateProgress({ ...fresh(), ...over })).toBe('invalid');
  });

  it('thiếu các trường khác thì lấy giá trị trống; dấu sửa thiếu là sớm nhất', () => {
    const doc = migrateProgress({
      schema: 2,
      profileId: 'p1',
      createdAt: '2026-11-01T00:00:00Z',
      profile: { ageGroup: 'cay' },
    });
    expect(doc).toEqual({
      schema: 6,
      profileId: 'p1',
      createdAt: '2026-11-01T00:00:00Z',
      profile: { ageGroup: 'cay', avatar: '', updatedAt: MISSING_STAMP_AT, updatedBy: '' },
      settings: { updatedAt: MISSING_STAMP_AT, updatedBy: '' },
      levels: {},
      activeDays: [],
      missions: {},
      introSeen: false,
      hintGiftDays: [],
      byDevice: {},
      srs: {},
    });
  });

  it('bỏ phần tử hỏng, giữ phần tử đọc được, chuẩn hoá danh sách (thẻ ôn theo luật đọc gói 4)', () => {
    const doc = migrateProgress({
      ...fresh(),
      schema: 4,
      settings: { rate: 1, updatedAt: 42, updatedBy: 7 },
      levels: {
        ok: { bestStars: 2, firstDoneAt: '2026-11-19T00:00:00Z' },
        sao0: { bestStars: 0, firstDoneAt: '2026-11-19T00:00:00Z' },
        khongNgay: { bestStars: 1 },
        hong: 'x',
      },
      activeDays: ['2026-11-19', '2026-11-18', '2026-11-19', 'hỏng', 5],
      missions: {
        '2026-11-19': {
          createdAt: '2026-11-19T00:00:00Z',
          tasks: [
            { id: 'level:a', kind: 'level', levelId: 'a' },
            { id: 'level:b', kind: 'level' },
            { id: 'review', kind: 'review' },
            { id: 'la', kind: 'boss' },
            { kind: 'review' },
            null,
          ],
          done: ['review', 'level:a', 'review', 3],
        },
        'không phải ngày': { createdAt: '2026-11-19T00:00:00Z', tasks: [], done: [] },
        '2026-11-18': { createdAt: '2026-11-18T00:00:00Z' },
        '2026-11-17': { tasks: [] },
      },
      introSeen: 'yes',
      hintGiftDays: 'x',
      byDevice: {
        'dev-a': {
          plays: { a: 2.7, b: -1, c: 'x', d: Number.POSITIVE_INFINITY },
          items: { x: { seen: 3, wrong: 'x', lastDay: '2026-11-19' }, y: { seen: 1 } },
          minutes: { '2026-11-19': 5, sai: 9 },
          review: { runs: 'x', cards: { '2026-11-19': 3, sai: 1, '2026-11-18': -2 } },
        },
        'dev-b': 'hỏng',
      },
      srs: {
        'en-apple': { step: 4, due: '2026-12-19', lapses: 'x', kind: 'sentence' },
        'en-cat': { step: 5, due: '2026-11-20' },
        'en-dog': { step: -1, due: '2026-11-20' },
        'en-sun': { step: 1.5, due: '2026-11-20' },
        'en-book': { step: '1', due: '2026-11-20' },
        'en-fish': { step: 1, due: '2026-02-30' },
        'en-bird': 'hỏng',
      },
    });
    expect(doc).toMatchObject({
      settings: { rate: 1, updatedAt: MISSING_STAMP_AT, updatedBy: '' },
      levels: { ok: { bestStars: 2, firstDoneAt: '2026-11-19T00:00:00Z' } },
      activeDays: ['2026-11-18', '2026-11-19'],
      missions: {
        '2026-11-19': {
          createdAt: '2026-11-19T00:00:00Z',
          tasks: [
            { id: 'level:a', kind: 'level', levelId: 'a' },
            { id: 'review', kind: 'review', itemIds: [] },
          ],
          done: ['level:a', 'review'],
        },
      },
      introSeen: false,
      hintGiftDays: [],
      byDevice: {
        'dev-a': {
          plays: { a: 2, b: 0, c: 0, d: 0 },
          items: { x: { seen: 3, wrong: 0, lastDay: '2026-11-19' } },
          minutes: { '2026-11-19': 5 },
          hintsUsed: 0,
          adHints: 0,
          review: { runs: 0, cards: { '2026-11-19': 3, '2026-11-18': 0 } },
        },
      },
      srs: {
        'en-apple': {
          due: '2026-12-19',
          ivl: 30,
          ease: 250,
          lapses: 0,
          updatedAt: MISSING_STAMP_AT,
          updatedBy: '',
          kind: 'sentence',
        },
      },
    });
    const parsed = doc as ProgressDoc;
    expect(Object.keys(parsed.srs)).toEqual(['en-apple']);
    // Loại thẻ lạ (của bản sau) được giữ nguyên để gộp không làm mất
    expect(parsed.srs['en-apple']!.kind).toBe('sentence');
    expect(Object.keys(parsed.levels)).toEqual(['ok']);
    expect(Object.keys(parsed.missions)).toEqual(['2026-11-19']);
    expect(Object.keys(parsed.byDevice)).toEqual(['dev-a']);
  });

  it('khoá __proto__ trong gói nhận về bị bỏ, không đổi prototype của bản ghi', () => {
    const raw = JSON.parse(
      JSON.stringify({ ...fresh(), srs: { 'en-cat': { step: 0, due: '2026-11-20' } } }).replace(
        '"srs":{',
        '"srs":{"__proto__":{"step":0,"due":"2026-11-20"},',
      ),
    ) as unknown;
    const doc = migrateProgress(raw) as ProgressDoc;
    expect(Object.keys(doc.srs)).toEqual(['en-cat']);
    expect(Object.getPrototypeOf(doc.srs)).toBe(Object.prototype);
  });
});

describe('migrateProgress — nâng gói 1 lên 2 (SR-Q12)', () => {
  /** Gói bản 1 như MVP đã lưu: không có `srs`, bộ đếm không có `review`. */
  const v1 = () => {
    const doc: Record<string, unknown> = { ...fresh() };
    delete doc.srs;
    return {
      ...doc,
      schema: 1,
      byDevice: {
        'dev-a': {
          plays: {},
          items: {
            'en-apple': { seen: 3, wrong: 1, lastDay: '2026-11-10' },
            'en-cat': { seen: 2, wrong: 0, lastDay: '2026-11-12' },
            's-1': { seen: 1, wrong: 1, lastDay: '2026-11-12' },
            あ: { seen: 1, wrong: 0, lastDay: '2026-11-12' },
          },
          minutes: { '2026-11-12': 4 },
          hintsUsed: 1,
          adHints: 0,
        },
        'dev-b': {
          plays: {},
          items: {
            'en-cat': { seen: 1, wrong: 1, lastDay: '2026-11-15' },
            'en-dog': { seen: 1, wrong: 0, lastDay: '2026-12-30' },
          },
          minutes: {},
          hintsUsed: 0,
          adHints: 0,
        },
      },
    };
  };

  it('tạo thẻ từ bộ đếm cộng qua máy: đã sai → 1 ngày, chưa sai → 3 ngày (qua fromV4); bỏ id câu / kana', () => {
    const doc = migrateProgress(JSON.parse(JSON.stringify(v1()))) as ProgressDoc;
    expect(doc.schema).toBe(6);
    const stamp = { lapses: 0, updatedAt: MISSING_STAMP_AT, updatedBy: '' };
    expect(doc.srs).toEqual({
      'en-apple': { due: '2026-11-11', ivl: 1, ease: 250, ...stamp },
      'en-cat': { due: '2026-11-16', ivl: 1, ease: 250, ...stamp },
      'en-dog': { due: '2027-01-02', ivl: 3, ease: 250, ...stamp },
    });
    expect(doc.byDevice['dev-a']!.review).toEqual({ runs: 0, cards: {} });
    expect(doc.byDevice['dev-a']!.items['s-1']).toEqual({ seen: 1, wrong: 1, lastDay: '2026-11-12' });
  });

  it('hai lần nâng cùng một gói ra cùng một kết quả (không dùng giờ hiện tại); nâng xong đọc lại không đổi', () => {
    const first = migrateProgress(JSON.parse(JSON.stringify(v1())));
    const second = migrateProgress(JSON.parse(JSON.stringify(v1())));
    expect(first).toEqual(second);
    expect(migrateProgress(JSON.parse(JSON.stringify(first)))).toEqual(first);
  });

  it('gói 5 có 2.000 thẻ + 3 năm rương (1.250 khoá) vẫn dưới 512 KB (review-srs Yêu cầu 6.5, learning-loop §3.5)', () => {
    const srs: ProgressDoc['srs'] = {};
    for (let i = 0; i < 2000; i++) {
      srs[`ja-word-${String(i).padStart(4, '0')}`] = {
        due: '2026-12-31',
        ivl: 1 + (i % 60),
        ease: 130 + (i % 171),
        lapses: i % 7,
        updatedAt: '2026-12-01T10:20:30.123Z',
        updatedBy: '123e4567-e89b-12d3-a456-426614174000',
      };
    }
    const claims: NonNullable<ProgressDoc['claims']> = {};
    for (let i = 0; i < 1250; i++) {
      // 3 năm ngày + tuần: khoá ngày cho 1.095 ngày, khoá tuần cho phần còn lại
      const key = i < 1095 ? `day:${addDays('2026-01-05', i)}` : `week:${addDays('2026-01-05', 7 * (i - 1095))}`;
      claims[key] = { at: '2026-12-01T10:20:30.123+07:00', hints: 3 };
    }
    expect(Object.keys(claims)).toHaveLength(1250);
    const doc = { ...fresh(), srs, claims };
    expect(migrateProgress(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
    const size = new TextEncoder().encode(JSON.stringify(doc)).length;
    expect(size).toBeLessThan(512 * 1024);
  });
});

describe('migrateProgress — gói 5 (learning-loop design §3.3)', () => {
  const at = '2026-12-10T08:00:00.000Z';
  const v4card = (step: number, lapses: number, extra: Record<string, unknown> = {}) => ({
    step,
    due: '2026-12-20',
    lapses,
    updatedAt: at,
    updatedBy: 'dev-b',
    ...extra,
  });
  const v5card = (ivl: number, ease: number, lapses: number) => ({
    due: '2026-12-20',
    ivl,
    ease,
    lapses,
    updatedAt: at,
    updatedBy: 'dev-b',
  });
  const raw = (schema: number, srs: Record<string, unknown>, more: Record<string, unknown> = {}) =>
    JSON.parse(JSON.stringify({ ...fresh(), schema, srs, ...more })) as unknown;
  const read = (value: unknown) => migrateProgress(value) as ProgressDoc;

  it.each([2, 3, 4])('thẻ gói %i: ivl theo bậc, ease theo 4 mức số lần quên, giữ hạn / dấu sửa / loại', (schema) => {
    const doc = read(
      raw(schema, {
        'en-a': v4card(0, 0),
        'en-b': v4card(1, 1),
        'en-c': v4card(2, 2, { kind: 'sentence' }),
        'en-d': v4card(3, 3),
        'en-e': v4card(4, 9),
      }),
    );
    expect(doc.schema).toBe(6);
    expect(doc.srs).toEqual({
      'en-a': v5card(1, 250, 0),
      'en-b': v5card(3, 230, 1),
      'en-c': { ...v5card(7, 210, 2), kind: 'sentence' },
      'en-d': v5card(14, 190, 3),
      'en-e': v5card(30, 190, 9),
    });
  });

  it('nâng hai lần (hoặc trên hai máy) cùng kết quả; gói đã nâng đọc lại không đổi', () => {
    const v4 = raw(4, { 'en-a': v4card(2, 1), 'en-b': v4card(4, 0, { kind: 'item' }) });
    const first = read(v4);
    expect(read(JSON.parse(JSON.stringify(v4)))).toEqual(first);
    expect(read(JSON.parse(JSON.stringify(first)))).toEqual(first);
    expect(JSON.stringify(read(JSON.parse(JSON.stringify(first))))).toBe(JSON.stringify(first));
  });

  it('thẻ gói 5 hỏng: thiếu hạn thì bỏ; số hỏng không bỏ thẻ mà suy / kẹp / làm tròn xuống', () => {
    const stamp = { updatedAt: at, updatedBy: 'dev-b' };
    const doc = read(
      raw(5, {
        'en-nodue': { ivl: 3, ease: 250, lapses: 0, ...stamp },
        'en-badday': { due: '2026-02-30', ivl: 3, ease: 250, lapses: 0, ...stamp },
        'en-string': 'hỏng',
        // Gói 5 do bản lỗi ghi thẻ còn \`step\`: suy ivl từ bậc, ease từ số lần quên (như fromV4)
        'en-step': { due: '2026-12-20', step: 3, lapses: 2, ...stamp },
        'en-ivlstr': { due: '2026-12-20', ivl: '7', step: 1, ease: 240, lapses: 0, ...stamp },
        'en-none': { due: '2026-12-20', step: 9, lapses: 'x' },
        'en-low': { due: '2026-12-20', ivl: 0, ease: 50, lapses: 1, ...stamp },
        'en-high': { due: '2026-12-20', ivl: 500, ease: 999, lapses: 1, ...stamp },
        'en-frac': { due: '2026-12-20', ivl: 2.7, ease: 212.9, lapses: 1.5, ...stamp },
        'en-neg': { due: '2026-12-20', ivl: -4, ease: -1, lapses: -3, ...stamp },
      }),
    );
    expect(doc.srs).toEqual({
      'en-step': { due: '2026-12-20', ivl: 14, ease: 210, lapses: 2, ...stamp },
      'en-ivlstr': { due: '2026-12-20', ivl: 3, ease: 240, lapses: 0, ...stamp },
      'en-none': { due: '2026-12-20', ivl: 1, ease: 250, lapses: 0, updatedAt: MISSING_STAMP_AT, updatedBy: '' },
      'en-low': { due: '2026-12-20', ivl: 1, ease: 130, lapses: 1, ...stamp },
      'en-high': { due: '2026-12-20', ivl: 60, ease: 300, lapses: 1, ...stamp },
      'en-frac': { due: '2026-12-20', ivl: 2, ease: 212, lapses: 1, ...stamp },
      'en-neg': { due: '2026-12-20', ivl: 1, ease: 130, lapses: 0, ...stamp },
    });
    for (const card of Object.values(doc.srs)) {
      expect([card.ivl, card.ease, card.lapses].every(Number.isInteger)).toBe(true);
    }
  });

  it('thẻ gói 5 không có trường `step` cũ; thẻ gói 4 mang trường lạ cũng không giữ', () => {
    const doc = read(raw(4, { 'en-a': v4card(1, 0, { extra: 1 }) }));
    expect(Object.keys(doc.srs['en-a']!).sort()).toEqual(['due', 'ease', 'ivl', 'lapses', 'updatedAt', 'updatedBy']);
  });

  it('đọc việc stars / free / typing; thiếu trường, môn lạ, loại lạ thì bỏ việc đó', () => {
    const tasks = [
      { id: 'stars:a', kind: 'stars', levelId: 'a' },
      { id: 'stars:x', kind: 'stars' },
      { id: 'free:en-match', kind: 'free', subject: 'en', game: 'match', extra: 1 },
      { id: 'free:fr-match', kind: 'free', subject: 'fr', game: 'match' },
      { id: 'free:en-?', kind: 'free', subject: 'en', game: 7 },
      { id: 'typing:t1', kind: 'typing', levelId: 't1' },
      { id: 'typing:x', kind: 'typing', levelId: 3 },
      { id: 'chest', kind: 'chest' },
    ];
    const doc = read(raw(5, {}, { missions: { '2026-12-10': { createdAt: at, tasks, done: [] } } }));
    expect(doc.missions['2026-12-10']!.tasks).toEqual([
      { id: 'stars:a', kind: 'stars', levelId: 'a' },
      { id: 'free:en-match', kind: 'free', subject: 'en', game: 'match' },
      { id: 'typing:t1', kind: 'typing', levelId: 't1' },
    ]);
  });

  it('claims: khoá ngày thật / tuần thứ Hai giữ; khoá sai, tuần không phải thứ Hai, at / hints hỏng thì bỏ rương', () => {
    const claims = {
      'day:2026-12-10': { at, hints: 1, extra: true },
      'day:2028-02-29': { at, hints: 0 },
      'week:2026-12-07': { at, hints: 3, decor: ['week-2'] },
      // 2026-12-28 → 2027-01-03 là một tuần bình thường; 2025-12-29 cũng là thứ Hai (trước mốc tính thứ)
      'week:2026-12-28': { at, hints: 10, decor: 'x' },
      'week:2025-12-29': { at, hints: 2 },
      'week:2026-12-08': { at, hints: 3 },
      'week:2026-12-13': { at, hints: 3 },
      'day:2026-02-30': { at, hints: 1 },
      'day:2026-12-1': { at, hints: 1 },
      'month:2026-12-01': { at, hints: 1 },
      'day:2026-12-11': { at: 'hôm qua', hints: 1 },
      'day:2026-12-12': { hints: 1 },
      'day:2026-12-13': { at, hints: 11 },
      'day:2026-12-14': { at, hints: -1 },
      'day:2026-12-15': { at, hints: 1.5 },
      'day:2026-12-16': { at, hints: '1' },
      'day:2026-12-17': 'hỏng',
    };
    const doc = read(raw(5, {}, { claims }));
    expect(doc.claims).toEqual({
      'day:2026-12-10': { at, hints: 1 },
      'day:2028-02-29': { at, hints: 0 },
      'week:2026-12-07': { at, hints: 3, decor: ['week-2'] },
      'week:2026-12-28': { at, hints: 10 },
      'week:2025-12-29': { at, hints: 2 },
    });
  });

  it('claims: decor chỉ giữ ở rương tuần, đúng 1 mã week-<n>; rương ngày có decor thì bỏ decor, giữ rương', () => {
    const claims = {
      'day:2026-12-10': { at, hints: 1, decor: ['week-1'] },
      'week:2026-11-02': { at, hints: 3, decor: ['week-1'] },
      'week:2026-11-09': { at, hints: 3, decor: ['week-1', 'week-2'] },
      'week:2025-11-03': { at, hints: 3, decor: ['week-1', 5] },
      'week:2025-11-10': { at, hints: 3, decor: ['week-1', null] },
      'week:2025-11-17': { at, hints: 3, decor: [null] },
      // 12 ký tự giữ, 13 ký tự bỏ (CLAIM_DECOR_ID_MAX)
      'week:2025-11-24': { at, hints: 3, decor: ['week-9999999'] },
      'week:2025-12-01': { at, hints: 3, decor: ['week-12345678'] },
      'week:2026-11-16': { at, hints: 3, decor: ['fr-1-region'] },
      'week:2026-11-23': { at, hints: 3, decor: ['week-0'] },
      'week:2026-11-30': { at, hints: 3, decor: ['week-01'] },
      'week:2026-12-07': { at, hints: 3, decor: [5] },
      'week:2026-12-14': { at, hints: 3, decor: [] },
    };
    expect(read(raw(5, {}, { claims })).claims).toEqual({
      'day:2026-12-10': { at, hints: 1 },
      'week:2026-11-02': { at, hints: 3, decor: ['week-1'] },
      'week:2026-11-09': { at, hints: 3 },
      'week:2025-11-03': { at, hints: 3 },
      'week:2025-11-10': { at, hints: 3 },
      'week:2025-11-17': { at, hints: 3 },
      'week:2025-11-24': { at, hints: 3, decor: ['week-9999999'] },
      'week:2025-12-01': { at, hints: 3 },
      'week:2026-11-16': { at, hints: 3 },
      'week:2026-11-23': { at, hints: 3 },
      'week:2026-11-30': { at, hints: 3 },
      'week:2026-12-07': { at, hints: 3 },
      'week:2026-12-14': { at, hints: 3 },
    });
  });

  it('claims: khoá ngày "tương lai" so với giờ đọc vẫn giữ (LL-Q14 (a), design §6.3: Đèn Pin đã cộng, gói không xoá)', () => {
    const claims = {
      'day:2026-12-17': { at, hints: 1 },
      'day:2026-12-25': { at, hints: 1 },
      'week:2026-12-28': { at, hints: 3, decor: ['week-1'] },
    };
    const doc = migrateProgress(raw(5, {}, { claims }), new Date('2026-12-17T12:00:00.000Z')) as ProgressDoc;
    expect(doc.claims).toEqual(claims);
  });

  it('claims thiếu, rỗng, hỏng hết hoặc không phải bản ghi thì gói không có trường claims', () => {
    for (const claims of [undefined, {}, [], 'x', { 'day:sai': { at, hints: 1 } }]) {
      const doc = read(raw(5, {}, { claims }));
      expect(doc).not.toHaveProperty('claims');
      expect(doc).toEqual(fresh());
    }
  });

  it('khoá __proto__ trong claims bị bỏ (không phải khoá rương), không đổi prototype', () => {
    const json = JSON.stringify({ ...fresh(), claims: { 'day:2026-12-10': { at, hints: 1 } } }).replace(
      '"claims":{',
      '"claims":{"__proto__":{"at":"2026-12-10T08:00:00.000Z","hints":1},',
    );
    const doc = read(JSON.parse(json));
    expect(Object.keys(doc.claims!)).toEqual(['day:2026-12-10']);
    expect(Object.getPrototypeOf(doc.claims)).toBe(Object.prototype);
  });

  it('gói 7 là newer (máy chủ / app bản này không ghi đè)', () => {
    expect(migrateProgress(raw(7, {}, { claims: { x: 1 } }))).toBe('newer');
  });
});

describe('migrateProgress — gói 6 (engagement design §2.2)', () => {
  const v6 = (more: Record<string, unknown>) =>
    JSON.parse(JSON.stringify({ ...fresh(), schema: 6, ...more })) as unknown;
  const counters = (more: Record<string, unknown>) => ({
    plays: {},
    items: {},
    minutes: {},
    hintsUsed: 0,
    adHints: 0,
    review: { runs: 0, cards: {} },
    ...more,
  });

  it('đọc Hạt Sáng theo ngày, tổng, vùng thử vượt; bỏ số / khoá hỏng', () => {
    const doc = migrateProgress(
      v6({
        byDevice: {
          a: counters({
            xp: { '2026-11-19': 30, '2026-11-18': 2001, '2026-11-17': -1, '2026-11-16': 1.5, sai: 3 },
            xpTotal: 500,
            skipTries: { '2026-11-19': ['en-r3', 'en-r2', 'en-r3', '', 7], '2026-11-18': [], x: ['en-r1'] },
          }),
          b: counters({ xp: { sai: 1 }, xpTotal: 10_000_001, skipTries: 'x' }),
        },
      }),
    ) as ProgressDoc;
    expect(doc.byDevice.a).toMatchObject({ xp: { '2026-11-19': 30 }, xpTotal: 500 });
    expect(doc.byDevice.a!.skipTries).toEqual({ '2026-11-19': ['en-r2', 'en-r3'] });
    expect(doc.byDevice.b).not.toHaveProperty('xp');
    expect(doc.byDevice.b).not.toHaveProperty('xpTotal');
    expect(doc.byDevice.b).not.toHaveProperty('skipTries');
  });

  it('đọc lần vượt vùng, Đèn Năng Lượng; bỏ phần hỏng, đèn kẹp 0…5', () => {
    const long = 'x'.repeat(65);
    const doc = migrateProgress(
      v6({
        skips: {
          'en-r2': { at: '2026-11-19T00:00:00Z', score: 11 },
          'en-r3': { at: '2026-11-19T00:00:00Z', score: 13 },
          'en-r4': { at: 'hôm qua', score: 10 },
          'en-r5': 'x',
          [long]: { at: '2026-11-19T00:00:00Z', score: 10 },
        },
        energy: { lamps: 9.7, at: '2026-11-19T01:00:00Z', updatedAt: '2026-11-19T01:00:00Z', updatedBy: 'a' },
      }),
    ) as ProgressDoc;
    expect(doc.skips).toEqual({ 'en-r2': { at: '2026-11-19T00:00:00Z', score: 11 } });
    expect(doc.energy).toEqual({
      lamps: 5,
      at: '2026-11-19T01:00:00Z',
      updatedAt: '2026-11-19T01:00:00Z',
      updatedBy: 'a',
    });
    const low = migrateProgress(v6({ energy: { lamps: -2, at: '2026-11-19T01:00:00Z' } })) as ProgressDoc;
    expect(low.energy).toMatchObject({ lamps: 0, updatedAt: MISSING_STAMP_AT });
  });

  it('trường gói 6 hỏng hoặc rỗng thì coi như thiếu (gói giữ hình dạng)', () => {
    for (const more of [
      { skips: { a: 1 } },
      { skips: [] },
      { energy: { lamps: 'x', at: '2026-11-19T01:00:00Z' } },
      { energy: { lamps: 3 } },
      { energy: 3 },
    ]) {
      expect(migrateProgress(v6(more))).toEqual(fresh());
    }
  });
});

describe('migrateProgress — lần thử vượt bị cắt khi đọc (chốt 2026-12-15)', () => {
  const counters = (skipTries: unknown) => ({
    plays: {},
    items: {},
    minutes: {},
    hintsUsed: 0,
    adHints: 0,
    review: { runs: 0, cards: {} },
    skipTries,
  });
  const read = (skipTries: unknown) =>
    (migrateProgress(JSON.parse(JSON.stringify({ ...fresh(), byDevice: { a: counters(skipTries) } }))) as ProgressDoc)
      .byDevice.a!.skipTries;

  it('giữ 14 khoá ngày gần nhất (theo khoá ngày)', () => {
    const tries: Record<string, string[]> = {};
    for (let i = 0; i < 20; i++) tries[addDays('2026-11-01', i)] = ['en-r1'];
    const kept = read(tries)!;
    expect(Object.keys(kept).sort()).toEqual(Array.from({ length: 14 }, (_, i) => addDays('2026-11-07', i)));
  });

  it('mỗi ngày tối đa 20 mã vùng (tăng dần), bỏ mã dài hơn 32 ký tự', () => {
    const ids = Array.from({ length: 25 }, (_, i) => `r${String(i).padStart(2, '0')}`);
    const kept = read({ '2026-11-19': [...ids].reverse(), '2026-11-18': ['x'.repeat(33), 'x'.repeat(32)] })!;
    expect(kept['2026-11-19']).toEqual(ids.slice(0, 20));
    expect(kept['2026-11-18']).toEqual(['x'.repeat(32)]);
  });

  it('quá 20 mã một ngày: mã vùng có trong nội dung giữ trước, mã lạ bị bỏ trước', () => {
    const real = Object.values(regions)
      .flat()
      .map((region) => region.id)
      .slice(0, 3);
    expect(real).toHaveLength(3);
    // Mã lạ "a…" đứng trước mã thật theo thứ tự chữ: không được đẩy mã thật ra ngoài
    const fake = Array.from({ length: 25 }, (_, i) => `a${String(i).padStart(2, '0')}`);
    const kept = read({ '2026-11-19': [...fake, ...real] })!['2026-11-19']!;
    expect(kept).toHaveLength(20);
    expect(kept).toEqual(expect.arrayContaining(real));
    expect(kept).toEqual([...kept].sort());
    expect(kept.filter((id) => id.startsWith('a'))).toEqual(fake.slice(0, 17));
  });

  it('khoá ngày muộn hơn ngày đọc + 1 bị bỏ trước khi cắt 14 ngày: lần thử thật hôm nay vẫn giữ, không thử lại được', () => {
    const today = '2026-11-19';
    const at = new Date(2026, 10, 19, 12);
    const tries: Record<string, string[]> = { [today]: ['en-r1'], '2026-11-20': ['en-r2'], '2026-11-21': ['en-r3'] };
    for (let i = 0; i < 14; i++) tries[addDays('2027-01-01', i)] = ['en-r1'];
    const raw = JSON.parse(JSON.stringify({ ...fresh(), byDevice: { a: counters(tries) } })) as unknown;
    const doc = migrateProgress(raw, at) as ProgressDoc;
    expect(doc.byDevice.a!.skipTries).toEqual({ [today]: ['en-r1'], '2026-11-20': ['en-r2'] });
    expect(canTrySkip(doc, 'en-r1', today)).toBe(false);
  });

  it('ngày chỉ có mã quá dài thì bỏ cả ngày; gói đã cắt đọc lại không đổi', () => {
    expect(read({ '2026-11-19': ['x'.repeat(33)] })).toBeUndefined();
    const doc = migrateProgress(
      JSON.parse(JSON.stringify({ ...fresh(), byDevice: { a: counters({ '2026-11-19': ['en-r1'] }) } })),
    ) as ProgressDoc;
    expect(migrateProgress(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });
});

describe('shiftOwnStamps — dời dấu sửa của chính máy theo độ lệch (chốt 2026-12-15 cách (a), 2026-12-16)', () => {
  const HOUR = 60 * 60_000;
  const offset = 2 * HOUR;
  const mine = (updatedAt: string) => ({ updatedAt, updatedBy: 'dev-a' });
  const back = (at: string) => new Date(Date.parse(at) - offset).toISOString();
  const card = (stamp: { updatedAt: string; updatedBy: string }) => ({
    due: '2026-11-21',
    ivl: 1,
    ease: 250,
    lapses: 0,
    ...stamp,
  });
  const base = fresh();
  const t1 = '2026-11-19T01:00:00.000Z';
  const t2 = '2026-11-19T05:00:00.000Z';
  const t3 = '2026-11-19T09:00:00.000Z';
  const doc: ProgressDoc = {
    ...base,
    profile: { ...base.profile, ...mine(t1) },
    settings: { ...base.settings, ...mine(t2) },
    srs: { a: card(mine(t3)), b: card({ updatedAt: t3, updatedBy: 'dev-b' }) },
    decor: { bonus: {}, room: { shelf: 'cup', ...mine(t2) } },
    energy: { lamps: 2, at: t1, ...mine(t1) },
  };

  it('không có khoảng: dời mọi dấu của máy mình (cả dấu cũ hơn giờ máy chủ), giữ thứ tự; dấu máy khác giữ; không sửa gói gốc', () => {
    const out = shiftOwnStamps(doc, 'dev-a', {}, offset);
    expect(out.profile.updatedAt).toBe(back(t1));
    expect(out.settings).toMatchObject({ rate: 0.8, updatedAt: back(t2) });
    expect(out.srs.a!.updatedAt).toBe(back(t3));
    expect(out.srs.b).toBe(doc.srs.b);
    expect(out.decor!.room).toEqual({ shelf: 'cup', ...mine(back(t2)) });
    expect(out.energy).toEqual({ lamps: 2, at: t1, ...mine(back(t1)) });
    expect(doc.profile.updatedAt).toBe(t1);
  });

  it('chỉ dời dấu trong khoảng (after, upTo]', () => {
    const out = shiftOwnStamps(doc, 'dev-a', { after: t1, upTo: t2 }, offset);
    expect(out.profile.updatedAt).toBe(t1);
    expect(out.settings.updatedAt).toBe(back(t2));
    expect(out.srs.a!.updatedAt).toBe(t3);
  });

  it('gói không có phòng / đèn thì kết quả cũng không có', () => {
    const out = shiftOwnStamps(base, 'dev-a', {}, offset);
    expect(out).not.toHaveProperty('decor');
    expect(out).not.toHaveProperty('energy');
  });
});

describe("migrateProgress — future 'missing': dấu tương lai coi như sớm nhất (chốt 2026-12-16)", () => {
  it('dấu quá now + 5 phút thành MISSING_STAMP_AT, dấu khác giữ', () => {
    const future = '2027-06-01T00:00:00.000Z';
    const raw = JSON.parse(
      JSON.stringify({
        ...fresh(),
        profile: { ageGroup: 'mam', avatar: 'fox', updatedAt: future, updatedBy: 'dev-x' },
      }),
    ) as unknown;
    const doc = migrateAt(raw, now, 'missing') as ProgressDoc;
    expect(doc.profile).toMatchObject({ updatedAt: MISSING_STAMP_AT, updatedBy: 'dev-x' });
    expect(doc.settings.updatedAt).toBe(now.toISOString());
  });
});

describe('migrateProgress — dấu sửa ở tương lai kẹp về bây giờ (chốt 2026-12-15)', () => {
  const at = (ms: number) => new Date(now.getTime() + ms).toISOString();
  const future = at(30 * 24 * 60 * 60_000);
  const edit = (updatedAt: string) => ({ updatedAt, updatedBy: 'dev-x' });
  const raw = (updatedAt: string) =>
    JSON.parse(
      JSON.stringify({
        ...fresh(),
        profile: { ageGroup: 'mam', avatar: 'fox', ...edit(updatedAt) },
        settings: { rate: 1, ...edit(updatedAt) },
        srs: { 'en-dog': { due: '2026-11-20', ivl: 1, ease: 250, lapses: 0, ...edit(updatedAt) } },
        decor: { bonus: {}, room: { shelf: 'cup', ...edit(updatedAt) } },
        energy: { lamps: 2, at: updatedAt, ...edit(updatedAt) },
      }),
    ) as unknown;

  it('mọi trường "bản sửa sau cùng thắng" đều kẹp: hồ sơ, cài đặt, thẻ ôn, phòng, đèn', () => {
    const doc = migrateProgress(raw(future), now) as ProgressDoc;
    const clamped = edit(now.toISOString());
    expect(doc.profile).toMatchObject(clamped);
    expect(doc.settings).toMatchObject(clamped);
    expect(doc.srs['en-dog']).toMatchObject(clamped);
    expect(doc.decor!.room).toMatchObject(clamped);
    expect(doc.energy).toMatchObject(clamped);
    // `at` của đèn giữ nguyên: `settle` coi mốc xa hơn một ngày là đầy
    expect(doc.energy!.at).toBe(future);
  });

  it('lệch tới 5 phút giữ nguyên; quá 5 phút thì kẹp', () => {
    const edge = at(FUTURE_STAMP_SLACK_MS);
    expect((migrateProgress(raw(edge), now) as ProgressDoc).profile.updatedAt).toBe(edge);
    const over = at(FUTURE_STAMP_SLACK_MS + 1);
    expect((migrateProgress(raw(over), now) as ProgressDoc).profile.updatedAt).toBe(now.toISOString());
  });

  it('thẻ ôn gói 2…4 cũng kẹp', () => {
    const v4 = JSON.parse(
      JSON.stringify({ ...fresh(), schema: 4, srs: { 'en-dog': { step: 1, due: '2026-11-20', ...edit(future) } } }),
    ) as unknown;
    expect((migrateProgress(v4, now) as ProgressDoc).srs['en-dog']).toMatchObject(edit(now.toISOString()));
  });
});
