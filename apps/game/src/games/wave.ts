import { phrases, viSegment, type SpeechSegment } from '@study/content';

/**
 * Một đợt của màn trùm (phase-2 design §5.2): `BossView` gắn màn của một trò thường với `Level` dựng từ cả vùng và prop
 * `wave`, để trò chạy bản thu nhỏ. Trò thiếu `wave` chạy như màn thường.
 */
export interface WaveOptions {
  /** Số lượt của đợt (Ghép Đôi, Lật Thẻ Nhớ: số cặp; Xếp Câu, Điền Chỗ Trống: số câu). */
  rounds: number;
  /** Bóng Quên che bớt gợi ý (B-2): lựa chọn có hình chỉ còn chữ (vẫn có hình khi người học tắt tiếng Việt). */
  noPictures: boolean;
}

/** Đợt Mưa Chữ của màn trùm: hạt mưa luôn hiện từ gốc (B-2), không có lời mời hồi chậu hoa, hết chậu hoa là thua. */
export interface RainWaveOptions {
  /** Thời lượng đợt, giây. */
  seconds: number;
}

/** Lời khen cuối màn: trong màn trùm thì không đọc, `BossView` đọc lời của trận (không bị lời khen của đợt cắt ngang). */
export function winLine(wave: WaveOptions | undefined): SpeechSegment[] {
  return wave ? [] : [viSegment(phrases.roundWin)];
}
