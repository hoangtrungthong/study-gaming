import { describe, expect, it } from 'vitest';
import { MISSING_STAMP_AT, emptyProgress, migrateProgress } from './migrate';
import { PROGRESS_SCHEMA, schemaOf, type ProgressDoc } from './types';

const now = new Date('2026-11-19T03:00:00.000Z');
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
      schema: 2,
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
  it('hồ sơ Hạt mang schema 3, nhóm khác 2 (alphabet AB-Q12)', () => {
    const hat = emptyProgress({
      profileId: 'p2',
      deviceId: 'dev-a',
      now,
      ageGroup: 'hat',
      avatar: 'fox',
      settings: {},
    });
    expect(hat).toMatchObject({ schema: 3, profile: { ageGroup: 'hat' } });
    expect(schemaOf(hat)).toBe(3);
    expect(schemaOf(fresh())).toBe(2);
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
          step: 2,
          due: '2026-11-26',
          lapses: 1,
          updatedAt: '2026-11-19T03:00:00.000Z',
          updatedBy: 'dev-a',
        },
        'en-cat': {
          step: 0,
          due: '2026-11-20',
          lapses: 0,
          updatedAt: '2026-11-19T03:00:00.000Z',
          updatedBy: 'dev-a',
          kind: 'item',
        },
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

  it('đọc gói 3 của hồ sơ Hạt; gói 3 mang nhóm khác được ghi lại thành 2; gói 2 mang Hạt thành 3', () => {
    expect(PROGRESS_SCHEMA).toBe(3);
    const hat = { ...fresh(), schema: 3, profile: { ...fresh().profile, ageGroup: 'hat' } };
    expect(migrateProgress(JSON.parse(JSON.stringify(hat)))).toEqual(hat);
    expect(migrateProgress({ ...fresh(), schema: 3 })).toEqual(fresh());
    expect(migrateProgress({ ...hat, schema: 2 })).toEqual(hat);
  });

  it('schema mới hơn bản app hiểu là newer, kể cả khi thiếu trường', () => {
    expect(migrateProgress({ schema: 4 })).toBe('newer');
    expect(migrateProgress({ ...fresh(), schema: 4 })).toBe('newer');
    expect(migrateProgress({ ...fresh(), schema: 99 })).toBe('newer');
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
      schema: 2,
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

  it('bỏ phần tử hỏng, giữ phần tử đọc được, chuẩn hoá danh sách', () => {
    const doc = migrateProgress({
      ...fresh(),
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
          step: 4,
          due: '2026-12-19',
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

  it('tạo thẻ từ bộ đếm cộng qua máy: đã sai → bậc 0 sau 1 ngày, chưa sai → bậc 1 sau 3 ngày; bỏ id câu / kana', () => {
    const doc = migrateProgress(JSON.parse(JSON.stringify(v1()))) as ProgressDoc;
    expect(doc.schema).toBe(2);
    const stamp = { lapses: 0, updatedAt: MISSING_STAMP_AT, updatedBy: '' };
    expect(doc.srs).toEqual({
      'en-apple': { step: 0, due: '2026-11-11', ...stamp },
      'en-cat': { step: 0, due: '2026-11-16', ...stamp },
      'en-dog': { step: 1, due: '2027-01-02', ...stamp },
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

  it('gói 2 có 2.000 thẻ vẫn dưới 512 KB (Yêu cầu 6.5)', () => {
    const srs: ProgressDoc['srs'] = {};
    for (let i = 0; i < 2000; i++) {
      srs[`ja-word-${String(i).padStart(4, '0')}`] = {
        step: i % 5,
        due: '2026-12-31',
        lapses: i % 7,
        updatedAt: '2026-12-01T10:20:30.123Z',
        updatedBy: '123e4567-e89b-12d3-a456-426614174000',
      };
    }
    const size = new TextEncoder().encode(JSON.stringify({ ...fresh(), srs })).length;
    expect(size).toBeLessThan(512 * 1024);
  });
});
