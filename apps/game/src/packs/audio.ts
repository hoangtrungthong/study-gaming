import type { PackContent } from '@study/content';
import type { AudioManifest, VoiceInfo } from '../audio/speaker';

/**
 * Gộp âm thanh của các gói vào manifest (engagement design §8.6): thêm đoạn chưa có của từng giọng; đoạn đã có giữ file đang
 * có. Giọng manifest chưa có thì thêm với `packOnly` (CP-Q13 (a): chưa hiện ở danh sách chọn giọng). Hàm thuần.
 */
export function mergePackAudio(base: AudioManifest, packs: readonly PackContent[]): AudioManifest {
  if (packs.length === 0) return base;
  const voices: VoiceInfo[] = [...base.voices];
  const clips: AudioManifest['clips'] = { ...base.clips };
  for (const pack of packs) {
    for (const voice of pack.voices) {
      if (voices.some((v) => v.id === voice.id)) continue;
      voices.push({ ...voice, packOnly: true });
    }
    for (const [voiceId, byKey] of Object.entries(pack.clips)) {
      const merged = { ...clips[voiceId] };
      for (const [key, path] of Object.entries(byKey)) merged[key] ??= path;
      clips[voiceId] = merged;
    }
  }
  return { voices, clips };
}
