import type { BoardMove, BoardRules, GameEnd, PieceCode, Side, Variant } from '../rules/types.js';
import { AI_LEVELS, aiTimeMs, hashString, rngInt, seededRng, type AiLevel, type Rng } from './levels.js';

// Tìm nước cho máy (spec `chess`, design §5.1): negamax alpha-beta, đào sâu dần, tìm yên tĩnh, sắp nước. Hàm thuần trên
// `BoardRules`: đi thử bằng `play` / `undo` rồi trả thế cờ như cũ (kể cả khi hết giờ giữa chừng). Không đọc đồng hồ thật;
// người gọi truyền `clock` (Worker dùng `performance.now`, test dùng đồng hồ giả).

/** Đồng hồ tính bằng mili giây; chỉ dùng hiệu giữa hai lần đọc. */
export type Clock = () => number;

/**
 * Điểm tĩnh của thế cờ (centipawn) **theo bên tới lượt** (`rules.turn()`): dương là bên sắp đi đang hơn. Việc 4.2 viết
 * `evalChess` / `evalXiangqi` theo quy ước này. Không cần xét chiếu hết / hoà: tìm kiếm tự xét qua `end()`.
 */
export type Evaluate = (rules: BoardRules) => number;

/**
 * Gợi ý tuỳ chọn trên nước do `moves()` trả về (đề xuất cho lớp bọc, xem `docs/dod/board-ai-search_2026-12-18.md`):
 * có thì sắp nước dùng luôn, không phải hỏi `pieceAt` và nhận ra nước chiếu trước khi đi.
 */
export interface MoveHint extends BoardMove {
  /** Quân bị ăn (kể cả bắt tốt qua đường, khi quân bị ăn không nằm ở `to`). */
  captured?: PieceCode;
  /** Nước này chiếu bên kia. */
  check?: boolean;
}

/** Điểm chiếu hết; thắng sớm hơn điểm cao hơn (trừ số nửa nước tính từ gốc). */
export const MATE_SCORE = 100_000;
/** Điểm có trị tuyệt đối từ mức này là điểm chiếu hết. */
export const MATE_BOUND = MATE_SCORE - 1_000;
/** Độ sâu tối đa của tìm yên tĩnh (design §5.1). */
export const QUIESCENCE_DEPTH = 4;

const INF = MATE_SCORE + 1;

export interface SearchOptions {
  /** Độ sâu tối đa của đào sâu dần (nửa nước, ≥ 1). */
  depth: number;
  /** Tìm yên tĩnh ở lá. */
  quiescence: boolean;
  /** Ngân sách thời gian (ms) tính từ lần đọc `clock` đầu tiên. */
  timeMs: number;
  clock: Clock;
  evaluate: Evaluate;
  /**
   * Biên (centipawn) dưới nước gốc tốt nhất mà nước gốc vẫn được tìm điểm đúng, để cộng nhiễu theo mức. Mức nhiễu ±n cần
   * biên 2n: nước kém hơn nước tốt nhất quá 2n thì cộng nhiễu cũng không thắng được, chỉ cần cận trên. Mặc định 0
   * (alpha-beta thường); biên càng rộng càng ít cắt tỉa ở gốc.
   */
  rootMargin?: number;
}

export interface RootScore {
  move: BoardMove;
  score: number;
}

export interface SearchResult {
  /** Nước chọn; `null` khi không còn nước đi (ván đã hết). */
  move: BoardMove | null;
  /** Điểm của `move` theo bên tới lượt ở gốc. */
  score: number;
  /** Độ sâu của vòng cuối đã xong (0 nếu hết giờ ngay vòng 1). */
  depth: number;
  /** Số nút đã thăm (cả tìm yên tĩnh). */
  nodes: number;
  /**
   * Điểm các nước gốc đã tìm xong ở vòng dùng làm kết quả, nước tốt nhất đứng đầu. Điểm đúng với nước tốt nhất và nước
   * kém hơn nó không quá `rootMargin`; các nước khác là cận trên.
   */
  rootScores: RootScore[];
}

/** Giá quân chỉ để sắp nước ăn (MVV-LVA), không phải giá để đánh giá thế cờ (việc 4.2). */
const ORDER_VALUE: Record<Variant, Partial<Record<PieceCode, number>>> = {
  chess: { p: 1, n: 3, b: 3, r: 5, q: 9, k: 20 },
  xiangqi: { p: 1, a: 2, b: 2, n: 4, c: 4, r: 9, k: 20 },
};

const ORDER_PV = 1e9;
const ORDER_CAPTURE = 1e6;
const ORDER_PROMOTION = 9e5;
const ORDER_CHECK = 5e5;

/** Lỗi nội bộ để thoát hết các tầng khi hết giờ; `finally` ở mỗi tầng đã `undo`. */
class Timeout extends Error {}

export function sameMove(a: BoardMove, b: BoardMove): boolean {
  return a.from === b.from && a.to === b.to && a.promotion === b.promotion;
}

/** Điểm của thế đã kết thúc theo bên tới lượt, ở `ply` nửa nước tính từ gốc. */
function endScore(end: GameEnd, turn: Side, ply: number): number {
  switch (end.kind) {
    case 'mate':
    case 'no-moves':
      return end.winner === turn ? MATE_SCORE - ply : -(MATE_SCORE - ply);
    case 'axf-loss':
      return end.loser === turn ? -(MATE_SCORE - ply) : MATE_SCORE - ply;
    default:
      return 0;
  }
}

class Searcher {
  nodes = 0;
  private readonly start: number;
  /** Dòng nước chính của vòng trước, để đi thử trước ở vòng sau. */
  private prevPv: BoardMove[] = [];
  /** Bảng tam giác: `pv[ply]` là dòng nước chính từ nút ở `ply`. */
  private pv: BoardMove[][] = [];
  /** Các nước gốc đã tìm xong ở vòng đang chạy (dùng khi hết giờ ngay vòng 1). */
  partial: RootScore[] = [];

  constructor(
    private readonly rules: BoardRules,
    private readonly opts: SearchOptions,
  ) {
    this.start = opts.clock();
  }

  private tick(): void {
    this.nodes++;
    if (this.opts.clock() - this.start >= this.opts.timeMs) throw new Timeout();
  }

  private isCapture(m: MoveHint): boolean {
    if (m.captured) return true;
    const victim = this.rules.pieceAt(m.to);
    return victim !== null && victim.side !== this.rules.turn();
  }

  /** Sắp nước: nước chính vòng trước, ăn quân (MVV-LVA), phong cấp, chiếu (nếu lớp bọc có gợi ý), còn lại giữ thứ tự. */
  order(list: BoardMove[], pvMove: BoardMove | undefined): BoardMove[] {
    const value = ORDER_VALUE[this.rules.variant];
    const keyed = list.map((m: MoveHint) => {
      let key = 0;
      if (pvMove && sameMove(m, pvMove)) key = ORDER_PV;
      else if (this.isCapture(m)) {
        const victim = m.captured ?? this.rules.pieceAt(m.to)?.type;
        const attacker = this.rules.pieceAt(m.from)?.type;
        key = ORDER_CAPTURE + (victim ? (value[victim] ?? 0) : 0) * 100 - (attacker ? (value[attacker] ?? 0) : 0);
      } else if (m.promotion) key = ORDER_PROMOTION + (value[m.promotion] ?? 0);
      else if (m.check) key = ORDER_CHECK;
      return { m, key };
    });
    // sort của JS ổn định: nước cùng hạng giữ thứ tự của `moves()`, để kết quả tất định
    return keyed.sort((a, b) => b.key - a.key).map((k) => k.m);
  }

  private play(m: BoardMove, inner: () => number): number {
    this.rules.play(m);
    try {
      return inner();
    } finally {
      this.rules.undo();
    }
  }

  /**
   * Tìm yên tĩnh: chỉ nước ăn, đứng yên (stand pat) được, sâu tối đa `left`. Đơn giản hoá thường gặp: không xét bị chiếu
   * (bên bị chiếu vẫn được đứng yên) và không gọi `end()`, nên chiếu hết trong chuỗi ăn quân chỉ được chấm điểm tĩnh.
   */
  private quiesce(alpha: number, beta: number, left: number): number {
    this.tick();
    let best = this.opts.evaluate(this.rules);
    if (best >= beta || left <= 0) return best;
    if (best > alpha) alpha = best;
    const caps = this.order(
      this.rules.moves().filter((m) => this.isCapture(m)),
      undefined,
    );
    for (const m of caps) {
      const score = this.play(m, () => -this.quiesce(-beta, -alpha, left - 1));
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  private negamax(depth: number, alpha: number, beta: number, ply: number, onPv: boolean): number {
    this.tick();
    this.pv[ply] = [];
    const end = this.rules.end();
    if (end) return endScore(end, this.rules.turn(), ply);
    if (depth <= 0) {
      return this.opts.quiescence ? this.quiesce(alpha, beta, QUIESCENCE_DEPTH) : this.opts.evaluate(this.rules);
    }
    const pvMove = onPv ? this.prevPv[ply] : undefined;
    const list = this.order(this.rules.moves(), pvMove);
    // Luật thật đã báo `end()` khi hết nước; nhánh này chỉ cho luật thiếu `end()` (bàn nhỏ, luật giả): coi là lá
    if (list.length === 0) return this.opts.evaluate(this.rules);
    let best = -INF;
    for (const m of list) {
      const childPv = pvMove !== undefined && sameMove(m, pvMove);
      const score = this.play(m, () => -this.negamax(depth - 1, -beta, -alpha, ply + 1, childPv));
      if (score > best) {
        best = score;
        this.pv[ply] = [m, ...(this.pv[ply + 1] ?? [])];
      }
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  /** Một vòng ở độ sâu `depth`; trả điểm các nước gốc, nước tốt nhất đứng đầu. */
  root(list: BoardMove[], depth: number): RootScore[] {
    this.partial = [];
    this.pv = [];
    const ordered = this.order(list, this.prevPv[0]);
    let alpha = -INF;
    let bestPv: BoardMove[] = [];
    for (const m of ordered) {
      const onPv = this.prevPv[0] !== undefined && sameMove(m, this.prevPv[0]);
      // Cửa sổ hạ thêm `rootMargin` dưới nước tốt nhất đã có, để nước trong biên nhiễu có điểm đúng
      const lower = alpha - (this.opts.rootMargin ?? 0);
      // `0 - x` thay vì `-x`: thế hoà không ra điểm -0 cho người gọi
      const score = 0 - this.play(m, () => this.negamax(depth - 1, -INF, -lower, 1, onPv));
      if (score > alpha) {
        alpha = score;
        bestPv = [m, ...(this.pv[1] ?? [])];
        this.partial.unshift({ move: m, score });
      } else this.partial.push({ move: m, score });
    }
    this.prevPv = bestPv;
    return this.partial;
  }
}

/**
 * Tìm nước tốt nhất cho bên tới lượt. Đào sâu dần từ 1 tới `depth`; hết `timeMs` giữa vòng thì trả kết quả của vòng đã xong
 * (Yêu cầu 5.3). Hết giờ ngay vòng 1 thì lấy nước tốt nhất trong các nước gốc đã tìm xong, chưa xong nước nào thì nước
 * đầu theo thứ tự sắp.
 */
export function search(rules: BoardRules, opts: SearchOptions): SearchResult {
  const s = new Searcher(rules, opts);
  const list = rules.moves();
  if (list.length === 0) return { move: null, score: 0, depth: 0, nodes: 0, rootScores: [] };
  let done: RootScore[] = [];
  let depth = 0;
  try {
    for (let d = 1; d <= opts.depth; d++) {
      done = s.root(list, d);
      depth = d;
      // Đã thấy chiếu hết (thắng hay thua) thì tìm sâu hơn không đổi kết luận
      if (Math.abs(done[0]!.score) >= MATE_BOUND) break;
    }
  } catch (e) {
    if (!(e instanceof Timeout)) throw e;
    if (depth === 0) done = s.partial;
  }
  const first = done[0] ?? { move: s.order(list, undefined)[0]!, score: 0 };
  return { move: first.move, score: first.score, depth, nodes: s.nodes, rootScores: done };
}

export interface ThinkOptions {
  level: AiLevel;
  /** Hạt giống của ván (lấy từ giờ lúc bắt đầu, lưu cùng ván dở, design §5.3). */
  seed: number;
  clock: Clock;
  evaluate: Evaluate;
  /** Thời gian nghĩ; mặc định 1.000 ms, cắt ở trần 2.000 ms. */
  timeMs?: number;
}

export interface ThinkResult extends SearchResult {
  /** Nước này là nước "sơ ý" (chọn ngẫu nhiên, không tìm). */
  blunder: boolean;
}

/** Bên kia có nước chiếu hết (hoặc làm bên đi `m` hết nước, cờ tướng) ngay sau `m`. */
function losesAtOnce(rules: BoardRules, m: BoardMove): boolean {
  const me = rules.turn();
  rules.play(m);
  try {
    for (const reply of rules.moves()) {
      const info = rules.play(reply);
      try {
        // Cờ vua chỉ thua khi bị chiếu hết, nên nước không chiếu khỏi cần gọi `end()` (đắt với chess.js);
        // cờ tướng hết nước mà không bị chiếu cũng thua (CH-Q13), phải xét mọi nước
        if (!info.check && rules.variant === 'chess') continue;
        const end = rules.end();
        if (end && endScore(end, me, 0) < 0) return true;
      } finally {
        rules.undo();
      }
    }
    return false;
  } finally {
    rules.undo();
  }
}

/** Nước "sơ ý": ngẫu nhiên trong các nước không để thua ngay; nước nào cũng thua ngay thì `null` (đi nước tìm như thường). */
function blunderMove(rules: BoardRules, rng: Rng): BoardMove | null {
  const pool = rules.moves();
  // Rút ngẫu nhiên không lặp, dừng ở nước an toàn đầu tiên: thường chỉ phải xét một nước
  while (pool.length > 0) {
    const [m] = pool.splice(rngInt(rng, pool.length), 1);
    if (!losesAtOnce(rules, m!)) return m!;
  }
  return null;
}

/**
 * Máy chọn nước theo mức (design §5.3). Cùng thế (FEN) + mức + hạt giống → cùng nước (Yêu cầu 5.4): hạt giống của ván được
 * trộn với FEN, để mỗi nước trong ván rút số ngẫu nhiên khác nhau mà vẫn tất định.
 */
export function think(rules: BoardRules, opts: ThinkOptions): ThinkResult {
  const level = AI_LEVELS[opts.level];
  const start = opts.clock();
  const budget = aiTimeMs(opts.timeMs);
  const rng = seededRng((opts.seed ^ hashString(rules.fen())) >>> 0);
  if (level.blunderRate > 0 && rng() < level.blunderRate) {
    const m = blunderMove(rules, rng);
    if (m) return { move: m, score: 0, depth: 0, nodes: 0, rootScores: [], blunder: true };
  }
  const result = search(rules, {
    depth: level.depth,
    quiescence: level.quiescence,
    // Bước xét sơ ý ở trên cũng tính vào ngân sách, để cả nước vẫn ≤ trần (Yêu cầu 5.3)
    timeMs: budget - (opts.clock() - start),
    clock: opts.clock,
    evaluate: opts.evaluate,
    rootMargin: 2 * level.noiseCp,
  });
  if (level.noiseCp === 0 || result.rootScores.length === 0) return { ...result, blunder: false };
  // Cộng nhiễu đều [-noiseCp, +noiseCp] vào điểm đúng của từng nước gốc, chọn điểm cao nhất (bằng nhau thì nước đứng trước)
  let pick = result.rootScores[0]!;
  let pickNoisy = -Infinity;
  for (const r of result.rootScores) {
    const noisy = r.score + Math.round((rng() * 2 - 1) * level.noiseCp);
    if (noisy > pickNoisy) {
      pickNoisy = noisy;
      pick = r;
    }
  }
  return { ...result, move: pick.move, score: pick.score, blunder: false };
}
