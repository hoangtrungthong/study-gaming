import type { BakeryShop, LearnItem } from '@study/content';
import { sample, type Rng } from '../random';

/** Một món trong đơn của khách: món, số lượng và thẻ số đếm của số đó (ふたつ…). */
export interface OrderLine {
  food: LearnItem;
  count: number;
  counter: LearnItem;
}

export interface BakeryOptions {
  /** Số khách mỗi lượt. */
  customers: number;
  /** Số món bày trên kệ (lấy ngẫu nhiên từ thực đơn). */
  shelf: number;
  /** Số món mỗi đơn (Mầm, Chồi 1; Cây 2). */
  lines: number;
  /** Số lớn nhất khách gọi; thực đơn có ít số đếm hơn thì lấy theo thực đơn. */
  maxCount: number;
}

/**
 * - `correct`: khay đúng đơn; `wrong-food`: thiếu món khách gọi hoặc có món khách không gọi; `wrong-count`: đúng món, sai số;
 * - `empty`: khay trống (không tính lỗi); `ignored`: đơn đã xong.
 */
export type ServeResult = 'correct' | 'wrong-food' | 'wrong-count' | 'empty' | 'ignored';

/**
 * Luật trò Tiệm Bánh Ông Haru (phase-2 J2, kịch bản §8): mỗi khách gọi 1–2 món bằng câu "〜を 〜つ ください", người chơi đặt
 * bánh lên khay (chạm món để thêm một cái, bỏ bớt được) rồi giao. Giao sai thì tính một lỗi, khay giữ nguyên để sửa và giao lại
 * (không phạt nặng). Đèn Pin chỉ món của đơn và hiện phụ đề (không tính lỗi).
 */
export class BakeryGame {
  /** Các món bày trên kệ. */
  readonly shelf: LearnItem[];
  readonly orders: OrderLine[][];
  /** Số lớn nhất của lượt này: một món trên khay không quá số này. */
  readonly maxCount: number;
  index = 0;
  /** Số cái của từng món trên khay (id món → số). */
  readonly tray = new Map<string, number>();
  solved = false;
  mistakes = 0;
  /** Id thẻ (món, số đếm) đúng ngay lần giao đầu / từng giao sai / đúng nhờ Đèn Pin. */
  readonly firstTry: string[] = [];
  readonly wrong: string[] = [];
  readonly hinted: string[] = [];
  /** Đèn Pin đã chỉ đơn hiện tại. */
  hintedOrder = false;
  /** Các món của lần giao sai gần nhất mà khay sai số (để Tomo đọc số khách muốn). */
  lastMisses: OrderLine[] = [];
  private missed = false;

  constructor(shop: BakeryShop, config: BakeryOptions, rng: Rng = Math.random) {
    this.maxCount = Math.max(0, Math.min(config.maxCount, shop.counters.length));
    this.shelf = sample(shop.menu, config.shelf, rng);
    const lines = Math.min(config.lines, this.shelf.length);
    const orders: OrderLine[][] = [];
    if (this.maxCount > 0 && lines > 0) {
      for (let i = 0; i < config.customers; i++) {
        const order = sample(this.shelf, lines, rng).map((food) => {
          const count = 1 + Math.floor(rng() * this.maxCount);
          return { food, count, counter: shop.counters[count - 1]! };
        });
        // Hai khách liền nhau không gọi y hệt nhau: đổi số của món đầu (nếu có số khác để đổi)
        if (sameOrder(order, orders.at(-1)) && this.maxCount > 1) {
          const first = order[0]!;
          first.count = (first.count % this.maxCount) + 1;
          first.counter = shop.counters[first.count - 1]!;
        }
        orders.push(order);
      }
    }
    this.orders = orders;
  }

  get order(): OrderLine[] {
    return this.orders[this.index]!;
  }

  get done(): boolean {
    return this.solved && this.index === this.orders.length - 1;
  }

  /** Số cái của một món trên khay. */
  countOf(foodId: string): number {
    return this.tray.get(foodId) ?? 0;
  }

  /** Thêm một cái lên khay; không thêm khi đơn đã xong, món không có trên kệ hoặc đã đủ số lớn nhất. */
  add(foodId: string): boolean {
    if (this.solved || !this.shelf.some((f) => f.id === foodId) || this.countOf(foodId) >= this.maxCount) return false;
    this.tray.set(foodId, this.countOf(foodId) + 1);
    return true;
  }

  /** Bỏ một cái khỏi khay. */
  remove(foodId: string): boolean {
    const count = this.countOf(foodId);
    if (this.solved || count === 0) return false;
    if (count === 1) this.tray.delete(foodId);
    else this.tray.set(foodId, count - 1);
    return true;
  }

  serve(): ServeResult {
    if (this.solved) return 'ignored';
    if (this.tray.size === 0) return 'empty';
    const order = this.order;
    const wrongFood = this.tray.size !== order.length || order.some((line) => !this.tray.has(line.food.id));
    this.lastMisses = wrongFood ? [] : order.filter((line) => this.countOf(line.food.id) !== line.count);
    if (!wrongFood && this.lastMisses.length === 0) {
      this.solved = true;
      if (!this.missed) {
        const ids = order.flatMap((line) => [line.food.id, line.counter.id]);
        const list = this.hintedOrder ? this.hinted : this.firstTry;
        for (const id of ids) if (!this.wrong.includes(id) && !list.includes(id)) list.push(id);
      }
      return 'correct';
    }
    this.mistakes++;
    this.missed = true;
    // Thiếu món: thẻ món sai; đúng món sai số: thẻ số đếm sai
    const ids = wrongFood
      ? order.filter((line) => !this.tray.has(line.food.id)).map((line) => line.food.id)
      : this.lastMisses.map((line) => line.counter.id);
    // Khay đủ món của đơn mà thừa món lạ: vẫn là một lỗi, nhưng không thẻ nào của đơn bị tính sai (trẻ đã nghe đúng)
    for (const id of ids) {
      if (!this.wrong.includes(id)) this.wrong.push(id);
      for (const list of [this.firstTry, this.hinted]) {
        const earlier = list.indexOf(id);
        if (earlier >= 0) list.splice(earlier, 1);
      }
    }
    return wrongFood ? 'wrong-food' : 'wrong-count';
  }

  /** Đèn Pin: chỉ món của đơn hiện tại (một lần mỗi khách). */
  hint(): boolean {
    if (this.solved || this.hintedOrder) return false;
    this.hintedOrder = true;
    return true;
  }

  /** Sang khách sau; chỉ được khi đơn hiện tại đã đúng và chưa phải khách cuối. Khay dọn trống. */
  next(): boolean {
    if (!this.solved || this.done) return false;
    this.index++;
    this.solved = false;
    this.missed = false;
    this.hintedOrder = false;
    this.lastMisses = [];
    this.tray.clear();
    return true;
  }
}

/** Hai đơn cùng món, cùng số (không kể thứ tự). */
function sameOrder(a: OrderLine[], b: OrderLine[] | undefined): boolean {
  if (!b || a.length !== b.length) return false;
  return a.every((line) => b.some((other) => other.food.id === line.food.id && other.count === line.count));
}
