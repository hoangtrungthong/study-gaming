/** Danh sách gói trên máy (`localStorage`, cạnh cài đặt; engagement design §8.6 bước 6). Không đồng bộ, không gửi đi. */
export const PACKS_STATE_KEY = 'tomo.packs.v1';
/** Cờ quay lui (design §8.7): `seq` của gói mới nhất, đặt trước khi gộp, xoá khi màn đầu tiên đã hiện (2026-12-17). */
export const PACKS_BOOTING_KEY = 'tomo.packs.booting';
/** Chỉ mục + `content.json` của gói đã bật (CP-Q7). Âm thanh nằm trong `tomo-audio-v1` (`AUDIO_CACHE`). */
export const PACKS_CACHE = 'tomo-packs-v1';
/** Tệp đã tải và đã kiểm của gói chưa bật: không có tác dụng gì, lần sau tải tiếp phần còn thiếu. */
export const PACKS_TEMP_CACHE = 'tomo-packs-tmp-v1';
/** Máy phải còn chỗ ít nhất gấp chừng này phần sẽ tải (design §8.6 bước 2). */
export const STORAGE_HEADROOM = 2;
/** Hết giờ chờ một yêu cầu tải (danh mục, chỉ mục, một tệp). */
export const PACK_FETCH_TIMEOUT_MS = 60_000;
/** Một MB khi ghi cỡ ở Góc phụ huynh. */
export const MEGABYTE = 1024 * 1024;
/** Trần byte đọc từ mạng (chặn máy phát lỗi / giả gửi tệp khổng lồ): `catalog.json`, `pack.json`, tệp chữ ký. */
export const CATALOG_MAX_BYTES = 256 * 1024;
export const INDEX_MAX_BYTES = 1024 * 1024;
export const SIGNATURE_MAX_BYTES = 256;
/** Số tệp của một gói tải cùng lúc. */
export const PACK_DOWNLOAD_PARALLEL = 4;
/** Lúc khởi động kiểm tệp âm thanh của gói còn trong bộ nhớ đệm theo từng đợt chừng này khoá (`match`, không liệt kê cả bộ nhớ). */
export const PACK_BOOT_CHECK_BATCH = 64;
/**
 * Danh mục ghi `issuedAt` muộn hơn giờ máy quá chừng này thì bỏ: danh mục ghi ngày tương lai (khoá bị lộ) sẽ chặn mãi mọi danh
 * mục thật sau đó (chống phát lại so `issuedAt`), kể cả lệnh thu hồi và thôi dùng khoá.
 */
export const CATALOG_CLOCK_SKEW_MS = 24 * 60 * 60 * 1000;
