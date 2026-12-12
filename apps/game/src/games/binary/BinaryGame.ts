import type { Rng } from '../random';
import { starsByMistakes } from '../result';

/** Cấu hình Đèn Nhị Phân theo nhóm tuổi (bảng `BINARY_CONFIG` ở `ageConfig.ts`). */
export interface BinaryConfig {
  /** Số bóng của từng lượt; số lượt = độ dài mảng (Chồi tăng dần 4 → 6 bóng). */
  bulbs: readonly number[];
  /** Hiện tổng các bóng đang sáng ("Đang có: 5"). */
  showSum: boolean;
}

export interface BinaryRound {
  /** Số bóng; bóng `i` (đếm từ 0, phải sang trái) mang số 2^i. */
  bulbs: number;
  /** Số phải tạo, 1 … 2^bulbs − 1. */
  target: number;
}

export type BinaryCheck = 'right' | 'wrong' | 'ignored';

/** Số của `bulbs` bóng, lớn trước (bóng trái nhất là số lớn nhất, như cách viết số nhị phân): 3 bóng → 4, 2, 1. */
export function bulbValues(bulbs: number): number[] {
  return Array.from({ length: bulbs }, (_, i) => 2 ** (bulbs - 1 - i));
}

/** Số nhị phân của `lit`, đủ chữ số theo số bóng (vd. 5 với 4 bóng → "0101"). */
export function toBits(lit: number, bulbs: number): string {
  return lit.toString(2).padStart(bulbs, '0');
}

/**
 * Số của các lượt: mỗi lượt một số ngẫu nhiên từ 1 tới số lớn nhất của các bóng (bỏ 0 vì "tắt hết" thì không có gì để làm),
 * không trùng số đã ra với cùng số bóng khi còn số khác để chọn.
 */
function makeRounds(bulbs: readonly number[], rng: Rng): BinaryRound[] {
  const used = new Set<string>();
  return bulbs.map((n) => {
    const max = 2 ** n - 1;
    const fresh = Array.from({ length: max }, (_, i) => i + 1).filter((t) => !used.has(`${n}:${t}`));
    const pool = fresh.length > 0 ? fresh : Array.from({ length: max }, (_, i) => i + 1);
    const target = pool[Math.floor(rng() * pool.length)]!;
    used.add(`${n}:${target}`);
    return { bulbs: n, target };
  });
}

/**
 * Luật Đèn Nhị Phân (I2, phase-2 design §4.2): bật / tắt bóng đèn để tổng số của các bóng sáng bằng số Tomo đọc. Không đụng
 * DOM, nhận `rng` để test. Bấm "Xong" khi chưa đúng tính một lỗi, giữ nguyên bóng để sửa tiếp (không phạt nặng). Số không
 * phải `LearnItem` nên trò không tạo thẻ ôn.
 */
export class BinaryGame {
  readonly rounds: BinaryRound[];
  index = 0;
  /** Bóng đang sáng, dạng bit: bit `i` bật là bóng số 2^i sáng. */
  lit = 0;
  solved = false;
  /** Số lần bấm "Xong" khi chưa đúng. */
  mistakes = 0;
  /** Đã dùng Đèn Pin: tối đa 2 sao. */
  usedHint = false;
  /** Bóng lúc bấm "Xong" sai gần nhất: bấm lại khi chưa đổi bóng nào thì không tính thêm lỗi (không phạt nặng). */
  private lastWrong: number | null = null;

  constructor(config: BinaryConfig, rng: Rng = Math.random) {
    this.rounds = makeRounds(config.bulbs, rng);
  }

  get round(): BinaryRound {
    return this.rounds[this.index]!;
  }

  get done(): boolean {
    return this.solved && this.index === this.rounds.length - 1;
  }

  /** Tổng số của các bóng đang sáng. */
  get sum(): number {
    return this.lit;
  }

  /** Bóng số `value` (1, 2, 4…) có đang sáng không. */
  isOn(value: number): boolean {
    return (this.lit & value) !== 0;
  }

  /** Bật / tắt bóng số `value`. Đã đúng hoặc bóng không có ở lượt này thì bỏ qua (trả `false`). */
  toggle(value: number): boolean {
    if (this.solved || !this.values().includes(value)) return false;
    this.lit ^= value;
    return true;
  }

  /** Bấm "Xong": đúng thì xong lượt, sai thì tính một lỗi (mỗi cách bật bóng một lần). */
  check(): BinaryCheck {
    if (this.solved) return 'ignored';
    if (this.lit === this.round.target) {
      this.solved = true;
      return 'right';
    }
    if (this.lastWrong !== this.lit) this.mistakes++;
    this.lastWrong = this.lit;
    return 'wrong';
  }

  /** Còn bóng sai để Đèn Pin sửa. */
  get canHint(): boolean {
    return !this.solved && this.lit !== this.round.target;
  }

  /**
   * Đèn Pin (người gọi đã trừ kho bằng `useHint`): bật sẵn bóng lớn nhất cần sáng mà đang tắt (design §4.2); mọi bóng cần sáng
   * đã sáng thì tắt bóng lớn nhất đang sáng thừa. Trả số của bóng vừa đổi, không còn gì để sửa thì `null`.
   */
  hint(): number | null {
    if (!this.canHint) return null;
    const target = this.round.target;
    const missing = this.values().find((v) => (target & v) !== 0 && !this.isOn(v));
    const value = missing ?? this.values().find((v) => (target & v) === 0 && this.isOn(v))!;
    this.lit ^= value;
    this.usedHint = true;
    return value;
  }

  /** Sang lượt sau; chỉ được khi lượt này đã đúng và chưa phải lượt cuối. */
  next(): boolean {
    if (!this.solved || this.done) return false;
    this.index++;
    this.lit = 0;
    this.solved = false;
    this.lastWrong = null;
    return true;
  }

  /** Số của các bóng ở lượt này, lớn trước. */
  values(): number[] {
    return bulbValues(this.round.bulbs);
  }

  /** Sao: theo số lần sai trên số lượt, dùng Đèn Pin thì tối đa 2. */
  stars(): number {
    return starsByMistakes(this.mistakes, this.rounds.length, this.usedHint);
  }
}
