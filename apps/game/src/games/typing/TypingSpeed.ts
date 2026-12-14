import { TYPING_MAX_WPM, type TypingBest } from '@study/content';
import type { Rng } from '../random';

/** Thời gian một lượt Thử thách tốc độ (phase-2 design §2.5). */
export const SPEED_DURATION_MS = 60_000;
/** Một "từ" khi đo tốc độ là 5 chữ gõ đúng (cách đo từ / phút thông dụng, design §2.5). */
export const CHARS_PER_WORD = 5;

/** Từ / phút = (số chữ gõ đúng / 5) / phút, làm tròn, tối đa `TYPING_MAX_WPM` (phase-2 P2-4). Chưa gõ thì 0. */
export function wordsPerMinute(correctChars: number, ms: number): number {
  if (ms <= 0) return 0;
  return Math.min(TYPING_MAX_WPM, Math.round(correctChars / CHARS_PER_WORD / (ms / 60_000)));
}

/** Độ chính xác: phần phím bấm đúng trên mọi phím đã bấm, phân số 0…1 làm tròn 2 chữ số (phase-2 P2-4). */
export function typingAccuracy(correct: number, typed: number): number {
  return typed === 0 ? 0 : Math.round((correct / typed) * 100) / 100;
}

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Luật Thử thách tốc độ của Cây (phase-2 design §2.5): gõ các từ của `pool` lần lượt trong `durationMs`, đồng hồ chạy từ
 * phím đầu tiên. Sai không sang chữ khác (như bài gõ), nhưng tính vào độ chính xác. Hết lượt từ thì xáo lại, không lặp
 * một từ hai lần liền. Nhận `now` để test bằng đồng hồ giả.
 */
export class TypingSpeed {
  /** Từ đang gõ và chữ đang chờ trong từ. */
  word: string;
  charIndex = 0;
  /** Số phím bấm đúng (chữ gõ đúng). */
  correct = 0;
  /** Số phím đã bấm (đúng và sai). */
  typed = 0;
  /** Số từ gõ xong. */
  words = 0;
  /** Lúc bấm phím đầu tiên (ms theo `now`); `null` khi chưa bắt đầu. */
  startedAt: number | null = null;
  /** Lúc bắt đầu dừng (App giữ trò, lớp nghỉ); `null` khi đang chạy. */
  pausedAt: number | null = null;
  /** Tổng thời gian đã dừng (ms), không tính vào 60 giây. */
  pausedMs = 0;

  private queue: string[] = [];

  constructor(
    private readonly pool: readonly string[],
    private readonly rng: Rng = Math.random,
    private readonly now: () => number = Date.now,
    readonly durationMs: number = SPEED_DURATION_MS,
  ) {
    if (pool.length === 0) throw new Error('TypingSpeed: không có từ nào để gõ');
    this.word = this.take();
  }

  /** Từ kế tiếp: lấy từ hàng đợi; hết thì xáo lại cả `pool`, từ đầu hàng mới khác từ vừa gõ (khi có từ khác). */
  private take(): string {
    if (this.queue.length === 0) {
      this.queue = shuffled(this.pool, this.rng);
      const at = this.queue.findIndex((w) => w !== this.word);
      if (at > 0) [this.queue[0], this.queue[at]] = [this.queue[at]!, this.queue[0]!];
    }
    return this.queue.shift()!;
  }

  /** Thời gian đã gõ (ms), tối đa `durationMs`, không tính lúc dừng; chưa bắt đầu thì 0. */
  elapsedMs(): number {
    if (this.startedAt === null) return 0;
    const at = this.pausedAt ?? this.now();
    return Math.min(this.durationMs, at - this.startedAt - this.pausedMs);
  }

  /** Dừng đồng hồ (hỏi "Thoát ván này?", app bị ẩn, lớp nghỉ): phím bấm lúc dừng không tính. */
  pause(): void {
    this.pausedAt ??= this.now();
  }

  /** Chạy tiếp sau `pause`. */
  resume(): void {
    if (this.pausedAt === null) return;
    this.pausedMs += this.now() - this.pausedAt;
    this.pausedAt = null;
  }

  /** Thời gian còn lại (ms). */
  remainingMs(): number {
    return this.durationMs - this.elapsedMs();
  }

  /** Hết giờ. */
  get over(): boolean {
    return this.startedAt !== null && this.elapsedMs() >= this.durationMs;
  }

  /** Chữ đang chờ; hết giờ thì `null`. */
  target(): string | null {
    return this.over ? null : this.word[this.charIndex]!;
  }

  /** Người chơi bấm một phím; phím đầu tiên bắt đầu đồng hồ. Hết giờ thì `null` (phím không tính). */
  press(key: string): 'ok' | 'wrong' | null {
    if (this.pausedAt !== null) return null;
    this.startedAt ??= this.now();
    const target = this.target();
    if (target === null) return null;
    this.typed++;
    if (key.toLowerCase() !== target) return 'wrong';
    this.correct++;
    this.charIndex++;
    if (this.charIndex >= this.word.length) {
      this.words++;
      this.charIndex = 0;
      this.word = this.take();
    }
    return 'ok';
  }

  /** Từ / phút tới lúc này (đang gõ thì theo thời gian đã gõ, hết giờ thì theo cả lượt). Dưới 5 giây số còn nhảy nhiều. */
  wpm(): number {
    return wordsPerMinute(this.correct, this.elapsedMs());
  }

  accuracy(): number {
    return typingAccuracy(this.correct, this.typed);
  }

  /** Kết quả để ghi kỷ lục (`typingBest`). */
  result(at: Date): TypingBest {
    return { wpm: this.wpm(), accuracy: this.accuracy(), at: at.toISOString() };
  }
}

/** Thời gian dạng `m:ss` (làm tròn giây) cho đồng hồ của bài và của thử thách. */
export function clockText(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
