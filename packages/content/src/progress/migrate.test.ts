import { describe, expect, it } from 'vitest';
import { MISSING_STAMP_AT, emptyProgress, migrateProgress } from './migrate';
import type { ProgressDocV1 } from './types';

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
      schema: 1,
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
    });
  });
});

describe('migrateProgress', () => {
  it('gói đúng đọc lại y nguyên (qua JSON)', () => {
    const full: ProgressDocV1 = {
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

  it('schema mới hơn bản app hiểu là newer, kể cả khi thiếu trường', () => {
    expect(migrateProgress({ schema: 2 })).toBe('newer');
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
      schema: 1,
      profileId: 'p1',
      createdAt: '2026-11-01T00:00:00Z',
      profile: { ageGroup: 'cay' },
    });
    expect(doc).toEqual({
      schema: 1,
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
        },
        'dev-b': 'hỏng',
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
        },
      },
    });
    const parsed = doc as ProgressDocV1;
    expect(Object.keys(parsed.levels)).toEqual(['ok']);
    expect(Object.keys(parsed.missions)).toEqual(['2026-11-19']);
    expect(Object.keys(parsed.byDevice)).toEqual(['dev-a']);
  });
});
