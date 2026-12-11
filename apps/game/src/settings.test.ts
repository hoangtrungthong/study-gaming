import { describe, expect, it } from 'vitest';
import { defaultSettings, parseSettings } from './settings';

describe('settings', () => {
  it('chưa lưu gì thì dùng mặc định', () => {
    expect(parseSettings(undefined)).toEqual(defaultSettings());
    expect(parseSettings(null)).toEqual(defaultSettings());
    expect(parseSettings('abc')).toEqual(defaultSettings());
  });

  it('đọc lại cài đặt đã lưu', () => {
    const s = {
      ...defaultSettings(),
      ageGroup: 'mam' as const,
      rate: 0.85,
      autoRead: false,
      voices: { ja: 'voicevox-3' },
      englishAccent: 'us' as const,
      soundEffects: false,
    };
    expect(parseSettings(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it('giới hạn tốc độ đọc và sửa nhóm tuổi lạ', () => {
    const loaded = parseSettings({ rate: 9, ageGroup: 'xyz' });
    expect(loaded.rate).toBe(1.5);
    expect(loaded.ageGroup).toBe('choi');
    expect(parseSettings({ rate: 0.1 }).rate).toBe(0.75);
    expect(parseSettings({ rate: 'abc' }).rate).toBe(1);
  });

  it('bỏ trường sai kiểu, giọng lạ và trường thừa', () => {
    const loaded = parseSettings({
      autoRead: 'có',
      showVietnamese: false,
      voices: { ja: 3, en: 'kokoro-af', xx: 'lạ' },
      updatedAt: '2026-11-19T00:00:00.000Z',
    });
    expect(loaded).toEqual({ ...defaultSettings(), showVietnamese: false, voices: { en: 'kokoro-af' } });
    expect(parseSettings({ voices: null }).voices).toEqual({});
  });

  it('giọng tiếng Anh mặc định là Anh (UK); cài đặt cũ chưa có trường hoặc giá trị lạ cũng về UK', () => {
    expect(defaultSettings().englishAccent).toBe('uk');
    expect(parseSettings({ ageGroup: 'cay', voices: { en: 'en-kokoro-heart' } }).englishAccent).toBe('uk');
    expect(parseSettings({ englishAccent: 'au' }).englishAccent).toBe('uk');
    expect(parseSettings({ englishAccent: 'us' }).englishAccent).toBe('us');
  });

  it('âm thanh hiệu ứng mặc định bật; cài đặt cũ chưa có trường hoặc sai kiểu cũng bật', () => {
    expect(defaultSettings().soundEffects).toBe(true);
    expect(parseSettings({ ageGroup: 'mam' }).soundEffects).toBe(true);
    expect(parseSettings({ soundEffects: 'tắt' }).soundEffects).toBe(true);
    expect(parseSettings({ soundEffects: false }).soundEffects).toBe(false);
  });
});
