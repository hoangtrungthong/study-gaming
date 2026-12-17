import { describe, expect, it } from 'vitest';
import type { PackContent } from '@study/content';
import type { AudioManifest } from '../audio/speaker';
import { mergePackAudio } from './audio';

const base: AudioManifest = {
  voices: [{ id: 'en-a', lang: 'en', engine: 'kokoro', label: 'A', bundled: true }],
  clips: { 'en-a': { 'en|cat': 'audio/en-a/1.m4a' } },
};
const pack = (over: Partial<PackContent>): PackContent => ({
  regions: [],
  items: [],
  levelIds: [],
  voices: [],
  clips: {},
  ...over,
});

describe('mergePackAudio', () => {
  it('không có gói: giữ nguyên manifest', () => {
    expect(mergePackAudio(base, [])).toBe(base);
  });

  it('thêm đoạn chưa có; đoạn đã có giữ file đóng gói; giọng mới đánh dấu packOnly (CP-Q13 (a))', () => {
    const merged = mergePackAudio(base, [
      pack({
        voices: [
          { id: 'en-a', lang: 'en', engine: 'kokoro', label: 'A' },
          { id: 'en-b', lang: 'en', engine: 'kokoro', label: 'B', credit: 'C' },
        ],
        clips: {
          'en-a': { 'en|cat': 'packs/p/audio/en-a/2.m4a', 'en|zebra': 'packs/p/audio/en-a/3.m4a' },
          'en-b': { 'en|zebra': 'packs/p/audio/en-b/4.m4a' },
        },
      }),
      pack({
        voices: [{ id: 'en-b', lang: 'en', engine: 'kokoro', label: 'B' }],
        clips: { 'en-b': { 'en|zebra': 'packs/q/x.m4a' } },
      }),
    ]);
    expect(merged.voices).toEqual([
      ...base.voices,
      { id: 'en-b', lang: 'en', engine: 'kokoro', label: 'B', credit: 'C', packOnly: true },
    ]);
    expect(merged.clips).toEqual({
      'en-a': { 'en|cat': 'audio/en-a/1.m4a', 'en|zebra': 'packs/p/audio/en-a/3.m4a' },
      'en-b': { 'en|zebra': 'packs/p/audio/en-b/4.m4a' },
    });
    expect(base.clips['en-a']).toEqual({ 'en|cat': 'audio/en-a/1.m4a' });
  });
});
