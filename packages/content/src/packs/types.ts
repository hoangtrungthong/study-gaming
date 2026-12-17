import type { Iso } from '../progress/types.js';
import type { GameKind, LearnItem, Region, Sentence, SpeechLang, Subject } from '../types.js';

/** Một tệp của gói: băm SHA-256 (hex chữ thường), cỡ byte, giọng (tệp âm thanh). */
export interface PackFile {
  sha256: string;
  size: number;
  voice?: string;
}

/** `pack.json`: chỉ mục của một gói, có chữ ký (engagement design §8.3, §8.4). */
export interface PackIndex {
  /** Tăng khi đổi định dạng; app không biết số này thì bỏ gói. */
  format: 1;
  id: string;
  /** Tăng dần trên mọi gói, chống phát lại gói cũ. */
  seq: number;
  /** Khoá đã ký (`PACK_KEYS`). */
  keyId: string;
  createdAt: Iso;
  subject: Subject;
  /** Gói phải có trước (từ dùng lại, phần trước của cùng đợt). */
  requires: string[];
  /**
   * Số mã màn phát hành tối thiểu app phải có (đóng gói + gói đã cài), viết bằng chữ số: app cũ hơn thì không nhận. Là số
   * mã của `released-level-ids.json` đứng trước mã màn đầu của gói lúc xuất gói.
   */
  minContent: string;
  /** Trò gói dùng; app thiếu trò nào thì không nhận. */
  games: GameKind[];
  /** Tổng byte mọi tệp, ≤ `PACK_MAX_BYTES`. */
  size: number;
  /** Đường tệp (tương đối với thư mục gói) → băm, cỡ, giọng; máy tải đủ mọi tệp (CP-Q4). */
  files: Record<string, PackFile>;
}

/** Giọng có tệp trong gói (cùng dạng `VoiceInfo` của manifest âm thanh trong app; ghi công VOICEVOX theo giọng). */
export interface PackVoice {
  id: string;
  lang: SpeechLang;
  engine: string;
  label: string;
  credit?: string;
  accent?: 'uk' | 'us';
}

/** `content.json`: nội dung của gói, được bảo vệ qua SHA-256 ghi trong `pack.json`. */
export interface PackContent {
  /** `status` luôn `reviewed`; id nối tiếp `<môn>-r<số>`. */
  regions: Region[];
  /** Từ mới của bộ từ `<môn>`; không sửa từ đã có (CP-Q8). */
  items: LearnItem[];
  sentences?: Sentence[];
  /** Mã màn phát hành, đúng thứ tự `release` đã nối. */
  levelIds: string[];
  voices: PackVoice[];
  /** Giọng → `lang|chữ` → `packs/<id>/audio/<giọng>/<băm>.m4a`. */
  clips: Record<string, Record<string, string>>;
}

/** Một gói đang phát trong danh mục. */
export interface CatalogEntry {
  id: string;
  seq: number;
  subject: Subject;
  /** Tổng byte của gói (nút tải ở Góc phụ huynh ghi cỡ, SP-3). */
  size: number;
  requires: string[];
}

/** `catalog.json`: danh mục gói đang phát + gói thu hồi, có chữ ký (engagement design §8.3, §8.7). */
export interface PackCatalog {
  format: 1;
  /** Lúc ký; app bỏ danh mục cũ hơn danh mục đã nhận (chống phát lại danh mục cũ để gỡ lệnh thu hồi). */
  issuedAt: Iso;
  keyId: string;
  packs: CatalogEntry[];
  /** Gói bị thu hồi: app tắt gói, sao và lịch ôn giữ nguyên (CP-Q8). */
  revoked: string[];
  /** Khoá thôi tin (đổi khoá khi lộ / mất, CP-Q3). */
  retiredKeys: string[];
}

/** Gói đã kiểm, sẵn sàng gộp: chỉ mục + nội dung. */
export interface LoadedPack {
  index: PackIndex;
  content: PackContent;
}

/** Khoá công khai ECDSA P-256 dạng JWK (chỉ các trường cần cho WebCrypto). */
export interface PackJwk {
  kty: 'EC';
  crv: 'P-256';
  x: string;
  y: string;
}
