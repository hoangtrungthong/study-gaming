import type { LearnItem, NetworkMap } from '@study/content';
import { sample, shuffle, type Rng } from '../random';

/** Một nút trên bảng chơi: mã nút trong bản đồ và thẻ IT của nó. */
export interface NetworkStop {
  id: string;
  item: LearnItem;
}

export type SendResult = 'next' | 'arrived' | 'wrong' | 'ignored';

export interface NetworkOptions {
  /** Số nút không nằm trên đường được bày ra (nút nhiễu); bản đồ có ít hơn thì lấy hết. */
  extraNodes: number;
}

/**
 * Luật trò Gửi Thư Qua Mạng (phase-2 I6): lá thư đứng ở nút đầu của đường, người chơi đưa thư sang nút kế tiếp cho tới đích.
 * Chọn nút sai thì tính một lỗi, thư đứng yên, nút đó mờ đi tới chặng sau. Đèn Pin chỉ nút kế tiếp (không tính lỗi).
 */
export class NetworkGame {
  /** Các nút bày trên bảng: mọi nút của đường + nút nhiễu theo tuổi, đã xáo. */
  readonly stops: NetworkStop[];
  /** Mã nút theo thứ tự thư đi. */
  readonly path: string[];
  /** Chỉ số trong `path` của nút thư đang đứng. */
  step = 0;
  mistakes = 0;
  /** Nút đã chọn sai ở chặng hiện tại. */
  readonly disabled = new Set<string>();
  /** Id thẻ của nút đích từng chặng: đi đúng ngay / từng sai / đi nhờ Đèn Pin. */
  readonly firstTry: string[] = [];
  readonly wrong: string[] = [];
  readonly hinted: string[] = [];
  /** Nút Đèn Pin đang chỉ ở chặng hiện tại. */
  hintedStop: string | null = null;
  private missed = false;

  constructor(map: NetworkMap, items: readonly LearnItem[], config: NetworkOptions, rng: Rng = Math.random) {
    const byId = new Map(items.map((i) => [i.id, i]));
    const stops = map.nodes.flatMap((n) => {
      const item = byId.get(n.itemId);
      return item ? [{ id: n.id, item }] : [];
    });
    const known = new Set(stops.map((s) => s.id));
    this.path = map.path.filter((id) => known.has(id));
    const extra = sample(
      stops.filter((s) => !this.path.includes(s.id)),
      config.extraNodes,
      rng,
    );
    this.stops = shuffle([...stops.filter((s) => this.path.includes(s.id)), ...extra], rng);
  }

  /** Số chặng thư phải đi. */
  get hops(): number {
    return Math.max(0, this.path.length - 1);
  }

  get done(): boolean {
    return this.step >= this.hops;
  }

  /** Nút thư đang đứng. */
  get current(): string | undefined {
    return this.path[this.step];
  }

  /** Nút thư phải tới ở chặng này; xong rồi thì `undefined`. */
  get target(): string | undefined {
    return this.done ? undefined : this.path[this.step + 1];
  }

  /** Các nút thư đã đi qua (kể cả nút đang đứng), theo thứ tự. */
  get visited(): string[] {
    return this.path.slice(0, this.step + 1);
  }

  stop(id: string): NetworkStop | undefined {
    return this.stops.find((s) => s.id === id);
  }

  /** Đưa thư tới nút `id`. Nút đã đi qua, nút đã loại, nút không có trên bảng hoặc đã xong: bỏ qua. */
  send(id: string): SendResult {
    if (this.done || this.visited.includes(id) || this.disabled.has(id) || !this.stop(id)) return 'ignored';
    const itemId = this.stop(this.target!)!.item.id;
    if (id !== this.target) {
      this.mistakes++;
      this.disabled.add(id);
      this.missed = true;
      if (!this.wrong.includes(itemId)) this.wrong.push(itemId);
      return 'wrong';
    }
    if (this.hintedStop === id) this.hinted.push(itemId);
    else if (!this.missed) this.firstTry.push(itemId);
    this.step++;
    this.missed = false;
    this.hintedStop = null;
    this.disabled.clear();
    return this.done ? 'arrived' : 'next';
  }

  /** Đèn Pin: chỉ nút kế tiếp. Trả mã nút, `null` khi đã xong hoặc đang chỉ rồi. */
  hint(): string | null {
    if (this.done || this.hintedStop) return null;
    this.hintedStop = this.target!;
    return this.hintedStop;
  }
}
