import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { gameNamesVi, phrases, regionDecor } from '@study/content';
import { defaultSettings, settings } from '../settings';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: DecorRewardView } = await import('./DecorRewardView.vue');
const { adService } = await import('../ads/adService');
const { currentAdScreen, resetAdActivity } = await import('../ads/activity');

const [region, , bonus] = regionDecor('en-r1');
const vi_ = (text: string) => ({ lang: 'vi', text });

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  audio.mock!.speaker.speaking.value = false;
  resetAdActivity();
});

describe('DecorRewardView (phase-2 design §7.2)', () => {
  it('đọc lời nhận đồ và tên đồ; hình có tên; "Bày ngay" mở ô của đồ đầu; "Để sau"; không có màn trùm thì không mời', async () => {
    const w = mount(DecorRewardView, { props: { items: [region!, bonus!], bossLevelId: null } });
    expect(audio.mock!.said[0]).toEqual([vi_(phrases.decorRewardNew), vi_('Mỏ neo'), vi_('Vỏ sò')]);
    expect(w.get('[data-testid="decor-reward-en-r1-region"] img').attributes('alt')).toBe('Mỏ neo');
    expect(w.get('[data-testid="decor-reward-en-r1-bonus"]').text()).toContain('Vỏ sò');
    expect(w.find('[data-testid="decor-reward-boss"]').exists()).toBe(false);
    await w.get('[data-testid="decor-reward-place"]').trigger('click');
    await w.get('[data-testid="decor-reward-later"]').trigger('click');
    expect(w.emitted('place')).toEqual([['wall-left']]);
    expect(w.emitted('done')).toHaveLength(1);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('vùng có màn trùm chưa thắng: Tomo mời, nút Màn Trùm phát mã màn', async () => {
    const w = mount(DecorRewardView, { props: { items: [region!], bossLevelId: 'en-r1-l7' } });
    expect(audio.mock!.said[0]).toEqual([vi_(phrases.decorRewardNew), vi_('Mỏ neo'), vi_(phrases.decorRewardBoss)]);
    expect(w.get('[data-testid="decor-reward-boss"]').text()).toContain(gameNamesVi.boss);
    await w.get('[data-testid="decor-reward-boss"]').trigger('click');
    expect(w.emitted('boss')).toEqual([['en-r1-l7']]);
    w.unmount();
  });

  it('Mầm nghe tên nút rồi mới đi; bấm lại trong lúc đọc thì bỏ qua; rời màn khi đang đọc thì thôi', async () => {
    settings.ageGroup = 'mam';
    const w = mount(DecorRewardView, { props: { items: [region!], bossLevelId: 'en-r1-l7' } });
    expect(w.find('.name').exists()).toBe(false);
    await w.get('[data-testid="decor-reward-place"]').trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.decorRewardPlace)]);
    await w.get('[data-testid="decor-reward-boss"]').trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([vi_(gameNamesVi.boss)]);
    expect(w.emitted('place')).toEqual([['wall-left']]);
    expect(w.emitted('boss')).toEqual([['en-r1-l7']]);

    vi.useFakeTimers();
    audio.mock!.speaker.say.mockImplementationOnce(() => new Promise<void>(() => {}));
    await w.get('[data-testid="decor-reward-later"]').trigger('click');
    await w.get('[data-testid="decor-reward-later"]').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([vi_(gameNamesVi.boss)]);
    w.unmount();
    await vi.advanceTimersByTimeAsync(1500);
    expect(w.emitted('done')).toBeUndefined();
  });

  describe('lời mời nhân đôi (việc 19.3)', () => {
    const mountOffer = () =>
      mount(DecorRewardView, { props: { items: [region!], bossLevelId: null, bonusOffer: [bonus!] } });

    it('đọc xong lời nhận đồ mới mời (doubleDecor, màn region-reward, mã vùng); nhận được thì báo đồ và đọc', async () => {
      const offer = vi.spyOn(adService, 'rewardOffer').mockReturnValue('watch');
      let finish!: (r: 'granted') => void;
      const show = vi.spyOn(adService, 'showRewarded').mockReturnValue(new Promise((r) => (finish = r)));
      audio.mock!.speaker.speaking.value = true;
      const w = mountOffer();
      await flushPromises();
      expect(w.find('[data-testid="reward-offer"]').exists()).toBe(false);
      audio.mock!.speaker.speaking.value = false;
      await flushPromises();
      expect(offer).toHaveBeenCalledWith('doubleDecor', 'region-reward', 'en-r1');
      expect(currentAdScreen()).toBe('region-reward');
      expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.adOfferDecor)]);
      await w.get('[data-testid="reward-watch"]').trigger('click');
      // Đồ đã ghi trong lúc xem: `App.vue` thôi mời trước khi lời mời báo `granted`; màn vẫn báo đúng đồ đã mời
      await w.setProps({ bonusOffer: [] });
      finish('granted');
      await flushPromises();
      expect(show).toHaveBeenCalledWith('doubleDecor', 'region-reward', 'en-r1');
      expect(w.emitted('doubled')).toEqual([[[bonus]]]);
      expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.adRewardDecor), vi_('Vỏ sò')]);
      expect(w.find('[data-testid="reward-offer"]').exists()).toBe(false);
    });

    it('người đã mua thấy "Nhận ngay"; "Thôi" thì ẩn, các nút vẫn còn', async () => {
      vi.spyOn(adService, 'rewardOffer').mockReturnValue('free');
      const w = mountOffer();
      await flushPromises();
      expect(w.get('[data-testid="reward-free"]').text()).toContain('+1 🎁');
      expect(audio.mock!.said.at(-1)).toEqual([vi_(phrases.adOfferDecorFree)]);
      await w.get('[data-testid="reward-decline"]').trigger('click');
      expect(w.find('[data-testid="reward-offer"]').exists()).toBe(false);
      expect(w.emitted('doubled')).toBeUndefined();
      expect(w.find('[data-testid="decor-reward-place"]').exists()).toBe(true);
    });

    it('không có đồ thưởng để mời, hoặc bộ luật không cho (mặc định: tắt quảng cáo) thì không có lời mời', async () => {
      const offer = vi.spyOn(adService, 'rewardOffer');
      const none = mount(DecorRewardView, { props: { items: [region!], bossLevelId: null } });
      await flushPromises();
      expect(offer).not.toHaveBeenCalled();
      none.unmount();
      const w = mountOffer();
      await flushPromises();
      expect(offer).toHaveReturnedWith('none');
      expect(w.find('[data-testid="reward-offer"]').exists()).toBe(false);
    });
  });
});
