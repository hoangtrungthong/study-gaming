import { describe, expect, it } from 'vitest';
import { decks, type NetworkMap } from '@study/content';
import { seededRng } from '../random';
import { NetworkGame } from './NetworkGame';

const map: NetworkMap = {
  id: 'it-net-t',
  nodes: [
    { id: 'pc', itemId: 'it-laptop' },
    { id: 'wifi', itemId: 'it-wifi' },
    { id: 'net', itemId: 'it-internet' },
    { id: 'web', itemId: 'it-website' },
    { id: 'p', itemId: 'it-printer' },
    { id: 'f', itemId: 'it-folder' },
    { id: 'b', itemId: 'it-battery' },
  ],
  path: ['pc', 'wifi', 'net', 'web'],
};
const make = (extraNodes = 2, seed = 1, m: NetworkMap = map) =>
  new NetworkGame(m, decks.it.items, { extraNodes }, seededRng(seed));

describe('NetworkGame', () => {
  it('bày mọi nút của đường + số nút nhiễu theo tuổi, thư đứng ở nút đầu', () => {
    for (const seed of [1, 2, 3]) {
      const g = make(2, seed);
      const ids = g.stops.map((s) => s.id);
      expect(ids).toEqual(expect.arrayContaining(map.path));
      expect(ids).toHaveLength(6);
      expect(new Set(ids).size).toBe(6);
    }
    expect(make(99).stops).toHaveLength(7);
    expect(make(0).stops).toHaveLength(4);
    const g = make();
    expect([g.current, g.target, g.hops, g.done]).toEqual(['pc', 'wifi', 3, false]);
    expect(g.stop('wifi')!.item.term).toBe('wifi');
    expect(g.stop('khong-co')).toBeUndefined();
  });

  it('đi đúng từng chặng tới đích; đúng ngay thì vào firstTry', () => {
    const g = make();
    expect(g.send('wifi')).toBe('next');
    expect(g.visited).toEqual(['pc', 'wifi']);
    expect(g.send('net')).toBe('next');
    expect(g.send('web')).toBe('arrived');
    expect([g.done, g.target, g.mistakes]).toEqual([true, undefined, 0]);
    expect(g.firstTry).toEqual(['it-wifi', 'it-internet', 'it-website']);
    expect(g.send('p')).toBe('ignored');
  });

  it('chọn sai: một lỗi, nút đó loại tới chặng sau, chặng vào wrong; nút đã đi / đã loại / lạ thì bỏ qua', () => {
    const g = make(99);
    expect(g.send('net')).toBe('wrong');
    expect(g.send('p')).toBe('wrong');
    expect(g.send('p')).toBe('ignored');
    expect(g.send('pc')).toBe('ignored');
    expect(g.send('khong-co')).toBe('ignored');
    expect([g.mistakes, [...g.disabled]]).toEqual([2, ['net', 'p']]);
    expect(g.send('wifi')).toBe('next');
    expect(g.disabled.size).toBe(0);
    expect(g.send('pc')).toBe('ignored');
    expect(g.send('net')).toBe('next');
    expect(g.wrong).toEqual(['it-wifi']);
    expect(g.firstTry).toEqual(['it-internet']);
  });

  it('Đèn Pin chỉ nút kế tiếp, không tính lỗi; đi nhờ Đèn Pin vào hinted', () => {
    const g = make();
    expect(g.hint()).toBe('wifi');
    expect(g.hint()).toBeNull();
    expect(g.send('wifi')).toBe('next');
    expect(g.hintedStop).toBeNull();
    expect([g.hinted, g.firstTry, g.mistakes]).toEqual([['it-wifi'], [], 0]);
    g.send('net');
    g.send('web');
    expect(g.hint()).toBeNull();
  });

  it('nút trỏ tới thẻ không có bị bỏ, cả khỏi đường đi; đường còn dưới 2 nút thì không có chặng', () => {
    const odd: NetworkMap = {
      id: 'it-net-o',
      nodes: [...map.nodes, { id: 'x', itemId: 'it-khong-co' }],
      path: ['pc', 'x', 'web'],
    };
    const g = make(99, 1, odd);
    expect(g.path).toEqual(['pc', 'web']);
    expect(g.stops.map((s) => s.id)).not.toContain('x');
    const empty = make(1, 1, { ...odd, path: ['x', 'pc'] });
    expect([empty.hops, empty.done]).toEqual([0, true]);
  });
});
