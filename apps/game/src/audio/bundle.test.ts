import { describe, expect, it } from 'vitest';
import {
  TIERS,
  collectSpeech,
  decks,
  mazes,
  regions,
  sentenceDecks,
  speechKey,
  subjects,
  type KanaStrokes,
  type SpeechSegment,
} from '@study/content';
import { dropClips, missingBundledClips, pickBundledVoices } from './bundle';
import type { AudioManifest } from './speaker';
import gameManifest from '../../public/audio/manifest.json';
// Cùng danh sách với `pnpm speech-list` (packages/content/scripts/export-speech-list.ts)
import kanaStrokes from '../../../../packages/content/data/kana-strokes.json';

const manifest: AudioManifest = {
  voices: [
    { id: 'vi-a', lang: 'vi', engine: 'vieneu', label: 'A' },
    { id: 'en-a', lang: 'en', engine: 'vieneu', label: 'EN A' },
    { id: 'en-b', lang: 'en', engine: 'kokoro', label: 'EN B' },
    { id: 'ja-z', lang: 'ja', engine: 'voicevox', label: 'Z', credit: 'VOICEVOX:Z' },
  ],
  clips: {
    'vi-a': { 'vi|xin chào': 'audio/vi-a/1.m4a' },
    'en-a': { 'en|cat': 'audio/en-a/1.m4a' },
    'en-b': { 'en|cat': 'audio/en-b/1.m4a', 'en|dog': 'audio/en-b/2.m4a' },
    'ja-z': { 'ja|ねこ': 'audio/ja-z/1.m4a' },
  },
};

describe('pickBundledVoices', () => {
  it('giữ giọng đứng đầu mỗi ngôn ngữ, gắn cờ nằm sẵn trong app, bỏ giọng còn lại', () => {
    const { manifest: app, dropped } = pickBundledVoices(manifest);
    expect(app.voices.map((v) => [v.id, v.bundled])).toEqual([
      ['vi-a', true],
      ['en-a', true],
      ['ja-z', true],
    ]);
    expect(Object.keys(app.clips)).toEqual(['vi-a', 'en-a', 'ja-z']);
    expect(app.voices[2]!.credit).toBe('VOICEVOX:Z');
    expect(dropped).toEqual(['en-b']);
  });

  it('manifest rỗng thì không có gì để bỏ', () => {
    expect(pickBundledVoices({ voices: [], clips: {} })).toEqual({ manifest: { voices: [], clips: {} }, dropped: [] });
  });
});

describe('missingBundledClips', () => {
  const key = (s: SpeechSegment) => `${s.lang}|${s.text}`;

  it('báo đoạn không có file trong giọng nằm sẵn (kể cả khi giọng tải thêm có), mỗi đoạn một lần', () => {
    const segments: SpeechSegment[] = [
      { lang: 'vi', text: 'xin chào' },
      { lang: 'en', text: 'dog' },
      { lang: 'en', text: 'dog' },
      { lang: 'ja', text: 'いぬ' },
    ];
    expect(missingBundledClips(manifest, segments, key)).toEqual(['en|dog', 'ja|いぬ']);
  });

  it('ngôn ngữ không có giọng nào trong app thì mọi đoạn của nó đều thiếu', () => {
    const viOnly: AudioManifest = { voices: [manifest.voices[0]!], clips: { 'vi-a': manifest.clips['vi-a']! } };
    expect(missingBundledClips(viOnly, [{ lang: 'en', text: 'cat' }], key)).toEqual(['en|cat']);
  });

  it('manifest rỗng (chưa tạo âm thanh) thì không kiểm', () => {
    expect(missingBundledClips({ voices: [], clips: {} }, [{ lang: 'vi', text: 'a' }], key)).toEqual([]);
  });

  it('manifest thật của game: mọi đoạn cố định có file trong giọng nằm sẵn trong app (CC-10)', () => {
    const real = gameManifest as AudioManifest;
    const kana = (kanaStrokes as unknown as { kana: KanaStrokes[] }).kana;
    const segments = collectSpeech(
      subjects.map((s) => decks[s]),
      {
        sentenceDecks: subjects.flatMap((s) => {
          const sentences = sentenceDecks[s];
          return sentences ? [{ deck: decks[s], sentences }] : [];
        }),
        mazes,
        kana,
        regions: subjects.map((s) => ({ deck: decks[s], regions: regions[s] })),
        tiers: subjects.flatMap((s) => TIERS[s]),
      },
    );
    // Manifest đang rỗng (chưa chạy tools/tts) thì danh sách thiếu rỗng; khi có âm thanh thật, thiếu file là đỏ.
    expect(missingBundledClips(real, segments, speechKey)).toEqual([]);
  });
});

describe('dropClips (mvp-purchases CC-17)', () => {
  it('bỏ các đoạn được chỉ định ở mọi giọng, trả file cần xoá', () => {
    const { manifest: app, files } = dropClips(manifest, new Set(['en|cat']));
    expect(app.clips['en-a']).toEqual({});
    expect(app.clips['en-b']).toEqual({ 'en|dog': 'audio/en-b/2.m4a' });
    expect(app.voices).toBe(manifest.voices);
    expect(files).toEqual(['audio/en-a/1.m4a', 'audio/en-b/1.m4a']);
  });
});
