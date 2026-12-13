import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { phrases } from '@study/content';
import { useDatabase } from '../db';
import { createProfile, disposeProgress, flushProgress, initProgress, progress } from '../progress/store';
import { defaultSettings, settings } from '../settings';
import { memoryDb } from '../test/progress';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: ProfilePickerView } = await import('./ProfilePickerView.vue');
const { default: ParentGate } = await import('../components/ParentGate.vue');

beforeEach(async () => {
  audio.mock!.said.length = 0;
  audio.mock!.speaker.say.mockClear();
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
  Object.assign(settings, defaultSettings());
  await flushProgress();
  disposeProgress();
  useDatabase(null);
});

describe('ProfilePickerView', () => {
  it('hiện hình to, biệt danh (không có thì tên hình), nhóm tuổi, nút Thêm hồ sơ; Tomo đọc hướng dẫn', async () => {
    const na = await createProfile({ ageGroup: 'mam', avatar: 'cat', nickname: 'Na' });
    const other = await createProfile({ ageGroup: 'choi', avatar: 'fox' });
    const w = mount(ProfilePickerView);
    expect(audio.mock!.said[0]).toEqual([{ lang: 'vi', text: phrases.profileWho }]);
    const first = w.get(`[data-testid="profile-${na}"]`);
    expect(first.text()).toContain('🐱');
    expect(first.text()).toContain('Na');
    expect(first.attributes('aria-label')).toBe('Na, nhóm Mầm');
    expect(w.get(`[data-testid="profile-${other}"]`).text()).toContain(phrases.profileAvatarFox);
    // Hồ sơ vừa tạo là hồ sơ đang chơi
    expect(w.get(`[data-testid="profile-${other}"]`).attributes('aria-current')).toBe('true');
    expect(first.attributes('aria-current')).toBeUndefined();
    expect(w.find('[data-testid="profile-add"]').exists()).toBe(true);
    expect(w.find('[data-testid="picker-back"]').exists()).toBe(false);

    await w.get('[data-testid="picker-hear"]').trigger('click');
    expect(audio.mock!.said).toHaveLength(2);
  });

  it('Mầm chạm hình thì đọc biệt danh chỉ bằng giọng trên máy (CC-3), chọn hồ sơ rồi phát pick', async () => {
    const na = await createProfile({ ageGroup: 'mam', avatar: 'cat', nickname: 'Na' });
    await createProfile({ ageGroup: 'choi', avatar: 'fox' });
    const w = mount(ProfilePickerView);
    await w.get(`[data-testid="profile-${na}"]`).trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: 'Na' }]);
    expect(audio.mock!.speaker.say).toHaveBeenLastCalledWith([{ lang: 'vi', text: 'Na' }], undefined, 1, {
      localOnly: true,
    });
    expect(progress.activeProfileId).toBe(na);
    expect(w.emitted('pick')).toEqual([[na]]);
  });

  it('Mầm: đọc xong tên hồ sơ mới phát pick (lời mở màn sau không cắt tên); bấm thêm thì bỏ qua; tối đa 1,5 giây', async () => {
    vi.useFakeTimers();
    try {
      const na = await createProfile({ ageGroup: 'mam', avatar: 'cat', nickname: 'Na' });
      const bin = await createProfile({ ageGroup: 'choi', avatar: 'fox' });
      let finish!: () => void;
      const w = mount(ProfilePickerView);
      audio.mock!.speaker.say.mockImplementationOnce(async () => {
        audio.mock!.speaker.turn++;
        await new Promise<void>((resolve) => (finish = resolve));
      });
      await w.get(`[data-testid="profile-${na}"]`).trigger('click');
      // Đang đọc: chọn hồ sơ rồi (thấy ngay) nhưng chưa sang màn; bấm hồ sơ khác cũng bỏ qua
      expect(progress.activeProfileId).toBe(na);
      await w.get(`[data-testid="profile-${bin}"]`).trigger('click');
      await vi.advanceTimersByTimeAsync(1000);
      expect(w.emitted('pick')).toBeUndefined();
      finish();
      await vi.advanceTimersByTimeAsync(0);
      expect(w.emitted('pick')).toEqual([[na]]);
      expect(progress.activeProfileId).toBe(na);

      // Giọng treo: sau 1,5 giây vẫn sang màn
      audio.mock!.speaker.say.mockImplementationOnce(() => new Promise<void>(() => {}));
      await w.get(`[data-testid="profile-${na}"]`).trigger('click');
      await vi.advanceTimersByTimeAsync(1499);
      expect(w.emitted('pick')).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(w.emitted('pick')).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('Mầm: đang đọc tên mà bấm nút biết nói khác (🤖) hoặc gỡ màn thì không phát pick', async () => {
    vi.useFakeTimers();
    try {
      const na = await createProfile({ ageGroup: 'mam', avatar: 'cat' });
      await createProfile({ ageGroup: 'choi', avatar: 'fox' });
      const hang = async () => {
        audio.mock!.speaker.turn++;
        await new Promise<void>(() => {});
      };
      const w = mount(ProfilePickerView);
      audio.mock!.speaker.say.mockImplementationOnce(hang);
      await w.get(`[data-testid="profile-${na}"]`).trigger('click');
      await w.get('[data-testid="picker-hear"]').trigger('click');
      await vi.advanceTimersByTimeAsync(1500);
      expect(w.emitted('pick')).toBeUndefined();

      audio.mock!.speaker.say.mockImplementationOnce(hang);
      await w.get(`[data-testid="profile-${na}"]`).trigger('click');
      w.unmount();
      await vi.advanceTimersByTimeAsync(1500);
      expect(w.emitted('pick')).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('hồ sơ Chồi / Cây thì không đọc tên, chỉ dừng lời hướng dẫn; Mầm không có biệt danh nghe tên hình', async () => {
    const mam = await createProfile({ ageGroup: 'mam', avatar: 'dog' });
    const choi = await createProfile({ ageGroup: 'choi', avatar: 'fox', nickname: 'Bin' });
    const w = mount(ProfilePickerView);
    await w.get(`[data-testid="profile-${choi}"]`).trigger('click');
    await w.get(`[data-testid="profile-${mam}"]`).trigger('click');
    await flushPromises();
    expect(audio.mock!.said).toHaveLength(2);
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.profileAvatarDog }]);
    expect(audio.mock!.speaker.say).toHaveBeenCalledTimes(2);
    expect(audio.mock!.speaker.stop).toHaveBeenCalledTimes(1);
    expect(w.emitted('pick')).toEqual([[choi], [mam]]);
  });

  it('rời hồ sơ trẻ nhỏ sang Chồi / Cây phải qua cổng phụ huynh; Thôi thì ở lại (P2-Q33)', async () => {
    const choi = await createProfile({ ageGroup: 'choi', avatar: 'fox' });
    const cay = await createProfile({ ageGroup: 'cay', avatar: 'panda' });
    const mam = await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    const w = mount(ProfilePickerView);
    expect(w.findComponent(ParentGate).exists()).toBe(false);

    await w.get(`[data-testid="profile-${choi}"]`).trigger('click');
    await flushPromises();
    expect(w.findComponent(ParentGate).exists()).toBe(true);
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
    expect(progress.activeProfileId).toBe(mam);
    w.findComponent(ParentGate).vm.$emit('cancel');
    await flushPromises();
    expect(w.findComponent(ParentGate).exists()).toBe(false);
    expect(progress.activeProfileId).toBe(mam);
    expect(w.emitted('pick')).toBeUndefined();

    await w.get(`[data-testid="profile-${cay}"]`).trigger('click');
    await flushPromises();
    // Cổng đang mở: chạm hồ sơ khác (bàn phím tới được) không đổi gì
    await w.get(`[data-testid="profile-${choi}"]`).trigger('click');
    await w.get(`[data-testid="profile-${mam}"]`).trigger('click');
    await flushPromises();
    expect(w.emitted('pick')).toBeUndefined();
    w.findComponent(ParentGate).vm.$emit('pass');
    await flushPromises();
    expect(w.findComponent(ParentGate).exists()).toBe(false);
    expect(progress.activeProfileId).toBe(cay);
    expect(w.emitted('pick')).toEqual([[cay]]);
  });

  it('không cần cổng: từ nhóm lớn sang trẻ nhỏ, giữa hai hồ sơ trẻ nhỏ, chọn lại chính mình', async () => {
    const hat = await createProfile({ ageGroup: 'hat', avatar: 'dog' });
    const mam = await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    await createProfile({ ageGroup: 'choi', avatar: 'fox' });
    const w = mount(ProfilePickerView);
    for (const id of [hat, mam, mam]) {
      await w.get(`[data-testid="profile-${id}"]`).trigger('click');
      await flushPromises();
      expect(w.findComponent(ParentGate).exists()).toBe(false);
      expect(progress.activeProfileId).toBe(id);
    }
    expect(w.emitted('pick')).toEqual([[hat], [mam], [mam]]);
  });

  it('đủ 4 hồ sơ thì ẩn nút Thêm hồ sơ; nút Thêm và Quay lại dừng đọc rồi phát sự kiện', async () => {
    await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    settings.ageGroup = 'choi';
    const w = mount(ProfilePickerView, { props: { showBack: true } });
    await w.get('[data-testid="profile-add"]').trigger('click');
    await w.get('[data-testid="picker-back"]').trigger('click');
    expect(w.emitted('add')).toHaveLength(1);
    expect(w.emitted('back')).toHaveLength(1);
    expect(audio.mock!.speaker.stop).toHaveBeenCalledTimes(2);

    for (let i = 0; i < 3; i++) await createProfile({ ageGroup: 'cay', avatar: 'panda' });
    await w.vm.$nextTick();
    expect(w.findAll('.profile:not(.add)')).toHaveLength(4);
    expect(w.find('[data-testid="profile-add"]').exists()).toBe(false);
  });

  it('Mầm: nút Thêm hồ sơ / Quay lại đọc tên nút rồi mới rời màn; bấm hai lần chỉ rời một lần', async () => {
    await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    settings.ageGroup = 'mam';
    const w = mount(ProfilePickerView, { props: { showBack: true } });
    const add = w.get('[data-testid="profile-add"]');
    void add.trigger('click');
    await add.trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.buttonAddProfile }]);
    expect(w.emitted('add')).toHaveLength(1);
    await w.get('[data-testid="picker-back"]').trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.buttonBack }]);
    expect(w.emitted('back')).toHaveLength(1);
    expect(w.get('[data-testid="picker-back"]').text()).toBe('← Quay lại');
  });

  it('Mầm: giọng không đọc xong thì sau 1,5 giây vẫn rời màn; gỡ màn khi đang đọc thì không phát', async () => {
    vi.useFakeTimers();
    settings.ageGroup = 'mam';
    const hang = () => new Promise<void>(() => {});
    // Lời hướng dẫn khi mở + hai lần bấm nút
    audio.mock!.speaker.say.mockImplementationOnce(hang).mockImplementationOnce(hang).mockImplementationOnce(hang);
    const onBack = vi.fn();
    const w = mount(ProfilePickerView, { props: { showBack: true }, attrs: { onBack } });
    await w.get('[data-testid="profile-add"]').trigger('click');
    await vi.advanceTimersByTimeAsync(1500);
    expect(w.emitted('add')).toHaveLength(1);
    await w.get('[data-testid="picker-back"]').trigger('click');
    w.unmount();
    await vi.advanceTimersByTimeAsync(1500);
    expect(onBack).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
