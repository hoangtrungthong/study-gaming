import { describe, expect, it } from 'vitest';
import { assignSettings, defaultSettings, parseSettings, type Settings } from './settings';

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

  it('giới hạn giờ chỉ nhận giá trị của nhóm; null là không giới hạn; thiếu hoặc sai thì bỏ (= mặc định)', () => {
    expect(defaultSettings()).not.toHaveProperty('playLimit');
    expect(parseSettings({ ageGroup: 'mam', playLimit: 10 }).playLimit).toBe(10);
    expect(parseSettings({ ageGroup: 'hat', playLimit: 60 }).playLimit).toBe(60);
    expect(parseSettings({ ageGroup: 'choi', playLimit: 45 }).playLimit).toBe(45);
    // Cây 45 / 60 / 90 (phase-2 P2-4)
    expect(parseSettings({ ageGroup: 'cay', playLimit: 90 }).playLimit).toBe(90);
    expect(parseSettings({ ageGroup: 'cay', playLimit: 45 }).playLimit).toBe(45);
    expect(parseSettings({ ageGroup: 'mam', playLimit: null }).playLimit).toBeNull();
    for (const [ageGroup, playLimit] of [
      ['choi', 10],
      ['mam', 25],
      ['cay', 15],
      ['cay', 30],
      ['choi', 90],
      ['mam', '20'],
      ['hat', undefined],
    ] as const) {
      expect(parseSettings({ ageGroup, playLimit })).not.toHaveProperty('playLimit');
    }
  });

  it('phút mở thêm chỉ 10 / 15 / 20; công tắc QWERTY cho Mầm chỉ nhận true / false', () => {
    expect(parseSettings({ playExtra: 15 }).playExtra).toBe(15);
    expect(parseSettings({ playExtra: 30 })).not.toHaveProperty('playExtra');
    expect(parseSettings({ littleQwerty: false }).littleQwerty).toBe(false);
    expect(parseSettings({ littleQwerty: true }).littleQwerty).toBe(true);
    expect(parseSettings({ littleQwerty: 'tắt' })).not.toHaveProperty('littleQwerty');
  });

  it('cài đặt gói 4 đọc lại y nguyên qua JSON, khoá mới đứng sau khoá cũ', () => {
    const s: Settings = { ...defaultSettings(), ageGroup: 'mam', playLimit: 30, playExtra: 10, littleQwerty: false };
    const loaded = parseSettings(JSON.parse(JSON.stringify(s)));
    expect(loaded).toEqual(s);
    expect(Object.keys(loaded).slice(-3)).toEqual(['playLimit', 'playExtra', 'littleQwerty']);
  });

  it('mục tiêu ngày chỉ 20 / 40 / 60 / 100; công tắc Đèn Năng Lượng chỉ true / false; khoá gói 6 đứng cuối', () => {
    expect(parseSettings({ dailyGoal: 60 }).dailyGoal).toBe(60);
    expect(parseSettings({ dailyGoal: 50 })).not.toHaveProperty('dailyGoal');
    expect(parseSettings({ energyOn: false }).energyOn).toBe(false);
    expect(parseSettings({ energyOn: 'tắt' })).not.toHaveProperty('energyOn');
    const s: Settings = { ...defaultSettings(), ageGroup: 'cay', littleQwerty: true, dailyGoal: 100, energyOn: false };
    const loaded = parseSettings(JSON.parse(JSON.stringify(s)));
    expect(loaded).toEqual(s);
    expect(Object.keys(loaded).slice(-2)).toEqual(['dailyGoal', 'energyOn']);
  });

  it('assignSettings xoá trường tuỳ chọn gói 6 mà cài đặt mới không có', () => {
    const target: Settings = { ...defaultSettings(), dailyGoal: 20, energyOn: false };
    assignSettings(target, defaultSettings());
    expect(target).toEqual(defaultSettings());
  });

  it('assignSettings xoá trường tuỳ chọn mà cài đặt mới không có (không mang giới hạn của hồ sơ trước)', () => {
    const target: Settings = { ...defaultSettings(), playLimit: 15, playExtra: 20, littleQwerty: false };
    assignSettings(target, { ...defaultSettings(), rate: 0.8, playExtra: 10 });
    expect(target).toEqual({ ...defaultSettings(), rate: 0.8, playExtra: 10 });
    expect(target).not.toHaveProperty('playLimit');
    expect(target).not.toHaveProperty('littleQwerty');
  });
});
