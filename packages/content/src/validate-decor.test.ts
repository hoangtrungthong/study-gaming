import { describe, expect, it } from 'vitest';
import { decorFile } from './progress/decor';
import { regions } from './regions';
import { collectSpeech, speechKey } from './speech';
import type { DecorFile, DecorItem } from './types';
import { validateDecor } from './validate';

const SLOTS = ['ceiling', 'wall-left', 'window', 'wall-right', 'shelf', 'table'];
const item = (regionId: string, source: DecorItem['source'], emoji: string, slot: string): DecorItem => ({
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
    const [a, b, c, d, e, g] = file().items as [DecorItem, DecorItem, DecorItem, DecorItem, DecorItem, DecorItem];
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
      'decor/en-r2-gift: nguồn phải là region, boss hoặc bonus',
      'decor/en-r2-gift: không có ô roof',
      'decor/en-r2-bonus: art rỗng',
      'decor/en-r9: thiếu đồ boss, bonus',
      'decor/en-r2: thiếu đồ region, boss',
      'decor/ô shelf: chưa có đồ nào',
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
    expect(decorFile.items).toHaveLength(45);
    expect([...new Set(decorFile.items.map((i) => i.regionId))].sort()).toEqual(expected.sort());
  });

  it('tên ô và tên đồ vào danh sách âm thanh tạo sẵn (Tomo đọc khi chạm, phase-2 design §7.2)', () => {
    const keys = new Set(collectSpeech([], { decor: decorFile }).map(speechKey));
    for (const name of [...decorFile.slots, ...decorFile.items].map((x) => x.nameVi)) {
      expect(keys.has(`vi|${name}`), name).toBe(true);
    }
  });
});
