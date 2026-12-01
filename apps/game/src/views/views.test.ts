import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { phrases } from '@study/content';
import { defaultSettings, settings } from '../settings';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: SettingsView } = await import('./SettingsView.vue');

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  audio.mock!.said.length = 0;
  audio.mock!.manifest.value = { voices: [], clips: {} };
});

describe('SettingsView', () => {
  it('đổi nhóm tuổi phải qua cổng phụ huynh (CC-27), qua cổng thì đặt luôn tốc độ đọc mặc định của nhóm', async () => {
    const w = mount(SettingsView, { attachTo: document.body });
    const before = settings.ageGroup;
    // Bấm nhóm đang chọn: không mở cổng.
    await w.get(`[data-testid="age-${before}"]`).trigger('click');
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    // "Thôi": giữ nhóm cũ.
    await w.get('[data-testid="age-mam"]').trigger('click');
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(true);
    await w.get('[data-testid="gate-cancel"]').trigger('click');
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    expect(settings.ageGroup).toBe(before);
    // Qua cổng: đổi nhóm.
    await w.get('[data-testid="age-mam"]').trigger('click');
    const [, x, op, y] = /^(\d+) ([+×]) (\d+) = \?$/.exec(w.get('[data-testid="gate-question"]').text())!;
    await w.get('[data-testid="gate-answer"]').setValue(String(op === '+' ? +x! + +y! : +x! * +y!));
    await w.get('[data-testid="parent-gate"] form').trigger('submit');
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    expect(settings.ageGroup).toBe('mam');
    expect(settings.rate).toBe(0.8);
    expect(w.get('[data-testid="age-mam"]').attributes('aria-pressed')).toBe('true');
    await w.get('.back').trigger('click');
    expect(w.emitted('back')).toHaveLength(1);
    w.unmount();
  });

  it('chưa có giọng tạo sẵn thì ghi "Giọng của máy"; có thì cho chọn và hiện ghi công', async () => {
    const w = mount(SettingsView);
    expect(w.get('#voice-ja').text()).toContain('Giọng của máy');
    expect(w.text()).not.toContain('Ghi công');

    audio.mock!.manifest.value = {
      voices: [
        { id: 'ja-zunda', lang: 'ja', engine: 'voicevox', label: 'ずんだもん', credit: 'VOICEVOX:ずんだもん' },
        { id: 'ja-metan', lang: 'ja', engine: 'voicevox', label: '四国めたん', credit: 'VOICEVOX:四国めたん' },
      ],
      clips: {},
    };
    await w.vm.$nextTick();
    expect(w.get('#voice-ja').text()).toContain('Mặc định');
    expect(w.text()).toContain('VOICEVOX:ずんだもん');
    expect(w.text()).toContain('VOICEVOX:四国めたん');

    await w.get('#voice-ja').setValue('ja-metan');
    expect(settings.voices.ja).toBe('ja-metan');
    await w.get('#voice-ja').setValue('');
    expect(settings.voices.ja).toBeUndefined();
  });

  it('giọng tiếng Anh: mặc định Anh (UK), mọi nhóm tuổi đổi được, chỉ liệt kê giọng đúng accent, đổi accent thì bỏ giọng đã chọn', async () => {
    settings.ageGroup = 'mam';
    audio.mock!.manifest.value = {
      voices: [
        { id: 'en-v', lang: 'en', engine: 'vieneu', label: 'VieNeu' },
        { id: 'en-us', lang: 'en', engine: 'kokoro', label: 'Heart', accent: 'us' },
        { id: 'en-uk', lang: 'en', engine: 'kokoro', label: 'Emma', accent: 'uk' },
      ],
      clips: {},
    };
    const w = mount(SettingsView);
    const options = () => w.findAll('#voice-en option').map((o) => o.text());
    expect(w.get('[data-testid="accent-uk"]').attributes('aria-pressed')).toBe('true');
    expect(w.get('[data-testid="accent-us"]').attributes('aria-pressed')).toBe('false');
    expect(options()).toEqual(['Mặc định', 'Emma']);

    await w.get('#voice-en').setValue('en-uk');
    expect(settings.voices.en).toBe('en-uk');
    // Bấm accent đang chọn: giữ nguyên giọng đã chọn.
    await w.get('[data-testid="accent-uk"]').trigger('click');
    expect(settings.voices.en).toBe('en-uk');

    await w.get('[data-testid="accent-us"]').trigger('click');
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    expect(settings.englishAccent).toBe('us');
    expect(settings.voices.en).toBeUndefined();
    expect(w.get('[data-testid="accent-us"]').attributes('aria-pressed')).toBe('true');
    expect(options()).toEqual(['Mặc định', 'Heart']);
  });

  it('giọng tiếng Anh đã lưu nhưng khác accent (chọn trước khi có tuỳ chọn) thì ô chọn hiện "Mặc định"', () => {
    settings.voices = { en: 'en-us' };
    audio.mock!.manifest.value = {
      voices: [{ id: 'en-us', lang: 'en', engine: 'kokoro', label: 'Heart', accent: 'us' }],
      clips: {},
    };
    const select = mount(SettingsView).get('#voice-en').element as HTMLSelectElement;
    expect(select.value).toBe('');
  });

  it('chỉ có giọng tiếng Anh chưa xếp loại: danh sách ghi "Mặc định" (vẫn phát file dự phòng), không liệt kê giọng đó', () => {
    audio.mock!.manifest.value = {
      voices: [{ id: 'en-v', lang: 'en', engine: 'vieneu', label: 'VieNeu' }],
      clips: {},
    };
    const options = mount(SettingsView)
      .findAll('#voice-en option')
      .map((o) => o.text());
    expect(options).toEqual(['Mặc định']);
  });

  it('luôn ghi nguồn nét chữ KanjiVG kèm giấy phép và link', () => {
    const credit = mount(SettingsView).get('[data-testid="credit-kanjivg"]');
    expect(credit.text()).toContain('Nguồn nét chữ: KanjiVG của Ulrich Apel, giấy phép CC BY-SA 3.0');
    expect(credit.find('a[href="https://creativecommons.org/licenses/by-sa/3.0/"]').exists()).toBe(true);
    expect(credit.get('a').attributes('href')).toBe('https://kanjivg.tagaini.net');
  });

  it('link ra ngoài app (KanjiVG, giấy phép) phải qua cổng phụ huynh (CC-22)', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const w = mount(SettingsView, { attachTo: document.body });
    // Bé bấm link: không mở trình duyệt, hiện cổng; "Thôi" thì đóng, không mở gì
    await w.get('[data-testid="link-kanjivg"]').trigger('click');
    expect(open).not.toHaveBeenCalled();
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(true);
    await w.get('[data-testid="gate-cancel"]').trigger('click');
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    expect(open).not.toHaveBeenCalled();
    // Bố mẹ qua cổng: mở đúng link vừa bấm
    await w.get('[data-testid="link-cc-by-sa"]').trigger('click');
    const [, x, op, y] = /^(\d+) ([+×]) (\d+) = \?$/.exec(w.get('[data-testid="gate-question"]').text())!;
    await w.get('[data-testid="gate-answer"]').setValue(String(op === '+' ? +x! + +y! : +x! * +y!));
    await w.get('[data-testid="parent-gate"] form').trigger('submit');
    expect(open).toHaveBeenCalledWith('https://creativecommons.org/licenses/by-sa/3.0/', '_blank', 'noopener');
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    w.unmount();
    open.mockRestore();
  });

  it('nghe thử từng ngôn ngữ', async () => {
    const w = mount(SettingsView);
    const buttons = w.findAll('.voice button');
    for (const b of buttons) await b.trigger('click');
    expect(audio.mock!.said.map((s) => s[0]!.lang)).toEqual(['vi', 'en', 'ja']);
    expect(audio.mock!.said[0]![0]!.text).toBe(phrases.correct);
  });

  it('bật tắt tự đọc, tiếng Việt và đổi tốc độ', async () => {
    const w = mount(SettingsView);
    const [autoRead, showVi] = w.findAll('input[type="checkbox"]');
    await autoRead!.setValue(false);
    await showVi!.setValue(false);
    await w.get('input[type="range"]').setValue('1.25');
    expect(settings.autoRead).toBe(false);
    expect(settings.showVietnamese).toBe(false);
    expect(settings.rate).toBe(1.25);
  });
});
