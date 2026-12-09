// Chạy cả trong vite.config.ts (lúc build bản app) nên chỉ import kiểu: không kéo Vue hay @study/content vào cấu hình Vite.
import type { SpeechSegment } from '@study/content';
import type { AudioManifest } from './speaker';

export interface BundledAudio {
  /** Manifest của bản app: chỉ còn giọng nằm sẵn trong app, mỗi giọng có `bundled: true`. */
  manifest: AudioManifest;
  /** Giọng bị bỏ khỏi bản app (thư mục `audio/<giọng>/` xoá khỏi `dist`). */
  dropped: string[];
}

/**
 * Bản app chỉ mang giọng mặc định của mỗi ngôn ngữ (CC-7): giọng đứng đầu ngôn ngữ đó trong manifest, cũng là thứ tự của
 * `tools/tts/voices.json` và thứ tự `Speaker` ưu tiên. Giọng còn lại tải thêm khi có mạng (CC-9).
 */
export function pickBundledVoices(manifest: AudioManifest): BundledAudio {
  const kept = new Set<string>();
  const langs = new Set<string>();
  for (const voice of manifest.voices) {
    if (langs.has(voice.lang)) continue;
    langs.add(voice.lang);
    kept.add(voice.id);
  }
  return {
    manifest: {
      voices: manifest.voices.filter((v) => kept.has(v.id)).map((v) => ({ ...v, bundled: true })),
      clips: Object.fromEntries(Object.entries(manifest.clips).filter(([id]) => kept.has(id))),
    },
    dropped: manifest.voices.filter((v) => !kept.has(v.id)).map((v) => v.id),
  };
}

/**
 * Bỏ các đoạn không được có trong bản app (vd. lời của luồng chuyển khoản trên web — mvp-purchases CC-17): trả manifest mới và
 * các file cần xoá (đường dẫn trong `public/`).
 */
export function dropClips(
  manifest: AudioManifest,
  keys: ReadonlySet<string>,
): { manifest: AudioManifest; files: string[] } {
  const files: string[] = [];
  const clips = Object.fromEntries(
    Object.entries(manifest.clips).map(([voice, byKey]) => [
      voice,
      Object.fromEntries(
        Object.entries(byKey).filter(([key, file]) => {
          if (!keys.has(key)) return true;
          files.push(file);
          return false;
        }),
      ),
    ]),
  );
  return { manifest: { ...manifest, clips }, files };
}

/**
 * Đoạn cố định không có file trong giọng nằm sẵn trong app (CC-10): trong app không có giọng của máy, nên đoạn thiếu file sẽ
 * im lặng. Trả `lang|chữ` của từng đoạn thiếu; manifest rỗng (chưa chạy tools/tts) thì không kiểm.
 */
export function missingBundledClips(
  manifest: AudioManifest,
  segments: readonly SpeechSegment[],
  key: (segment: SpeechSegment) => string,
): string[] {
  const bundled = pickBundledVoices(manifest).manifest;
  if (bundled.voices.length === 0) return [];
  const missing = new Set<string>();
  for (const segment of segments) {
    const k = key(segment);
    const voice = bundled.voices.find((v) => v.lang === segment.lang);
    if (!voice || !bundled.clips[voice.id]?.[k]) missing.add(k);
  }
  return [...missing];
}
