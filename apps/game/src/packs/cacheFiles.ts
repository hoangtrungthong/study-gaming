import { PACK_INDEX_FILE, PACKS_DIR, type PackIndex } from '@study/content';
import { AUDIO_CACHE } from '../audio/offlineCache';
import { PACKS_CACHE, PACKS_TEMP_CACHE } from './constants';

/** URL khoá trong Cache Storage của một tệp gói: `base + packs/<id>/<đường>` theo origin của trang (web và app như nhau). */
export function packFileUrl(base: string, packId: string, path: string): string {
  return new URL(`${base}${PACKS_DIR}/${packId}/${path}`, globalThis.location?.href).href;
}

/** Bộ nhớ đệm nơi tệp của gói đã bật nằm: âm thanh cạnh âm thanh của app (`tomo-audio-v1`), còn lại `tomo-packs-v1`. */
export const finalCacheOf = (path: string): string => (path.startsWith('audio/') ? AUDIO_CACHE : PACKS_CACHE);

/**
 * Đọc JSON của một tệp gói đã bật; thiếu (Cache Storage bị dọn) hay hỏng thì `undefined`. Cache Storage lỗi (bị chặn, lỗi tạm)
 * thì ném lỗi: người gọi không coi đó là gói đã mất.
 */
export async function readPackJson(caches: CacheStorage, base: string, packId: string, path: string): Promise<unknown> {
  const hit = await (await caches.open(PACKS_CACHE)).match(packFileUrl(base, packId, path));
  if (!hit) return undefined;
  try {
    return (await hit.json()) as unknown;
  } catch {
    return undefined;
  }
}

/** Mọi tệp của gói theo chỉ mục (gồm `pack.json`). */
export const packFilePaths = (index: PackIndex): string[] => [PACK_INDEX_FILE, ...Object.keys(index.files)];

/**
 * Xoá tệp của gói (đã bật lẫn tạm); lỗi thì bỏ qua (lần sau xoá tiếp). Biết danh sách tệp (`paths`, theo chỉ mục) thì xoá đúng
 * các khoá đó ở bộ nhớ đệm chính của tệp (`finalCacheOf`) và bộ nhớ tạm; không biết (chỉ mục đã mất) thì duyệt khoá của cả ba
 * bộ nhớ đệm, chậm hơn nên người gọi không chờ trên đường khởi động.
 */
export async function deletePackFiles(
  caches: CacheStorage,
  base: string,
  packId: string,
  paths?: readonly string[],
): Promise<void> {
  const opened = new Map<string, Promise<Cache>>();
  const open = (name: string) => {
    let cache = opened.get(name);
    if (!cache) opened.set(name, (cache = caches.open(name)));
    return cache;
  };
  const remove = async (name: string, key: RequestInfo) => {
    try {
      await (await open(name)).delete(key);
    } catch {
      // Cache Storage lỗi: tệp thừa không có tác dụng (không có trong manifest / danh sách gói)
    }
  };
  if (paths) {
    for (const path of paths) {
      const key = packFileUrl(base, packId, path);
      await remove(finalCacheOf(path), key);
      await remove(PACKS_TEMP_CACHE, key);
    }
    return;
  }
  const prefix = packFileUrl(base, packId, '');
  for (const name of [PACKS_CACHE, PACKS_TEMP_CACHE, AUDIO_CACHE]) {
    let keys: readonly Request[] = [];
    try {
      keys = await (await open(name)).keys();
    } catch {
      // Như trên
    }
    for (const req of keys) if (req.url.startsWith(prefix)) await remove(name, req);
  }
}

/**
 * Xoá tệp tạm của các gói không còn chờ tải (đã thu hồi, đã bỏ khỏi danh mục khi đang tải dở). `keep`: mã các gói còn chờ.
 */
export async function cleanTempFiles(caches: CacheStorage, base: string, keep: ReadonlySet<string>): Promise<void> {
  const prefix = new URL(`${base}${PACKS_DIR}/`, globalThis.location?.href).href;
  try {
    const temp = await caches.open(PACKS_TEMP_CACHE);
    for (const req of await temp.keys()) {
      const id = req.url.startsWith(prefix) ? req.url.slice(prefix.length).split('/')[0]! : '';
      if (!keep.has(id)) await temp.delete(req);
    }
  } catch {
    // Cache Storage lỗi: tệp tạm thừa không có tác dụng, lần sau dọn tiếp
  }
}
