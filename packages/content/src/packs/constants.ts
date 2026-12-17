/** Số định dạng gói app hiểu (engagement design §8.3): gói / danh mục mang số khác thì bỏ. */
export const PACK_FORMAT = 1;

/** Trần cỡ một gói: tổng byte mọi tệp (CP-Q5). */
export const PACK_MAX_BYTES = 100 * 1024 * 1024;

/** Thư mục gói dưới gốc tên miền (CP-Q1): `/packs/catalog.json`, `/packs/<id>/pack.json`. */
export const PACKS_DIR = 'packs';
export const CATALOG_FILE = 'catalog.json';
export const PACK_INDEX_FILE = 'pack.json';
export const PACK_CONTENT_FILE = 'content.json';
/** Đuôi tệp chữ ký đặt cạnh tệp được ký (`pack.json.sig`, `catalog.json.sig`). */
export const SIGNATURE_SUFFIX = '.sig';

/** Mã gói: chữ thường, số, gạch ngang (`2027-01-en-1`); làm tên thư mục nên không có `/`, `.`. */
export const PACK_ID_PATTERN = /^[a-z0-9][a-z0-9-]{2,63}$/;
/** Mã giọng trong đường tệp âm thanh (`en-kokoro-emma`). */
export const VOICE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;
/** Tệp âm thanh của gói: `audio/<giọng>/<băm 16 ký tự>.m4a` (tên băm như `tools/tts`). */
export const PACK_AUDIO_PATTERN = /^audio\/([a-z0-9][a-z0-9-]{1,63})\/[0-9a-f]{16}\.m4a$/;
/** Mã khoá: JWK thumbprint (RFC 7638) SHA-256 base64url, cắt còn chừng này ký tự. */
export const KEY_ID_LENGTH = 16;
/** Chữ ký ECDSA P-256 dạng IEEE P1363 (r ‖ s): 64 byte. */
export const SIGNATURE_BYTES = 64;
/** Mã vùng, màn, từ, câu trong gói: chữ thường, số, `.`, `_`, `-`, tối đa 80 ký tự (dữ liệu đóng gói dùng đúng dạng này). */
export const CONTENT_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,79}$/;
/** Trần số phần tử trong `content.json` (gói thật nhỏ hơn nhiều): vượt thì bỏ gói, không gộp mảng quá lớn vào app. */
export const PACK_MAX_REGIONS = 100;
export const PACK_MAX_LEVELS_PER_REGION = 50;
export const PACK_MAX_ITEMS = 10_000;
export const PACK_MAX_SENTENCES = 10_000;
export const PACK_MAX_VOICES = 50;
export const PACK_MAX_CLIPS = 100_000;
