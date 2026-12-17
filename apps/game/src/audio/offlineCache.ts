import { PACK_CLIP_PREFIX } from './packClip';
import type { AudioManifest } from './speaker';

/** Tên bộ nhớ đệm âm thanh; phải trùng `runtimeCaching` trong vite.config.ts. */
export const AUDIO_CACHE = 'tomo-audio-v1';

/**
 * Tải sẵn mọi file âm thanh trong manifest vào bộ nhớ đệm để chơi không cần mạng.
 *
 * Âm thanh không nằm trong precache của Workbox vì precache không trả lời được yêu cầu Range,
 * mà Safari/iOS tải `<audio>` bằng Range. Thay vào đó service worker phục vụ `audio/` bằng
 * CacheFirst có bật rangeRequests, và hàm này lấp đầy bộ nhớ đệm đó khi có mạng.
 * Trước khi tải, xin trình duyệt lưu lâu dài (`navigator.storage.persist()`, spec content-sources CS-Q20) để âm thanh
 * tầng đầu (vài trăm MB) không bị xoá khi máy thiếu chỗ. Trả về số file vừa tải thêm.
 */
export async function warmAudioCache(
  manifest: AudioManifest,
  baseUrl: string,
  cacheStorage: CacheStorage | undefined = globalThis.caches,
  batchSize = 8,
  storage: Pick<StorageManager, 'persist' | 'persisted'> | undefined = globalThis.navigator?.storage,
): Promise<number> {
  if (!cacheStorage) return 0;
  const urls = [...new Set(Object.values(manifest.clips).flatMap((clips) => Object.values(clips)))].map(
    (path) => baseUrl + path,
  );
  if (urls.length === 0) return 0;
  // Không chờ: Firefox hỏi người dùng và chỉ trả lời khi họ bấm, tải âm thanh không được đứng chờ.
  void requestPersistentStorage(storage);
  const cache = await cacheStorage.open(AUDIO_CACHE);
  // Dọn file không còn trong manifest (câu đã sửa / giọng đã đổi thì tên file đổi theo). Không đụng âm thanh của gói nội dung:
  // gói vừa cài lúc đang dọn chưa có trong manifest này; tệp gói chỉ xoá theo danh sách gói (`packs/cacheFiles.ts`).
  const wanted = new Set(urls.map((u) => new URL(u, location.href).href));
  const packPrefix = new URL(baseUrl + PACK_CLIP_PREFIX, location.href).href;
  for (const req of await cache.keys())
    if (!wanted.has(req.url) && !req.url.startsWith(packPrefix)) await cache.delete(req);
  // Âm thanh của gói nội dung tải về chỉ vào bộ nhớ đệm qua bước tải có kiểm SHA-256 (`packs/installer.ts`): giữ, không tải ở đây
  const missing: string[] = [];
  for (const url of urls)
    if (!url.startsWith(baseUrl + PACK_CLIP_PREFIX) && !(await cache.match(url))) missing.push(url);
  let added = 0;
  for (let i = 0; i < missing.length; i += batchSize) {
    const batch = missing.slice(i, i + batchSize);
    const results = await Promise.allSettled(batch.map((url) => cache.add(url)));
    added += results.filter((r) => r.status === 'fulfilled').length;
  }
  return added;
}

/** Xin lưu lâu dài một lần (đã được thì thôi). Trình duyệt không có API hoặc từ chối thì vẫn chơi bình thường. */
export async function requestPersistentStorage(
  storage: Pick<StorageManager, 'persist' | 'persisted'> | undefined,
): Promise<boolean> {
  if (!storage?.persist) return false;
  try {
    return (await storage.persisted?.()) || (await storage.persist());
  } catch {
    return false;
  }
}
