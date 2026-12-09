// Asset pack của app Android (spec play-asset-delivery). Một nguồn cho các script: tách âm thanh (split-audio-pack.mjs) và
// kiểm dung lượng (check-app-size.mjs). Test `asset-packs.test.ts` canh hằng này khớp với các file Gradle.

/** Tên pack → kiểu giao. Hiện một pack `install-time` chứa âm thanh của mọi giọng đóng gói (PAD-Q1, PAD-Q2). */
export const ASSET_PACKS = Object.freeze({ audio_bundled: 'install-time' });

/** Pack chứa âm thanh đóng gói. */
export const AUDIO_PACK = 'audio_bundled';

/** Đuôi file âm thanh (`CLIP_EXTS` của tools/tts, thêm mp3 cho bộ âm thanh cũ). */
export const AUDIO_EXTS = Object.freeze(['.m4a', '.ogg', '.mp3', '.wav']);

/** File có phải file âm thanh không, theo đuôi (không phân biệt hoa thường). */
export function isAudioFile(name) {
  const lower = name.toLowerCase();
  return AUDIO_EXTS.some((ext) => lower.endsWith(ext));
}
