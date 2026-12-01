import { isCorrectAnswer, type LearnItem, type Subject } from '@study/content';
import type { RainConfig } from '../ageConfig';
import { shuffle, type Rng } from '../random';
import { capForHint } from '../result';

export interface Drop {
  id: number;
  item: LearnItem;
  /** Vị trí ngang 0–1 (giữa hạt mưa). */
  x: number;
  /** Vị trí dọc 0–1; chạm 1 là rơi xuống đất. */
  y: number;
}

export type RainEvent =
  { type: 'spawn'; drop: Drop } | { type: 'miss'; drop: Drop } | { type: 'over'; reason: 'time' | 'lives' };

/** Đèn Pin làm hạt mưa rơi chậm bằng nửa tốc độ (như Hứng Sao). */
export const SLOW_FACTOR = 0.5;

/** Luật trò Mưa Chữ, tách khỏi phần vẽ để test được. */
export class RainGame {
  drops: Drop[] = [];
  score = 0;
  lives: number;
  elapsed = 0;
  over = false;
  /** Vì sao trận kết thúc (`null` khi chưa kết thúc). */
  overReason: 'time' | 'lives' | null = null;
  /** Đã hồi chậu hoa trong trận này (quảng cáo có thưởng, mỗi trận 1 lần). */
  revived = false;
  readonly missed: LearnItem[] = [];
  readonly hits: LearnItem[] = [];

  private nextId = 1;
  private sinceSpawn: number;
  private queue: LearnItem[] = [];
  private slowLeft = 0;

  constructor(
    private readonly subject: Subject,
    private readonly pool: readonly LearnItem[],
    readonly config: RainConfig,
    private readonly rng: Rng = Math.random,
  ) {
    this.lives = config.lives;
    // Hạt mưa đầu tiên rơi ngay khi bắt đầu.
    this.sinceSpawn = config.spawnEvery;
  }

  get speed(): number {
    const base = this.config.speed * (1 + (this.config.speedUpPerMinute * this.elapsed) / 60);
    return this.slowLeft > 0 ? base * SLOW_FACTOR : base;
  }

  /** Id từ phá được mà chưa lần nào để rơi xuống đất (mỗi từ một lần). */
  get firstTry(): string[] {
    const wrong = new Set(this.wrong);
    return [...new Set(this.hits.map((i) => i.id))].filter((id) => !wrong.has(id));
  }

  /** Id từ từng để rơi xuống đất (mỗi từ một lần). */
  get wrong(): string[] {
    return [...new Set(this.missed.map((i) => i.id))];
  }

  /** Sao theo tỉ lệ hạt phá được: từ 90% là 3 sao, từ 60% là 2 sao, còn lại 1. Đã dùng Đèn Pin thì tối đa 2. */
  stars(usedHint = false): number {
    const total = this.hits.length + this.missed.length;
    const ratio = total === 0 ? 0 : this.hits.length / total;
    return capForHint(ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : 1, usedHint);
  }

  /** Đèn Pin: rơi chậm trong `seconds` giây (không cộng dồn, lấy thời gian dài hơn). */
  slowDown(seconds: number): void {
    this.slowLeft = Math.max(this.slowLeft, seconds);
  }

  /** Đang rơi chậm nhờ Đèn Pin: bấm thêm cũng không chậm hơn (không cộng dồn). */
  get slowed(): boolean {
    return this.slowLeft > 0;
  }

  get timeLeft(): number {
    return Math.max(0, this.config.duration - this.elapsed);
  }

  /** Hồi được chậu hoa không: chỉ khi trận vừa kết thúc vì hết chậu hoa (hết giờ thì không), mỗi trận 1 lần. */
  get canRevive(): boolean {
    return this.overReason === 'lives' && !this.revived;
  }

  /** Hồi 1 chậu hoa và chơi tiếp từ trạng thái lúc dừng (điểm, giờ, từ đã gặp giữ nguyên). */
  revive(): boolean {
    if (!this.canRevive) return false;
    this.revived = true;
    this.over = false;
    this.overReason = null;
    this.lives = 1;
    return true;
  }

  /** Tiến thời gian `dt` giây. */
  tick(dt: number): RainEvent[] {
    if (this.over) return [];
    const events: RainEvent[] = [];
    this.elapsed += dt;
    this.sinceSpawn += dt;

    for (const drop of this.drops) drop.y += this.speed * dt;
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    const fallen = this.drops.filter((d) => d.y >= 1);
    if (fallen.length > 0) {
      this.drops = this.drops.filter((d) => d.y < 1);
      for (const drop of fallen) {
        this.lives--;
        this.missed.push(drop.item);
        events.push({ type: 'miss', drop });
      }
    }

    if (this.lives <= 0) return this.finish(events, 'lives');
    if (this.elapsed >= this.config.duration) return this.finish(events, 'time');

    if (this.sinceSpawn >= this.config.spawnEvery && this.drops.length < this.config.maxDrops) {
      const drop = this.spawn();
      if (drop) events.push({ type: 'spawn', drop });
      this.sinceSpawn = 0;
    }
    return events;
  }

  /** Người chơi gõ xong một từ. Trả về hạt mưa bị phá, ưu tiên hạt rơi thấp nhất. */
  submit(input: string): Drop | null {
    if (this.over) return null;
    const target = [...this.drops].sort((a, b) => b.y - a.y).find((d) => isCorrectAnswer(this.subject, d.item, input));
    if (!target) return null;
    this.drops = this.drops.filter((d) => d !== target);
    this.score++;
    this.hits.push(target.item);
    return target;
  }

  private spawn(): Drop | null {
    const onScreen = new Set(this.drops.map((d) => d.item.id));
    if (this.queue.length === 0) this.queue = shuffle(this.pool, this.rng);
    const index = this.queue.findIndex((i) => !onScreen.has(i.id));
    if (index < 0) return null;
    const [item] = this.queue.splice(index, 1);
    const drop: Drop = { id: this.nextId++, item: item!, x: 0.15 + this.rng() * 0.7, y: 0 };
    this.drops.push(drop);
    return drop;
  }

  private finish(events: RainEvent[], reason: 'time' | 'lives'): RainEvent[] {
    this.over = true;
    this.overReason = reason;
    this.drops = [];
    events.push({ type: 'over', reason });
    return events;
  }
}
