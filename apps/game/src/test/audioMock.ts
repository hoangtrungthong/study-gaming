import { vi } from 'vitest';
import { ref } from 'vue';
import type { SpeechSegment } from '@study/content';
import { emptyManifest, type AudioManifest } from '../audio/speaker';

/** Bản giả của module `src/audio` cho test giao diện: ghi lại các câu được yêu cầu đọc. */
export function createAudioMock() {
  const said: SpeechSegment[][] = [];
  const speaker = {
    /** Như `Speaker.turn`: mỗi lần `say` / `stop` tăng một. */
    turn: 0,
    /** Như `Speaker.speaking`; bản giả đọc xong ngay nên mặc định `false`, test tự bật khi cần. */
    speaking: ref(false),
    // rateFactor giữ đúng chữ ký speaker.say để test kiểm được tốc độ đọc
    say: vi.fn(async (segments: SpeechSegment[], onSegment?: (i: number) => void, _rateFactor = 1) => {
      speaker.turn++;
      said.push(segments);
      segments.forEach((_, i) => onSegment?.(i));
    }),
    stop: vi.fn(() => {
      speaker.turn++;
    }),
  };
  const manifest = ref<AudioManifest>(emptyManifest());
  return { said, speaker, manifest, loadManifest: vi.fn(async () => {}), setPackAudio: vi.fn() };
}
