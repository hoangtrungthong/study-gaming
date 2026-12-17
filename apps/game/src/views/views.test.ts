import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import { phrases } from '@study/content';
import { assignSettings, defaultSettings, settings } from '../settings';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: SettingsView } = await import('./SettingsView.vue');
const { adService } = await import('../ads/adService');
/** Phần của bố mẹ đã mở qua cổng (UI-8); lớp bé luôn hiện. */
const PARENT = { props: { unlocked: true } };

beforeEach(() => {
  // Xoá cả trường tuỳ chọn (vd. `littleQwerty`) để test trước không để lại giá trị.
  assignSettings(settings, defaultSettings());
  audio.mock!.said.length = 0;
  audio.mock!.manifest.value = { voices: [], clips: {} };
});

describe('SettingsView', () => {
  it('đổi nhóm tuổi phải qua cổng phụ huynh (CC-27), qua cổng thì đặt luôn tốc độ đọc mặc định của nhóm', async () => {
    const w = mount(SettingsView, { ...PARENT, attachTo: document.body });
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
    // Sang Hạt cũng qua cổng, tốc độ đọc 0,8 (alphabet Yêu cầu 1.2, AB-Q14)
    settings.rate = 1;
    await w.get('[data-testid="age-hat"]').trigger('click');
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(true);
    const [, a, op2, b] = /^(\d+) ([+×]) (\d+) = \?$/.exec(w.get('[data-testid="gate-question"]').text())!;
    await w.get('[data-testid="gate-answer"]').setValue(String(op2 === '+' ? +a! + +b! : +a! * +b!));
    await w.get('[data-testid="parent-gate"] form').trigger('submit');
    expect(settings.ageGroup).toBe('hat');
    expect(settings.rate).toBe(0.8);
    await w.get('.back').trigger('click');
    expect(w.emitted('back')).toHaveLength(1);
    w.unmount();
  });

  it('chưa có giọng tạo sẵn thì ghi "Giọng của máy"; có thì cho chọn và hiện ghi công', async () => {
    const w = mount(SettingsView, PARENT);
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
    // Giọng chỉ có trong gói nội dung tải về (CP-Q13 (a)): chưa có ở danh sách chọn, ghi công vẫn hiện
    audio.mock!.manifest.value = {
      ...audio.mock!.manifest.value,
      voices: [
        ...audio.mock!.manifest.value.voices,
        { id: 'ja-pack', lang: 'ja', engine: 'voicevox', label: 'Gói', credit: 'VOICEVOX:gói', packOnly: true },
      ],
    };
    await w.vm.$nextTick();
    expect(w.findAll('#voice-ja option').map((o) => o.attributes('value'))).not.toContain('ja-pack');
    expect(w.text()).toContain('VOICEVOX:gói');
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
    const w = mount(SettingsView, PARENT);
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
    const select = mount(SettingsView, PARENT).get('#voice-en').element as HTMLSelectElement;
    expect(select.value).toBe('');
  });

  it('chỉ có giọng tiếng Anh chưa xếp loại: danh sách ghi "Mặc định" (vẫn phát file dự phòng), không liệt kê giọng đó', () => {
    audio.mock!.manifest.value = {
      voices: [{ id: 'en-v', lang: 'en', engine: 'vieneu', label: 'VieNeu' }],
      clips: {},
    };
    const options = mount(SettingsView, PARENT)
      .findAll('#voice-en option')
      .map((o) => o.text());
    expect(options).toEqual(['Mặc định']);
  });

  it('nút Nguồn dữ liệu mở màn riêng (CS-Q17), Cài đặt không còn link ra ngoài', async () => {
    const w = mount(SettingsView, PARENT);
    expect(w.find('a').exists()).toBe(false);
    await w.get('[data-testid="open-credits"]').trigger('click');
    expect(w.emitted('credits')).toHaveLength(1);
  });

  it('nghe thử từng ngôn ngữ', async () => {
    const w = mount(SettingsView, PARENT);
    const buttons = w.findAll('.voice button');
    for (const b of buttons) await b.trigger('click');
    expect(audio.mock!.said.map((s) => s[0]!.lang)).toEqual(['vi', 'en', 'ja']);
    expect(audio.mock!.said[0]![0]!.text).toBe(phrases.correct);
  });

  it('bật tắt tự đọc, tiếng Việt và đổi tốc độ', async () => {
    const w = mount(SettingsView, PARENT);
    // Công tắc âm thanh hiệu ứng ở lớp bé đứng đầu (UI-8); tự đọc và tiếng Việt ở phần của bố mẹ
    const [, autoRead, showVi] = w.findAll('input[type="checkbox"]');
    expect(autoRead!.element.parentElement!.textContent).toContain('Tự đọc giải thích');
    expect(showVi!.element.parentElement!.textContent).toContain('Hiện và đọc tiếng Việt');
    await autoRead!.setValue(false);
    await showVi!.setValue(false);
    await w.get('input[type="range"]').setValue('1.25');
    expect(settings.autoRead).toBe(false);
    expect(settings.showVietnamese).toBe(false);
    expect(settings.rate).toBe(1.25);
  });

  it('công tắc âm thanh hiệu ứng (UI-10): mặc định bật, bỏ chọn thì tắt', async () => {
    const w = mount(SettingsView);
    const box = w.get('[data-testid="settings-sfx"]');
    expect((box.element as HTMLInputElement).checked).toBe(true);
    await box.setValue(false);
    expect(settings.soundEffects).toBe(false);
  });

  it('công tắc "QWERTY cho Mầm" (phase-2 A-4) chỉ ở phần bố mẹ sau cổng: thiếu trường là bật, bấm thì ghi true / false', async () => {
    const w = mount(SettingsView);
    // Lớp bé (chưa qua cổng) không có công tắc.
    expect(w.find('[data-testid="settings-little-qwerty"]').exists()).toBe(false);
    await w.setProps({ unlocked: true });
    const box = w.get('[data-testid="settings-little-qwerty"]');
    expect(box.element.parentElement!.textContent).toContain('QWERTY cho Mầm');
    expect((box.element as HTMLInputElement).checked).toBe(true);
    expect(box.attributes('aria-describedby')).toBe('little-qwerty-hint');
    await box.setValue(false);
    expect(settings.littleQwerty).toBe(false);
    await box.setValue(true);
    expect(settings.littleQwerty).toBe(true);
    // Hồ sơ đã tắt từ trước (gói đồng bộ về): ô bỏ chọn.
    settings.littleQwerty = false;
    await nextTick();
    expect((box.element as HTMLInputElement).checked).toBe(false);
  });

  it('nút tuỳ chọn quyền riêng tư quảng cáo chỉ hiện khi UMP báo cần (CC-9), ở phần bố mẹ (UI-8), bấm thì mở form', async () => {
    const open = vi.spyOn(adService, 'openPrivacyOptions').mockResolvedValue();
    const w = mount(SettingsView);
    adService.state.privacyOptions = true;
    await nextTick();
    // Lớp bé (chưa qua cổng) không có nút này.
    expect(w.find('[data-testid="settings-ad-privacy"]').exists()).toBe(false);
    adService.state.privacyOptions = false;
    await w.setProps({ unlocked: true });
    expect(w.find('[data-testid="settings-ad-privacy"]').exists()).toBe(false);
    adService.state.privacyOptions = true;
    await nextTick();
    await w.get('[data-testid="settings-ad-privacy"]').trigger('click');
    expect(open).toHaveBeenCalledTimes(1);
    adService.state.privacyOptions = false;
    open.mockRestore();
  });
});
