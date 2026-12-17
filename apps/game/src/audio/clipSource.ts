import { AUDIO_CACHE } from './offlineCache';
import { PACK_CLIP_PREFIX } from './packClip';
import type { Clip } from './speaker';

export interface ClipSourceOptions {
  /** Đang chạy trong app (`isNativeApp()`) */
  native: boolean;
  /** `import.meta.env.BASE_URL` */
  base: string;
  caches?: CacheStorage;
}

/**
 * Đổi đường dẫn clip trong manifest thành URL phát được (design §4).
 * - Bản web, hoặc bản app với giọng nằm sẵn trong app (`bundled`): `base + path`.
 * - Bản app, giọng tải thêm (CC-9): file nằm trong Cache Storage của WebView (không có service worker để phục vụ URL thường),
 *   phát bằng URL `blob:`; người phát thu hồi URL khi phát xong. Chưa tải thì `null`: coi như không có file.
 * - Âm thanh của gói nội dung tải về (`packs/…`, kể cả giọng `bundled`), web và app như nhau: đọc Cache Storage, phát bằng
 *   `blob:` (engagement design §8.6). Service worker không phục vụ đường `packs/` (`vite.config.ts`).
 */
export function resolveClipUrl(clip: Clip, options: ClipSourceOptions): string | Promise<string | null> {
  const url = options.base + clip.path;
  if (clip.path.startsWith(PACK_CLIP_PREFIX)) return cachedClipUrl(url, options.caches);
  if (!options.native || clip.voice?.bundled) return url;
  return cachedClipUrl(url, options.caches);
}

async function cachedClipUrl(url: string, caches: CacheStorage | undefined): Promise<string | null> {
  try {
    const cache = await caches?.open(AUDIO_CACHE);
    const hit = await cache?.match(url);
    return hit ? URL.createObjectURL(await hit.blob()) : null;
  } catch {
    // Cache Storage lỗi (máy hết chỗ, WebView chặn): coi như chưa tải
    return null;
  }
}
