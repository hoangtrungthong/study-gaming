import { ref } from 'vue';
import type { PackContent } from '@study/content';
import { mergePackAudio } from '../packs/audio';
import { isNativeApp } from '../platform';
import { settings } from '../settings';
import { createBrowserBackend } from './browserBackend';
import { resolveClipUrl } from './clipSource';
import { warmAudioCache } from './offlineCache';
import { emptyManifest, Speaker, type AudioManifest } from './speaker';

/** Manifest đang dùng: manifest đóng gói (`audio/manifest.json`) đã gộp âm thanh của gói nội dung tải về. */
export const manifest = ref<AudioManifest>(emptyManifest());

let bundledManifest: AudioManifest = emptyManifest();
let packAudio: readonly PackContent[] = [];

/** Âm thanh của các gói đang bật (engagement design §8.6): gộp vào `manifest` ngay và sau mỗi lần nạp manifest đóng gói. */
export function setPackAudio(packs: readonly PackContent[]): void {
  packAudio = packs;
  manifest.value = mergePackAudio(bundledManifest, packAudio);
}

export async function loadManifest(): Promise<void> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}audio/manifest.json`);
    if (res.ok) {
      bundledManifest = (await res.json()) as AudioManifest;
      manifest.value = mergePackAudio(bundledManifest, packAudio);
    }
    // Tải sẵn âm thanh cho lúc mất mạng; chạy nền, lỗi thì lần mở sau tải tiếp. Bản app đã mang sẵn file trong app (CC-7):
    // không chép thêm một bản vào Cache Storage.
    if (navigator.onLine && !isNativeApp())
      void warmAudioCache(manifest.value, import.meta.env.BASE_URL).catch(() => 0);
  } catch {
    // Không có file âm thanh tạo sẵn: dùng giọng của máy.
  }
}

export const speaker = new Speaker(
  createBrowserBackend(() => settings.englishAccent),
  () => manifest.value,
  () => ({
    rate: settings.rate,
    voices: settings.voices,
    skipTranslations: !settings.showVietnamese,
    englishAccent: settings.englishAccent,
  }),
  import.meta.env.BASE_URL,
  (clip) => resolveClipUrl(clip, { native: isNativeApp(), base: import.meta.env.BASE_URL, caches: globalThis.caches }),
);
