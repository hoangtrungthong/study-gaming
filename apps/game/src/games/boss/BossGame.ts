import type { GameKind, Level, Region } from '@study/content';
import type { LevelResult } from '../result';
import { starsByMistakes } from '../result';
import { shuffle, type Rng } from '../random';

/** Cấu hình màn trùm theo nhóm tuổi (`BOSS_CONFIG`). */
export interface BossConfig {
  /** Số đợt trò của vùng trước đợt Mưa Chữ. 0 = nhóm này không có màn trùm (Hạt). */
  waves: number;
  /** Số lượt mỗi đợt trò (Ghép Đôi, Lật Thẻ Nhớ: số cặp; Xếp Câu, Điền Chỗ Trống: số câu). */
  rounds: number;
  /** Thời lượng đợt Mưa Chữ, giây. */
  rainSeconds: number;
}

/** Số Đèn Pin tối đa dùng được trong một trận, trừ vào kho chung (phase-2 design §5.2, ràng buộc 4). */
export const BOSS_HINTS = 3;

/** Trò dùng từ của vùng: đợt có thì cần ít nhất 2 từ (Ghép Đôi cần 2 cặp). */
const ITEM_WAVES: readonly GameKind[] = ['match', 'star', 'listen', 'memory', 'truefalse'];
/** Trò dùng câu của vùng. */
const SENTENCE_WAVES: readonly GameKind[] = ['sentence', 'blank'];

/**
 * Trò được làm đợt của màn trùm: màn của trò nhận prop `wave` (bản thu nhỏ). Không có `write`, `kana`, `maze`, trò chữ cái,
 * Luyện gõ (design §5.2); `rain` là đợt cuối riêng. Trò mới (P2-B) chưa có ở đây thì vùng có trò đó vẫn chơi được, chỉ bỏ
 * trò đó khi chọn đợt; thêm vào đây khi màn của trò nhận `wave`.
 */
export const WAVE_GAMES: readonly GameKind[] = [...ITEM_WAVES, ...SENTENCE_WAVES];

/** Một đợt: màn của trò `level.game` với nội dung cả vùng. */
export interface BossWave {
  level: Level;
}

/** Nội dung cả vùng (bỏ màn trùm): từ (gồm từ mới) và câu, không trùng, theo thứ tự màn. */
function regionContent(region: Region): { items: string[]; sentences: string[] } {
  const levels = region.levels.filter((l) => l.kind !== 'boss');
  return {
    items: [...new Set(levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])]))],
    sentences: [...new Set(levels.flatMap((l) => l.sentences ?? []))],
  };
}

/**
 * Kế hoạch trận (design §5.2, P2-Q19): `config.waves` đợt, mỗi đợt một trò khác nhau lấy từ trò của các màn trong vùng (chỉ
 * trò trong `WAVE_GAMES` và có đủ nội dung), rồi một đợt Mưa Chữ với từ của vùng. Vùng ít trò hợp lệ hơn thì ít đợt hơn.
 * Nhóm không có màn trùm (`waves` 0) thì kế hoạch rỗng. Mã màn của đợt là `<màn trùm>-w<số>` (không phải màn thật).
 */
export function bossPlan(region: Region, boss: Level, config: BossConfig, rng: Rng = Math.random): BossWave[] {
  if (config.waves <= 0) return [];
  const { items, sentences } = regionContent(region);
  const has = (game: GameKind) =>
    ITEM_WAVES.includes(game) ? items.length >= 2 : SENTENCE_WAVES.includes(game) && sentences.length > 0;
  const kinds = [...new Set(region.levels.map((l) => l.game))].filter(has);
  const picked = shuffle(kinds, rng).slice(0, config.waves);
  const id = (n: number) => `${boss.id}-w${n}`;
  const waves: BossWave[] = picked.map((game, i) => ({
    level: ITEM_WAVES.includes(game) ? { id: id(i + 1), game, items } : { id: id(i + 1), game, sentences },
  }));
  if (items.length > 0) waves.push({ level: { id: id(waves.length + 1), game: 'rain', items } });
  return waves;
}

/**
 * Luật trận trùm: đi lần lượt các đợt, cộng kết quả từng đợt. Thua (đợt Mưa Chữ hết chậu hoa) thì chơi lại đợt đó, kết quả
 * của lần thua không tính. Thắng: sao theo tổng lỗi của mọi đợt (`starsByMistakes`), dùng Đèn Pin thì tối đa 2 sao.
 */
export class BossGame {
  index = 0;
  private readonly results: LevelResult[] = [];

  constructor(readonly waves: readonly BossWave[]) {}

  get wave(): BossWave | undefined {
    return this.waves[this.index];
  }

  get done(): boolean {
    return this.index >= this.waves.length;
  }

  /** Ghi kết quả đợt đang chơi và sang đợt sau. */
  finishWave(result: LevelResult): void {
    if (this.done) return;
    this.results.push(result);
    this.index++;
  }

  get usedHint(): boolean {
    return this.results.some((r) => r.usedHint);
  }

  /** Số mục (từ / câu) từng sai, cộng mọi đợt: một mục sai ở hai đợt tính hai lỗi. */
  get mistakes(): number {
    return this.results.reduce((n, r) => n + r.wrong.length, 0);
  }

  /** Số mục đã gặp, cộng mọi đợt (mẫu số của sao). */
  get total(): number {
    return this.results.reduce((n, r) => n + r.firstTry.length + r.wrong.length + (r.hinted?.length ?? 0), 0);
  }

  get stars(): number {
    return starsByMistakes(this.mistakes, this.total, this.usedHint);
  }

  /** Kết quả của cả trận (khi đã xong mọi đợt): sai ở đợt nào cũng là sai; đúng nhờ Đèn Pin thì không còn là đúng ngay. */
  result(): LevelResult {
    const all = (pick: (r: LevelResult) => readonly string[] | undefined) =>
      new Set(this.results.flatMap((r) => pick(r) ?? []));
    const wrong = all((r) => r.wrong);
    const hinted = [...all((r) => r.hinted)].filter((id) => !wrong.has(id));
    const firstTry = [...all((r) => r.firstTry)].filter((id) => !wrong.has(id) && !hinted.includes(id));
    const result: LevelResult = {
      game: 'boss',
      stars: this.stars,
      firstTry,
      wrong: [...wrong],
      usedHint: this.usedHint,
    };
    if (hinted.length > 0) result.hinted = hinted;
    return result;
  }
}
