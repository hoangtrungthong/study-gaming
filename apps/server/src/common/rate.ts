/**
 * Đếm số lần trong cửa sổ trượt, trong bộ nhớ (máy chủ chỉ một tiến trình, CC-8). Dùng cho giới hạn theo tài khoản (đồng bộ,
 * CC-14); giới hạn theo IP dùng `@nestjs/throttler`.
 */
export class SlidingWindow {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Ghi một lần cho `key` lúc `now` (ms); vượt giới hạn thì không ghi, trả số giây phải chờ. Trong giới hạn trả 0. */
  take(key: string, now: number): number {
    const recent = (this.hits.get(key) ?? []).filter((at) => at > now - this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return Math.max(1, Math.ceil((recent[0]! + this.windowMs - now) / 1000));
    }
    recent.push(now);
    this.hits.set(key, recent);
    return 0;
  }
}
