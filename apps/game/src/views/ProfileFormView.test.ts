import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { phrases } from '@study/content';
import { useDatabase } from '../db';
import { createProfile, disposeProgress, flushProgress, initProgress, progress } from '../progress/store';
import { memoryDb } from '../test/progress';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: ProfileFormView } = await import('./ProfileFormView.vue');

const said = () => audio.mock!.said.map((s) => s.map((seg) => seg.text).join(' '));

beforeEach(async () => {
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
  let n = 0;
  await initProgress({
    db: await memoryDb(),
    flush: async () => {},
    onSaveError: () => () => {},
    storage: null,
    channel: null,
    openSavedFile: async () => null,
    persist: async () => {},
    newId: () => `id-${++n}`,
  });
});

afterEach(async () => {
  await flushProgress();
  disposeProgress();
  useDatabase(null);
  document.body.innerHTML = '';
});

/** Trả lời đúng phép tính đang hiện ở cổng phụ huynh. */
async function passGate(w: ReturnType<typeof mount>) {
  const [, a, op, b] = /^(\d+) ([+×]) (\d+) = \?$/.exec(w.get('[data-testid="gate-question"]').text())!;
  await w
    .get('[data-testid="gate-answer"]')
    .setValue(String(op === '+' ? Number(a) + Number(b) : Number(a) * Number(b)));
  await w.get('[data-testid="parent-gate"] form').trigger('submit');
  await flushPromises();
}

describe('ProfileFormView — chọn Cây khi tạo hồ sơ qua cổng phụ huynh (CK-4)', () => {
  it('bấm Cây mở cổng; huỷ thì chưa chọn nhóm; qua cổng thì chọn Cây và đọc tên nhóm', async () => {
    const w = mount(ProfileFormView, { attachTo: document.body });
    await w.get('[data-testid="profile-age-cay"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(true);
    expect(w.get('[data-testid="profile-age-cay"]').attributes('aria-pressed')).toBe('false');
    await w.get('[data-testid="gate-cancel"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    expect(w.get('[data-testid="profile-next"]').attributes('disabled')).toBeDefined();
    await w.get('[data-testid="profile-age-cay"]').trigger('click');
    await flushPromises();
    await passGate(w);
    expect(w.get('[data-testid="profile-age-cay"]').attributes('aria-pressed')).toBe('true');
    expect(said().at(-1)).toBe(phrases.profileAgeCay);
    // Nhóm khác không qua cổng
    await w.get('[data-testid="profile-age-choi"]').trigger('click');
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    expect(w.get('[data-testid="profile-age-choi"]').attributes('aria-pressed')).toBe('true');
    w.unmount();
  });
});

describe('ProfileFormView — tạo hồ sơ', () => {
  it('ba bước: nhóm tuổi (đọc tên nhóm), hình (Mầm nghe tên hình), biệt danh; Xong thì tạo hồ sơ và phát done', async () => {
    const w = mount(ProfileFormView, { props: { cancelable: false }, attachTo: document.body });
    const next = () => w.get('[data-testid="profile-next"]');
    expect(said()).toEqual([phrases.profileChooseAge]);
    expect(w.text()).toContain('Tạo hồ sơ · Bước 1/3');
    expect(w.find('[data-testid="profile-back"]').exists()).toBe(false);
    expect(next().attributes('disabled')).toBeDefined();

    await w.get('[data-testid="profile-age-mam"]').trigger('click');
    expect(said().at(-1)).toBe(phrases.profileAgeMam);
    expect(w.get('[data-testid="profile-age-mam"]').attributes('aria-pressed')).toBe('true');
    expect(next().text()).toBe('Tiếp');
    await next().trigger('click');
    await flushPromises();
    expect(said().at(-1)).toBe(phrases.profileChooseAvatar);
    expect(document.activeElement).toBe(w.get('[data-testid="profile-question"]').element);
    expect(next().attributes('disabled')).toBeDefined();

    await w.get('[data-testid="profile-avatar-cat"]').trigger('click');
    expect(said().at(-1)).toBe(phrases.profileAvatarCat);
    // Quay lại giữ lựa chọn cũ
    await w.get('[data-testid="profile-back"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="profile-age-mam"]').attributes('aria-pressed')).toBe('true');
    await next().trigger('click');
    await flushPromises();
    await next().trigger('click');
    await flushPromises();
    expect(said().at(-1)).toBe(phrases.profileNickname);
    expect(next().text()).toBe('Xong');
    const input = w.get('[data-testid="profile-nickname"]');
    expect(input.attributes('maxlength')).toBe('12');
    expect(w.text()).toContain('chỉ lưu trên máy này');

    await input.setValue('  Bé Na  ');
    await next().trigger('click');
    await flushPromises();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
    expect(w.emitted('done')).toEqual([['id-2']]);
    expect(progress.profiles).toEqual([
      { id: 'id-2', nickname: 'Bé Na', avatar: 'cat', ageGroup: 'mam', readOnly: false },
    ]);
    w.unmount();
  });

  it('nhóm Hạt: chọn không cần cổng, đọc tên nhóm và tên hình; tạo hồ sơ Hạt (alphabet Yêu cầu 1.2)', async () => {
    const w = mount(ProfileFormView);
    await w.get('[data-testid="profile-age-hat"]').trigger('click');
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    expect(said().at(-1)).toBe(phrases.profileAgeHat);
    await w.get('[data-testid="profile-next"]').trigger('click');
    await flushPromises();
    await w.get('[data-testid="profile-avatar-cat"]').trigger('click');
    expect(said().at(-1)).toBe(phrases.profileAvatarCat);
    await w.get('[data-testid="profile-next"]').trigger('click');
    await flushPromises();
    await w.get('[data-testid="profile-next"]').trigger('click');
    await flushPromises();
    expect(progress.profiles[0]).toMatchObject({ ageGroup: 'hat', avatar: 'cat' });
  });

  it('nhóm Chồi không đọc tên hình; Enter ở ô biệt danh là Xong, bỏ trống biệt danh được', async () => {
    const w = mount(ProfileFormView);
    await w.get('[data-testid="profile-age-choi"]').trigger('click');
    await w.get('[data-testid="profile-next"]').trigger('click');
    await flushPromises();
    const count = audio.mock!.said.length;
    await w.get('[data-testid="profile-avatar-fox"]').trigger('click');
    expect(audio.mock!.said).toHaveLength(count);
    await w.get('[data-testid="profile-next"]').trigger('click');
    await flushPromises();
    const input = w.get('[data-testid="profile-nickname"]');
    await input.trigger('keydown', { key: 'Enter' });
    // Bấm thêm lần nữa khi đang lưu thì không tạo hồ sơ thứ hai
    await input.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(w.emitted('done')).toEqual([['id-2']]);
    expect(progress.profiles).toHaveLength(1);
    expect(progress.profiles[0]).toMatchObject({ nickname: '', ageGroup: 'choi', avatar: 'fox' });
  });

  it('bước đầu bấm Quay lại thì huỷ; nút Tomo đọc lại hướng dẫn; gỡ màn thì dừng đọc', async () => {
    const w = mount(ProfileFormView);
    await w.get('[data-testid="profile-hear"]').trigger('click');
    expect(said()).toEqual([phrases.profileChooseAge, phrases.profileChooseAge]);
    await w.get('[data-testid="profile-back"]').trigger('click');
    expect(w.emitted('cancel')).toHaveLength(1);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });
});

describe('ProfileFormView — sửa hồ sơ', () => {
  it('hai bước hình và biệt danh, điền sẵn; Lưu thì sửa hồ sơ và phát done', async () => {
    const id = await createProfile({ ageGroup: 'mam', avatar: 'cat', nickname: 'Na' });
    const w = mount(ProfileFormView, { props: { profileId: id } });
    expect(w.text()).toContain('Sửa hồ sơ · Bước 1/2');
    expect(said()).toEqual([phrases.profileChooseAvatar]);
    expect(w.get('[data-testid="profile-avatar-cat"]').attributes('aria-pressed')).toBe('true');
    await w.get('[data-testid="profile-avatar-penguin"]').trigger('click');
    expect(said().at(-1)).toBe(phrases.profileAvatarPenguin);
    await w.get('[data-testid="profile-next"]').trigger('click');
    await flushPromises();
    expect((w.get('[data-testid="profile-nickname"]').element as HTMLInputElement).value).toBe('Na');
    expect(w.get('[data-testid="profile-next"]').text()).toBe('Lưu');
    await w.get('[data-testid="profile-nickname"]').setValue('');
    await w.get('[data-testid="profile-next"]').trigger('click');
    await flushPromises();
    expect(w.emitted('done')).toEqual([[id]]);
    expect(progress.profiles[0]).toMatchObject({ id, nickname: '', avatar: 'penguin', ageGroup: 'mam' });
  });
});

describe('ProfileFormView — Mầm nghe tên nút (Yêu cầu 11.2)', () => {
  it('Tiếp / Quay lại / Xong: đọc tên nút rồi mới chuyển bước; bấm hai lần chỉ chuyển một bước', async () => {
    const w = mount(ProfileFormView, { attachTo: document.body });
    await w.get('[data-testid="profile-age-mam"]').trigger('click');
    const next = w.get('[data-testid="profile-next"]');
    void next.trigger('click');
    await next.trigger('click');
    await flushPromises();
    expect(said().slice(-2)).toEqual([phrases.buttonNext, phrases.profileChooseAvatar]);
    expect(w.text()).toContain('Bước 2/3');

    await w.get('[data-testid="profile-back"]').trigger('click');
    await flushPromises();
    expect(said().slice(-2)).toEqual([phrases.buttonBack, phrases.profileChooseAge]);
    expect(w.get('[data-testid="profile-back"]').text()).toBe('← Quay lại');
    w.unmount();
  });

  it('giọng không đọc xong thì sau 1,5 giây vẫn chuyển; gỡ màn khi đang đọc thì không làm gì', async () => {
    vi.useFakeTimers();
    const onCancel = vi.fn();
    const w = mount(ProfileFormView, { attrs: { onCancel } });
    await w.get('[data-testid="profile-age-mam"]').trigger('click');
    audio.mock!.speaker.say.mockImplementationOnce(() => new Promise(() => {}));
    await w.get('[data-testid="profile-next"]').trigger('click');
    expect(w.text()).toContain('Bước 1/3');
    await vi.advanceTimersByTimeAsync(1500);
    expect(w.text()).toContain('Bước 2/3');

    audio.mock!.speaker.say.mockImplementationOnce(() => new Promise(() => {}));
    await w.get('[data-testid="profile-back"]').trigger('click');
    w.unmount();
    await vi.advanceTimersByTimeAsync(1500);
    expect(onCancel).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
