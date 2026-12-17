import { describe, expect, it } from 'vitest';
import { decorFile, weekDecorItems } from './progress/decor';
import { regions } from './regions';
import { collectSpeech, speechKey } from './speech';
import type { DecorFile, DecorItem, RegionDecorItem, WeekDecorItem } from './types';
import { validateDecor } from './validate';

const SLOTS = ['ceiling', 'wall-left', 'window', 'wall-right', 'shelf', 'table'];
const item = (regionId: string, source: RegionDecorItem['source'], emoji: string, slot: string): RegionDecorItem => ({
  id: `${regionId}-${source}`,
  regionId,
  source,
  emoji,
  nameVi: 'đồ',
  slot,
});
const file = (over: Partial<DecorFile> = {}): DecorFile => ({
  slots: SLOTS.map((id) => ({ id, nameVi: id })),
  items: [
    item('en-r1', 'region', '⚓', 'ceiling'),
    item('en-r1', 'boss', '⛵', 'wall-left'),
    item('en-r1', 'bonus', '🐚', 'window'),
    item('en-r2', 'region', '🌻', 'wall-right'),
    item('en-r2', 'boss', '🪴', 'shelf'),
    item('en-r2', 'bonus', '🦋', 'table'),
  ],
  ...over,
});
const known = new Set(['en-r1', 'en-r2']);

describe('validateDecor', () => {
  it('file mẫu hợp lệ', () => {
    expect(validateDecor(file(), known)).toEqual([]);
  });

  it('số ô ngoài 6–9, mã ô sai dạng / trùng, thiếu tên ô, ô không có đồ', () => {
    const f = file({
      slots: [
        ...file().slots,
        { id: 'updatedAt', nameVi: 'x' },
        { id: 'table', nameVi: 'Bàn' },
        { id: 'floor', nameVi: ' ' },
        { id: 'a', nameVi: 'a' },
      ],
    });
    expect(validateDecor(f, known)).toEqual([
      'decor: phòng cần 6–9 ô',
      'decor/ô updatedAt: mã ô chỉ dùng chữ thường, số, gạch nối',
      'decor/ô table: trùng mã ô',
      'decor/ô floor: thiếu tên tiếng Việt',
      'decor/ô updatedAt: chưa có đồ nào',
      'decor/ô floor: chưa có đồ nào',
      'decor/ô a: chưa có đồ nào',
    ]);
    expect(validateDecor(file({ slots: file().slots.slice(0, 5) }), known)).toContain('decor: phòng cần 6–9 ô');
  });

  it('mã đồ sai dạng / trùng, vùng lạ, nguồn lạ, emoji thiếu / trùng, thiếu tên, ô lạ, art rỗng, vùng thiếu nguồn', () => {
    const [a, b, c, d, e, g] = file().items as [
      RegionDecorItem,
      RegionDecorItem,
      RegionDecorItem,
      RegionDecorItem,
      RegionDecorItem,
      RegionDecorItem,
    ];
    const f = file({
      items: [
        { ...a, id: 'anchor' },
        b,
        { ...b, emoji: '⛵\uFE0F' },
        { ...c, emoji: '', nameVi: '' },
        { ...d, regionId: 'en-r9', id: 'en-r9-region' },
        { ...e, source: 'gift' as never, id: 'en-r2-gift', slot: 'roof' },
        { ...g, art: ' ' },
      ],
    });
    expect(validateDecor(f, known)).toEqual([
      'decor/anchor: mã đồ phải là "<vùng>-<nguồn>"',
      'decor/en-r1-boss: trùng mã đồ',
      'decor/en-r1-boss: emoji ⛵\uFE0F trùng đồ khác',
      'decor/en-r1-bonus: thiếu emoji',
      'decor/en-r1-bonus: thiếu tên tiếng Việt',
      'decor/en-r9-region: không có vùng en-r9',
      'decor/en-r2-gift: nguồn phải là region, boss, bonus hoặc week',
      'decor/en-r2-gift: không có ô roof',
      'decor/en-r2-bonus: art rỗng',
      'decor/en-r9: thiếu đồ boss, bonus',
      'decor/en-r2: thiếu đồ region, boss',
      'decor/ô shelf: chưa có đồ nào',
    ]);
  });
});

describe('validateDecor: đồ của tuần (learning-loop LL-Q12)', () => {
  const week = (over: Partial<WeekDecorItem> = {}): DecorItem => ({
    id: 'week-1',
    source: 'week',
    emoji: '🌙',
    nameVi: 'Đèn trăng',
    slot: 'table',
    ...over,
  });

  it('đồ của tuần hợp lệ không cần vùng, không tính vào "vùng đủ ba nguồn"', () => {
    expect(validateDecor(file({ items: [...file().items, week()] }), known)).toEqual([]);
  });

  it('mã không phải week-<số>, có vùng, trùng mã / emoji, ô lạ thì báo', () => {
    const items = [
      ...file().items,
      week({ id: 'week-0' }),
      week({ id: 'weekly', emoji: '🎸' }),
      { ...week({ id: 'week-2', emoji: '🌷' }), regionId: 'en-r1' } as unknown as DecorItem,
      week({ id: 'week-2', emoji: '⚓', slot: 'roof' }),
    ];
    expect(validateDecor(file({ items }), known)).toEqual([
      'decor/week-0: mã đồ của tuần phải là "week-<số>"',
      'decor/weekly: mã đồ của tuần phải là "week-<số>"',
      'decor/week-2: đồ của tuần không thuộc vùng nào',
      'decor/week-2: trùng mã đồ',
      'decor/week-2: emoji ⚓ trùng đồ khác',
      'decor/week-2: không có ô roof',
    ]);
  });
});

describe('data/decor.json', () => {
  const regionIds = new Set(Object.values(regions).flatMap((list) => list.map((r) => r.id)));

  it('hợp lệ', () => {
    expect(validateDecor(decorFile, regionIds)).toEqual([]);
  });

  it('đủ 3 đồ cho 15 vùng của giai đoạn 2: vùng 1–5 mỗi đảo (P2-Q21, D-1)', () => {
    const expected = ['en', 'ja', 'it'].flatMap((s) => [1, 2, 3, 4, 5].map((n) => `${s}-r${n}`));
    const regionItems = decorFile.items.filter((i) => i.source !== 'week');
    expect(regionItems).toHaveLength(45);
    expect([...new Set(regionItems.map((i) => i.regionId))].sort()).toEqual(expected.sort());
  });

  it('đồ của tuần (learning-loop việc 9.2): mã week-1… theo thứ tự, không thuộc vùng nào', () => {
    const week = weekDecorItems();
    expect(week.length).toBeGreaterThan(0);
    expect(week.map((i) => i.id)).toEqual(week.map((_, n) => `week-${n + 1}`));
    for (const item of week) expect(item.regionId).toBeUndefined();
  });

  it('tên ô và tên đồ vào danh sách âm thanh tạo sẵn (Tomo đọc khi chạm, phase-2 design §7.2)', () => {
    const keys = new Set(collectSpeech([], { decor: decorFile }).map(speechKey));
    for (const name of [...decorFile.slots, ...decorFile.items].map((x) => x.nameVi)) {
      expect(keys.has(`vi|${name}`), name).toBe(true);
    }
  });
});
