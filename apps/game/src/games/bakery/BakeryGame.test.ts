import { describe, expect, it } from 'vitest';
import { bakeryFile, bakeryShop, decks, type BakeryShop } from '@study/content';
import { seededRng } from '../random';
import { BAKERY_CONFIG } from '../ageConfig';
import { BakeryGame, type BakeryOptions } from './BakeryGame';

// File thật còn draft: lấy thực đơn như bản đã duyệt để test luật
const shop: BakeryShop = bakeryShop(decks.ja, { ...bakeryFile, status: 'reviewed' })!;
const opts = (over: Partial<BakeryOptions> = {}): BakeryOptions => ({
  customers: 5,
  shelf: 4,
  lines: 1,
  maxCount: 5,
  ...over,
});

/** Đặt đúng đơn hiện tại lên khay. */
function fill(g: BakeryGame) {
  for (const line of g.order) for (let i = 0; i < line.count; i++) g.add(line.food.id);
}

describe('BakeryGame', () => {
  it('đủ khách; món của đơn ở trên kệ; số trong khoảng theo tuổi; số đếm khớp số; hai khách liền nhau không gọi y hệt', () => {
    for (const age of ['mam', 'choi', 'cay'] as const) {
      const config = BAKERY_CONFIG[age];
      for (let seed = 1; seed <= 30; seed++) {
        const g = new BakeryGame(shop, config, seededRng(seed));
        const max = Math.min(config.maxCount, shop.counters.length);
        expect(g.maxCount).toBe(max);
        expect(g.shelf).toHaveLength(config.shelf);
        expect(g.orders).toHaveLength(config.customers);
        g.orders.forEach((order, i) => {
          expect(order).toHaveLength(config.lines);
          expect(new Set(order.map((l) => l.food.id)).size).toBe(order.length);
          for (const line of order) {
            expect(g.shelf).toContain(line.food);
            expect(line.count).toBeGreaterThanOrEqual(1);
            expect(line.count).toBeLessThanOrEqual(max);
            expect(line.counter).toBe(shop.counters[line.count - 1]);
          }
          const key = (o: typeof order) =>
            o
              .map((l) => `${l.food.id}:${l.count}`)
              .sort()
              .join();
          if (i > 0) expect(key(order)).not.toBe(key(g.orders[i - 1]!));
        });
      }
    }
    // Mầm: số 1–3; Chồi 1–5; Cây 2 món, tới số lớn nhất của thực đơn
    expect(BAKERY_CONFIG.mam).toMatchObject({ lines: 1, maxCount: 3 });
    expect(BAKERY_CONFIG.choi).toMatchObject({ lines: 1, maxCount: 5 });
    expect(BAKERY_CONFIG.cay).toMatchObject({ lines: 2, maxCount: 10 });
  });

  it('chỉ một món, một số: đơn lặp lại được (không có gì để đổi); thực đơn trống thì không có khách', () => {
    const one: BakeryShop = { menu: shop.menu.slice(0, 1), counters: shop.counters.slice(0, 1) };
    const g = new BakeryGame(one, opts({ customers: 3, lines: 2 }), seededRng(1));
    expect(g.orders).toHaveLength(3);
    expect(g.orders.every((o) => o.length === 1 && o[0]!.count === 1)).toBe(true);
    expect(new BakeryGame({ menu: [], counters: shop.counters }, opts()).orders).toEqual([]);
    expect(new BakeryGame({ menu: shop.menu, counters: [] }, opts()).orders).toEqual([]);
  });

  it('thêm / bỏ bánh trên khay: chỉ món trên kệ, không quá số lớn nhất', () => {
    const g = new BakeryGame(shop, opts({ maxCount: 2 }), seededRng(2));
    const food = g.shelf[0]!.id;
    const offShelf = shop.menu.find((f) => !g.shelf.includes(f))!.id;
    expect(g.add(offShelf)).toBe(false);
    expect(g.add(food)).toBe(true);
    expect(g.add(food)).toBe(true);
    expect(g.add(food)).toBe(false);
    expect(g.countOf(food)).toBe(2);
    expect(g.remove(food)).toBe(true);
    expect(g.countOf(food)).toBe(1);
    expect(g.remove(food)).toBe(true);
    expect(g.tray.size).toBe(0);
    expect(g.remove(food)).toBe(false);
  });

  it('khay trống thì không tính lỗi; giao đúng thì xong khách, ghi đúng ngay cả món và số đếm', () => {
    const g = new BakeryGame(shop, opts(), seededRng(3));
    expect(g.serve()).toBe('empty');
    expect(g.mistakes).toBe(0);
    expect(g.next()).toBe(false);
    fill(g);
    const line = g.order[0]!;
    expect(g.serve()).toBe('correct');
    expect(g.solved).toBe(true);
    expect(g.firstTry).toEqual([line.food.id, line.counter.id]);
    expect(g.serve()).toBe('ignored');
    expect(g.add(line.food.id)).toBe(false);
    expect(g.remove(line.food.id)).toBe(false);
    expect(g.hint()).toBe(false);
    expect(g.next()).toBe(true);
    expect(g.index).toBe(1);
    expect(g.tray.size).toBe(0);
    expect(g.solved).toBe(false);
  });

  it('sai món: tính lỗi, ghi thẻ món sai; sửa khay rồi giao lại đúng thì không vào đúng ngay', () => {
    const g = new BakeryGame(shop, opts(), seededRng(4));
    const line = g.order[0]!;
    const other = g.shelf.find((f) => f.id !== line.food.id)!.id;
    g.add(other);
    expect(g.serve()).toBe('wrong-food');
    expect(g.mistakes).toBe(1);
    expect(g.wrong).toEqual([line.food.id]);
    expect(g.lastMisses).toEqual([]);
    // Đủ món của đơn nhưng thừa món lạ: vẫn sai món, không ghi thêm thẻ nào
    fill(g);
    expect(g.serve()).toBe('wrong-food');
    expect(g.wrong).toEqual([line.food.id]);
    g.remove(other);
    expect(g.serve()).toBe('correct');
    expect(g.firstTry).toEqual([]);
    expect(g.mistakes).toBe(2);
  });

  it('đúng món sai số: tính lỗi, nhớ món sai số để đọc lại, ghi thẻ số đếm sai; từ đã đúng ngay rồi sai thì bỏ khỏi đúng ngay', () => {
    const g = new BakeryGame(shop, opts({ customers: 6, maxCount: 3 }), seededRng(5));
    // Khách 1 đúng ngay
    fill(g);
    g.serve();
    const firstIds = [...g.firstTry];
    g.next();
    // Tìm khách có số > 1 để giao thiếu một cái
    while (g.order[0]!.count === 1) {
      fill(g);
      g.serve();
      g.next();
    }
    const line = g.order[0]!;
    g.add(line.food.id);
    expect(g.serve()).toBe('wrong-count');
    expect(g.lastMisses).toEqual([line]);
    expect(g.wrong).toEqual([line.counter.id]);
    for (const id of g.wrong) expect(g.firstTry).not.toContain(id);
    expect(firstIds.length).toBe(2);
    for (let i = 1; i < line.count; i++) g.add(line.food.id);
    expect(g.countOf(line.food.id)).toBe(line.count);
    expect(g.serve()).toBe('correct');
    expect(g.lastMisses).toEqual([]);
    expect(g.next()).toBe(true);
    expect(g.lastMisses).toEqual([]);
  });

  it('thẻ đã đúng ngay ở khách trước mà khách sau giao sai thì bỏ khỏi đúng ngay', () => {
    // Một món, hai số: hai khách liền nhau khác số nên khách 1 và khách 3 cùng số
    const two: BakeryShop = { menu: shop.menu.slice(0, 1), counters: shop.counters.slice(0, 2) };
    const g = new BakeryGame(two, opts({ customers: 3, shelf: 1, maxCount: 2 }), seededRng(6));
    const first = g.order[0]!;
    expect(g.orders[2]![0]!.count).toBe(first.count);
    fill(g);
    g.serve();
    expect(g.firstTry).toContain(first.counter.id);
    g.next();
    fill(g);
    g.serve();
    g.next();
    // Khách 3: giao số của khách 2 (sai số)
    g.add(first.food.id);
    if (first.count === 1) g.add(first.food.id);
    expect(g.serve()).toBe('wrong-count');
    expect(g.firstTry).not.toContain(first.counter.id);
    expect(g.wrong).toEqual([first.counter.id]);
  });

  it('khay đúng đơn mà thừa món lạ: một lỗi, không thẻ nào của đơn bị tính sai', () => {
    const g = new BakeryGame(shop, opts(), seededRng(9));
    fill(g);
    g.add(g.shelf.find((f) => !g.order.some((l) => l.food.id === f.id))!.id);
    expect(g.serve()).toBe('wrong-food');
    expect(g.mistakes).toBe(1);
    expect(g.wrong).toEqual([]);
  });

  it('thẻ đúng nhờ Đèn Pin ở khách trước mà khách sau giao sai thì bỏ khỏi hinted', () => {
    const one: BakeryShop = { menu: shop.menu.slice(0, 2), counters: shop.counters.slice(0, 1) };
    const g = new BakeryGame(one, opts({ customers: 2, shelf: 2, maxCount: 1 }), seededRng(3));
    g.hint();
    fill(g);
    g.serve();
    const food = g.order[0]!.food.id;
    expect(g.hinted).toContain(food);
    g.next();
    // Giao món còn lại khi khách 2 gọi cùng món, hoặc thiếu món khi khác món: món của khách 2 vào wrong
    const asked = g.order[0]!.food.id;
    g.add(g.shelf.find((f) => f.id !== asked)!.id);
    g.serve();
    expect(g.wrong).toEqual([asked]);
    expect(g.hinted).not.toContain(asked);
  });

  it('Đèn Pin: một lần mỗi khách, không tính lỗi; giao đúng sau Đèn Pin thì ghi vào hinted', () => {
    const g = new BakeryGame(shop, opts({ lines: 2 }), seededRng(7));
    expect(g.hint()).toBe(true);
    expect(g.hintedOrder).toBe(true);
    expect(g.hint()).toBe(false);
    expect(g.mistakes).toBe(0);
    fill(g);
    expect(g.serve()).toBe('correct');
    expect(g.firstTry).toEqual([]);
    expect(g.hinted).toHaveLength(4);
    g.next();
    expect(g.hintedOrder).toBe(false);
  });

  it('khách cuối giao đúng là xong; Cây 2 món mỗi đơn', () => {
    const g = new BakeryGame(shop, BAKERY_CONFIG.cay, seededRng(8));
    while (!g.done) {
      expect(g.order).toHaveLength(2);
      fill(g);
      expect(g.serve()).toBe('correct');
      if (!g.done) g.next();
    }
    expect(g.index).toBe(g.orders.length - 1);
    expect(g.next()).toBe(false);
    expect(g.mistakes).toBe(0);
  });
});
