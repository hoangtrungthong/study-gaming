import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { emptyCounters, phrases, type SrsCard } from '@study/content';
import { useDatabase } from '../db';
import { setClock } from '../progress/clock';
import {
  activeDoc,
  createProfile,
  disposeProgress,
  flushProgress,
  initProgress,
  progress,
  updateActiveDoc,
} from '../progress/store';
import { addPlayMinute } from '../progress/playTime';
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

const { default: ParentCornerView } = await import('./ParentCornerView.vue');
const { setStoreOwned, resetEntitlement } = await import('../billing/entitlement');

const TODAY = new Date(2026, 11, 12, 9, 0);
const card = (lapses: number): SrsCard => ({
  due: '2026-12-12',
  ivl: 1,
  ease: 250,
  lapses,
  updatedAt: 'x',
  updatedBy: 'a',
});

beforeEach(async () => {
  setClock(() => TODAY);
  audio.mock!.said.length = 0;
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
  Object.assign(settings, defaultSettings());
  delete settings.playLimit;
  delete settings.playExtra;
  delete settings.dailyGoal;
  delete settings.energyOn;
  setClock(null);
});

describe('ParentCornerView — mục tiêu ngày, Đèn Năng Lượng (engagement EN-Q4, EN-Q8)', () => {
  it('chọn mục tiêu ghi vào cài đặt, mặc định thì bỏ trường; hiện Hạt Sáng hôm nay', async () => {
    await createProfile({ ageGroup: 'choi', avatar: 'cat' });
    await updateActiveDoc((doc) => ({
      ...doc,
      byDevice: { x: { ...emptyCounters(), xp: { '2026-12-12': 23 } } },
    }));
    const w = mount(ParentCornerView);
    expect(w.get('[data-testid="parent-xp-today"]').text()).toBe('23');
    const goal = w.get('[data-testid="parent-goal-select"]');
    expect(goal.findAll('option').map((o) => o.text())).toEqual([
      'Mặc định (40 Hạt Sáng)',
      '20 Hạt Sáng',
      '40 Hạt Sáng',
      '60 Hạt Sáng',
      '100 Hạt Sáng',
    ]);
    expect((goal.element as HTMLSelectElement).value).toBe('default');
    await goal.setValue('60');
    expect(settings.dailyGoal).toBe(60);
    await goal.setValue('default');
    expect(settings).not.toHaveProperty('dailyGoal');
    // Chỉ Cây có công tắc đèn
    expect(w.find('[data-testid="parent-energy"]').exists()).toBe(false);
  });

  it('Cây: công tắc đèn bật mặc định; tắt thì ghi false, bật lại thì bỏ trường', async () => {
    await createProfile({ ageGroup: 'cay', avatar: 'owl' });
    const w = mount(ParentCornerView);
    const box = w.get('[data-testid="parent-energy"]');
    expect((box.element as HTMLInputElement).checked).toBe(true);
    await box.setValue(false);
    expect(settings.energyOn).toBe(false);
    await box.setValue(true);
    expect(settings).not.toHaveProperty('energyOn');
  });

  it('chưa có hồ sơ: Hạt Sáng hôm nay là 0', () => {
    const w = mount(ParentCornerView);
    expect(w.get('[data-testid="parent-xp-today"]').text()).toBe('0');
  });
});

describe('ParentCornerView (phase-2 design §8)', () => {
  it('có thẻ "Nội dung mới" (gói nội dung tải về, CP-Q12) sau cổng phụ huynh', () => {
    const w = mount(ParentCornerView);
    expect(w.find('[data-testid="parent-packs"]').exists()).toBe(true);
  });

  it('chưa có hồ sơ: báo cáo trống, các thẻ khác vẫn có', () => {
    const w = mount(ParentCornerView);
    expect(w.find('[data-testid="parent-report-empty"]').exists()).toBe(true);
    for (const id of ['parent-time', 'parent-profile', 'parent-ad-free']) {
      expect(w.find(`[data-testid="${id}"]`).exists(), id).toBe(true);
    }
  });

  it('báo cáo của hồ sơ đang chơi: phút 7 ngày, 30 ngày, chuỗi, từ vựng, sao, Luyện gõ, từ hay sai có nút nghe', async () => {
    await createProfile({ ageGroup: 'choi', avatar: 'fox', nickname: 'Bin' });
    await updateActiveDoc((doc) => {
      let next = addPlayMinute(doc, progress.deviceId, '2026-12-12');
      next = addPlayMinute(next, progress.deviceId, '2026-12-12');
      next = addPlayMinute(next, progress.deviceId, '2026-12-10');
      return {
        ...next,
        activeDays: ['2026-12-11', '2026-12-12'],
        levels: {
          'en-r1-l1': { bestStars: 3, firstDoneAt: 'x' },
          'typing-l1': { bestStars: 2, firstDoneAt: 'x' },
        },
        srs: { 'en-cat': card(2), 'en-apple': card(1), 'en-da-xoa': card(5) },
        typingBest: { wpm: 21, accuracy: 0.876, at: 'x' },
      };
    });
    const w = mount(ParentCornerView);
    const bars = w.findAll('[data-testid="parent-week"] li');
    expect(bars.map((b) => b.attributes('aria-label'))).toEqual([
      '06/12: 0 phút',
      '07/12: 0 phút',
      '08/12: 0 phút',
      '09/12: 0 phút',
      '10/12: 1 phút',
      '11/12: 0 phút',
      '12/12: 2 phút',
    ]);
    expect(bars[6]!.get('.bar-fill').attributes('style')).toContain('height: 100%');
    expect(w.get('[data-testid="parent-minutes30"]').text()).toBe('3 phút, 2 ngày học');
    expect(w.get('[data-testid="parent-streak"]').text()).toContain('2 ngày');
    expect(w.get('[data-testid="parent-srs"]').text()).toContain('2 đang học');
    expect(w.get('[data-testid="parent-stars"]').text()).toContain('★ 3');
    expect(w.get('[data-testid="parent-typing"]').text()).toContain('1 / 18 bài');
    expect(w.get('[data-testid="parent-typing"]').text()).toContain('kỷ lục 21 từ / phút (88% đúng)');
    expect(w.find('[data-testid="parent-letters"]').exists()).toBe(false);
    expect(w.get('[data-testid="parent-today"]').text()).toBe('2');
    // Từ của mục đã xoá không hiện; thứ tự theo số lần quên
    const hard = w.findAll('[data-testid="parent-hardest"] li');
    expect(hard.map((h) => h.text())).toEqual([expect.stringContaining('cat'), expect.stringContaining('apple')]);
    expect(hard[0]!.text()).toContain('con mèo');
    await w.get('[data-testid="parent-listen-en-cat"]').trigger('click');
    expect(audio.mock!.said.at(-1)![0]).toMatchObject({ lang: 'en', text: 'cat' });
    expect(w.get('[data-testid="parent-profile"]').text()).toContain('Bin');
  });

  it('Hạt: số chữ đã học, không có dòng Luyện gõ; không có từ hay sai thì không có danh sách', async () => {
    await createProfile({ ageGroup: 'hat', avatar: 'cat' });
    await updateActiveDoc((doc) => ({ ...doc, levels: { 'en-r1-abc1': { bestStars: 2, firstDoneAt: 'x' } } }));
    const w = mount(ParentCornerView);
    expect(w.get('[data-testid="parent-letters"]').text()).toBe('2 chữ đã học');
    expect(w.find('[data-testid="parent-suggest-mam"]').exists()).toBe(false);
    expect(w.find('[data-testid="parent-typing"]').exists()).toBe(false);
    expect(w.find('[data-testid="parent-hardest"]').exists()).toBe(false);
  });

  it('thời gian chơi Mầm: chọn phút mỗi ngày, không giới hạn, phút mở thêm; mặc định thì bỏ trường và lưu vào gói', async () => {
    await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    const w = mount(ParentCornerView);
    const limit = w.get('[data-testid="parent-limit"]');
    expect(limit.findAll('option').map((o) => o.text())).toEqual([
      'Mặc định (20 phút)',
      '10 phút',
      '15 phút',
      '20 phút',
      '30 phút',
      '45 phút',
      '60 phút',
      'Không giới hạn',
    ]);
    expect(w.text()).toContain('cần bố mẹ qua cổng');
    await limit.setValue('10');
    expect(settings.playLimit).toBe(10);
    await limit.setValue('off');
    expect(settings.playLimit).toBeNull();
    expect((limit.element as HTMLSelectElement).value).toBe('off');
    await limit.setValue('default');
    expect(settings).not.toHaveProperty('playLimit');

    const extra = w.get('[data-testid="parent-extra"]');
    expect(extra.findAll('option').map((o) => o.text())).toEqual([
      'Mặc định (20 phút)',
      '10 phút',
      '15 phút',
      '20 phút',
    ]);
    await extra.setValue('15');
    expect(settings.playExtra).toBe(15);
    await limit.setValue('30');
    await flushProgress();
    expect(activeDoc.value!.settings).toMatchObject({ playLimit: 30, playExtra: 15 });
    await extra.setValue('default');
    expect(settings).not.toHaveProperty('playExtra');
  });

  it('Chồi có "Tắt nhắc nghỉ"; Cây mặc định không nhắc, bật được 45 / 60 / 90; nhóm lớn không có phút mở thêm', async () => {
    await createProfile({ ageGroup: 'choi', avatar: 'fox' });
    const w = mount(ParentCornerView);
    expect(w.text()).toContain('Tomo nhắc bé nghỉ');
    expect(w.findAll('[data-testid="parent-limit"] option').at(-1)!.text()).toBe('Tắt nhắc nghỉ');
    expect(w.find('[data-testid="parent-extra"]').exists()).toBe(false);
    settings.ageGroup = 'cay';
    await flushPromises();
    expect(w.findAll('[data-testid="parent-limit"] option').map((o) => o.text())).toEqual([
      'Mặc định (không nhắc)',
      '45 phút',
      '60 phút',
      '90 phút',
    ]);
    // `null` của Cây (tắt nhắc, đổi từ Chồi) cũng là mặc định của Cây
    settings.playLimit = null;
    await flushPromises();
    expect((w.get('[data-testid="parent-limit"]').element as HTMLSelectElement).value).toBe('default');
  });

  it('nút quay lại, Tài khoản, Bỏ quảng cáo phát sự kiện; đã mua thì lời cảm ơn', async () => {
    const w = mount(ParentCornerView);
    await w.get('[data-testid="parent-corner-back"]').trigger('click');
    await w.get('[data-testid="parent-account"]').trigger('click');
    await w.get('[data-testid="parent-open-buy"]').trigger('click');
    expect(w.emitted('back')).toHaveLength(1);
    expect(w.emitted('account')).toHaveLength(1);
    expect(w.emitted('buy')).toHaveLength(1);
    await setStoreOwned({ productId: 'no_ads', purchaseToken: 't' });
    await flushPromises();
    expect(w.get('[data-testid="parent-ad-free-done"]').text()).toContain(phrases.buyThanks);
    resetEntitlement();
  });
});
