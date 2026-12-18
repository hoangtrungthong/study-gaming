// Mức máy đối thủ và bộ sinh số ngẫu nhiên có hạt giống (spec `chess`, design §5.3, Yêu cầu 5.4).
// Số trong bảng là điểm xuất phát; chỉnh sau khi chơi thử (việc 4.5) thì sửa cả bảng ở design §5.3.

/** Mức máy, 1 (dễ nhất) … 6. Khoảng mức theo nhóm tuổi ở Yêu cầu 5.2. */
export type AiLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface LevelConfig {
  /** Độ sâu tối đa của đào sâu dần (nửa nước). Mọi mức vẫn dừng khi hết `timeMs`. */
  depth: number;
  /** Có tìm yên tĩnh (chỉ nước ăn) ở lá hay không. */
  quiescence: boolean;
  /** Nhiễu cộng vào điểm từng nước ở gốc, đều trong [-noiseCp, +noiseCp] (centipawn). */
  noiseCp: number;
  /** Xác suất "sơ ý": chọn ngẫu nhiên một nước không để bị chiếu hết ngay. */
  blunderRate: number;
}

export const AI_LEVELS: Readonly<Record<AiLevel, Readonly<LevelConfig>>> = {
  1: { depth: 1, quiescence: false, noiseCp: 300, blunderRate: 0.35 },
  2: { depth: 2, quiescence: false, noiseCp: 200, blunderRate: 0.2 },
  3: { depth: 2, quiescence: true, noiseCp: 100, blunderRate: 0.1 },
  4: { depth: 3, quiescence: true, noiseCp: 50, blunderRate: 0.05 },
  5: { depth: 4, quiescence: true, noiseCp: 20, blunderRate: 0 },
  // "tới hết timeMs (tối đa 6)": đào sâu dần tới 6, thường dừng vì hết giờ trước
  6: { depth: 6, quiescence: true, noiseCp: 0, blunderRate: 0 },
};

/** Thời gian nghĩ mặc định mỗi nước (CH-Q12). */
export const AI_TIME_MS_DEFAULT = 1000;
/** Trần cứng thời gian nghĩ mỗi nước (CH-Q12, Yêu cầu 5.3). */
export const AI_TIME_MS_MAX = 2000;

/**
 * Thời gian nghĩ thực dùng: không truyền hoặc không phải số hữu hạn (tin nhắn Worker / ván dở hỏng) thì lấy mặc định, quá
 * trần thì cắt về trần, âm thì 0. Không chặn NaN thì phép so giờ luôn sai và máy nghĩ không dừng.
 */
export function aiTimeMs(ms?: number): number {
  if (ms === undefined || !Number.isFinite(ms)) return AI_TIME_MS_DEFAULT;
  return Math.min(Math.max(ms, 0), AI_TIME_MS_MAX);
}

/** Hàm trả số thực trong [0, 1). */
export type Rng = () => number;

/**
 * Bộ sinh số ngẫu nhiên số nguyên 32 bit có hạt giống (mulberry32, cùng thuật toán với `seededRng` của
 * `apps/game/src/games/random.ts`; gói `content` không nhập được code của app nên chép lại).
 */
export function seededRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Số nguyên đều trong [0, n). */
export function rngInt(rng: Rng, n: number): number {
  return Math.floor(rng() * n);
}

/** Băm chuỗi 32 bit (FNV-1a), để trộn hạt giống của ván với thế cờ hiện tại. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
