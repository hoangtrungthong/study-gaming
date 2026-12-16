import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { computeStreak, phrases } from '@study/content';
import { useDatabase } from '../db';
import {
  createProfile,
  disposeProgress,
  flushProgress,
  initProgress,
  progress,
  updateActiveDoc,
} from '../progress/store';
import { setClock } from '../progress/clock';
import { memoryDb } from '../test/progress';
import { ageAnswers } from '../progress/ageAnswer';
import { settings } from '../settings';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: SettingsView } = await import('./SettingsView.vue');
/** Phần của bố mẹ đã mở qua cổng (UI-8); lớp bé luôn hiện. */
const PARENT = { props: { unlocked: true } };
const { default: ParentHoldButton } = await import('../components/ParentHoldButton.vue');
const { account } = await import('../account/session');

/** Trả lời đúng phép tính đang hiện ở cổng phụ huynh. */
async function passGate(w: VueWrapper) {
  const [, a, op, b] = /^(\d+) ([+×]) (\d+) = \?$/.exec(w.get('[data-testid="gate-question"]').text())!;
  const answer = op === '+' ? Number(a) + Number(b) : Number(a) * Number(b);
  await w.get('[data-testid="gate-answer"]').setValue(String(answer));
  await w.get('[data-testid="parent-gate"] form').trigger('submit');
  await flushPromises();
}

beforeEach(async () => {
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
  document.body.innerHTML = '';
});

describe('SettingsView — hồ sơ chưa trả lời tuổi (mvp-ads CC-7)', () => {
  it('không nút nhóm tuổi nào bật; chọn lại cả nhóm đang có phải qua cổng phụ huynh, xong thì đã trả lời', async () => {
    const id = await createProfile({ ageGroup: 'choi', avatar: 'dog' });
    ageAnswers.markUnanswered(id);
    const w = mount(SettingsView, { ...PARENT, attachTo: document.body });
    expect(w.get('[data-testid="age-choi"]').attributes('aria-pressed')).toBe('false');
    await w.get('[data-testid="age-choi"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(true);
    await passGate(w);
    expect(ageAnswers.isUnanswered(id)).toBe(false);
    expect(settings.ageGroup).toBe('choi');
    expect(w.get('[data-testid="age-choi"]').attributes('aria-pressed')).toBe('true');
    // Đã trả lời: bấm nhóm đang có thì không hỏi lại
    await w.get('[data-testid="age-choi"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
  });
});

describe('SettingsView — hồ sơ', () => {
  it('chưa có hồ sơ thì không hiện phần hồ sơ', () => {
    expect(mount(SettingsView, PARENT).find('[data-testid="settings-profile"]').exists()).toBe(false);
  });

  it('hiện hình và biệt danh (không có thì tên hình); nút sửa hồ sơ và xem lại phim mở đầu phát sự kiện', async () => {
    await createProfile({ ageGroup: 'mam', avatar: 'cat', nickname: 'Na' });
    const w = mount(SettingsView, PARENT);
    const box = w.get('[data-testid="settings-profile"]');
    expect(box.text()).toContain('🐱');
    expect(box.text()).toContain('Na');
    await w.get('[data-testid="edit-profile"]').trigger('click');
    await w.get('[data-testid="replay-intro"]').trigger('click');
    expect(w.emitted('editProfile')).toHaveLength(1);
    expect(w.emitted('intro')).toHaveLength(1);

    await createProfile({ ageGroup: 'cay', avatar: 'fox' });
    await w.vm.$nextTick();
    expect(w.get('[data-testid="settings-profile"]').text()).toContain('Cáo');
  });

  it('Xoá hồ sơ: qua cổng phụ huynh rồi xác nhận hai lần; huỷ ở bước nào cũng không xoá', async () => {
    const keep = await createProfile({ ageGroup: 'choi', avatar: 'dog' });
    const gone = await createProfile({ ageGroup: 'mam', avatar: 'cat', nickname: 'Na' });
    const w = mount(SettingsView, { ...PARENT, attachTo: document.body });
    const deleteButton = w.get('[data-testid="delete-profile"]');

    // Huỷ ở cổng: focus về nút Xoá
    await deleteButton.trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(true);
    await w.get('[data-testid="gate-cancel"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    expect(document.activeElement).toBe(deleteButton.element);

    // Qua cổng, huỷ ở xác nhận lần 1
    await deleteButton.trigger('click');
    await flushPromises();
    await passGate(w);
    expect(w.find('[data-testid="parent-gate"]').exists()).toBe(false);
    const confirm = w.get('[data-testid="delete-confirm-box"]');
    expect(confirm.text()).toContain('Xoá hồ sơ này?');
    expect(document.activeElement).toBe(confirm.element);
    await w.get('[data-testid="delete-cancel"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="delete-confirm-box"]').exists()).toBe(false);

    // Xác nhận hai lần thì xoá hồ sơ đang chơi
    await deleteButton.trigger('click');
    await flushPromises();
    await passGate(w);
    await w.get('[data-testid="delete-confirm"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-testid="delete-confirm-box"]').text()).toContain('Chắc chắn chưa?');
    expect(w.get('[data-testid="delete-confirm"]').text()).toBe('Xoá hẳn');
    expect(progress.profiles).toHaveLength(2);
    await w.get('[data-testid="delete-confirm"]').trigger('click');
    await flushPromises();
    expect(w.emitted('deleted')).toHaveLength(1);
    expect(progress.profiles.map((p) => p.id)).toEqual([keep]);
    expect(progress.profiles.some((p) => p.id === gone)).toBe(false);
    w.unmount();
  });
});

describe('SettingsView — tài khoản', () => {
  afterEach(() => {
    Object.assign(account, { status: 'guest', emailMasked: null, lastSyncAt: null, syncError: null });
  });

  it('khách: nút đăng nhập; đã đăng nhập: email che + lần đồng bộ; bấm mở màn Tài khoản', async () => {
    const w = mount(SettingsView, PARENT);
    const box = () => w.get('[data-testid="settings-account"]');
    expect(box().text()).toContain(phrases.buttonSignIn);
    await w.get('[data-testid="settings-open-account"]').trigger('click');
    Object.assign(account, { status: 'signedIn', emailMasked: 'a***@gmail.com' });
    await flushPromises();
    expect(box().text()).toContain('a***@gmail.com');
    expect(box().text()).toContain('Chưa đồng bộ');
    account.lastSyncAt = '2026-11-20T08:00:00Z';
    await flushPromises();
    expect(box().text()).toContain('Đã đồng bộ lúc');
    account.syncError = 'newer';
    await flushPromises();
    expect(box().text()).toContain(phrases.accountUpdateGame);
    account.syncError = 'too_large';
    await flushPromises();
    expect(box().text()).toContain(phrases.accountTooLarge);
    await w.get('[data-testid="settings-open-account"]').trigger('click');
    expect(w.emitted('account')).toHaveLength(2);
  });
});

describe('SettingsView — đổi nhóm tuổi và giờ chơi phụ huynh đặt (phase-2 §8.3)', () => {
  afterEach(() => {
    delete settings.playLimit;
    delete settings.playExtra;
  });

  it('giá trị không hợp nhóm mới về mặc định; null chỉ giữ khi đổi trong cùng loại nhóm; giá trị hợp thì giữ', async () => {
    await createProfile({ ageGroup: 'mam', avatar: 'dog' });
    const w = mount(SettingsView, { ...PARENT, attachTo: document.body });
    const changeAge = async (age: string) => {
      await w.get(`[data-testid="age-${age}"]`).trigger('click');
      await flushPromises();
      await passGate(w);
    };
    settings.playLimit = 10;
    settings.playExtra = 15;
    await changeAge('cay');
    expect(settings).not.toHaveProperty('playLimit');
    expect(settings.playExtra).toBe(15);
    expect(settings.rate).toBe(1);
    settings.playLimit = 45;
    await changeAge('choi');
    expect(settings.playLimit).toBe(45);
    settings.playLimit = null;
    await changeAge('cay');
    expect(settings.playLimit).toBeNull();
    await changeAge('mam');
    expect(settings).not.toHaveProperty('playLimit');
    expect(settings.rate).toBe(0.8);
  });
});

describe('SettingsView — bỏ quảng cáo (mvp-purchases CC-16)', () => {
  it('chưa mua: nút "Bỏ quảng cáo" mở màn mua; đã có quyền: lời cảm ơn', async () => {
    const { setStoreOwned, resetEntitlement } = await import('../billing/entitlement');
    const w = mount(SettingsView, PARENT);
    await w.get('[data-testid="settings-open-buy"]').trigger('click');
    expect(w.emitted('buy')).toHaveLength(1);
    await setStoreOwned({ productId: 'no_ads', purchaseToken: 't' });
    await flushPromises();
    expect(w.get('[data-testid="settings-ad-free-done"]').text()).toContain(phrases.buyThanks);
    resetEntitlement();
  });
});

describe('SettingsView — hai lớp (UI-8) và chuỗi ngày của Mầm (UI-9)', () => {
  afterEach(() => setClock(null));

  it('chưa mở: chỉ có âm thanh, giọng Anh / Mỹ và nút giữ; giữ đủ thì phát parent, mở thì focus đầu phần bố mẹ', async () => {
    await createProfile({ ageGroup: 'mam', avatar: 'fox', nickname: '' });
    settings.ageGroup = 'mam';
    const w = mount(SettingsView, { attachTo: document.body });
    expect(w.find('[data-testid="settings-sfx"]').exists()).toBe(true);
    expect(w.find('[data-testid="accent-us"]').exists()).toBe(true);
    for (const id of [
      'settings-parent',
      'open-parent-corner',
      'settings-profile',
      'age-mam',
      'settings-streak',
      'settings-ad-free',
      'settings-account',
      'open-credits',
    ]) {
      expect(w.find(`[data-testid="${id}"]`).exists(), id).toBe(false);
    }
    expect(w.find('#voice-en').exists()).toBe(false);
    w.getComponent(ParentHoldButton).vm.$emit('held');
    expect(w.emitted('parent')).toHaveLength(1);
    await w.setProps({ unlocked: true });
    await flushPromises();
    expect(document.activeElement).toBe(w.get('[data-testid="settings-parent"]').element);
    expect(w.find('[data-testid="settings-profile"]').exists()).toBe(true);
    // Góc phụ huynh nằm trong lớp sau cổng (phase-2 P2-Q29)
    await w.get('[data-testid="open-parent-corner"]').trigger('click');
    expect(w.emitted('corner')).toHaveLength(1);
    await w.setProps({ unlocked: false });
    expect(w.find('[data-testid="parent-hold"]').exists()).toBe(true);
  });

  it('Mầm: phần của bố mẹ hiện chuỗi hiện tại, kỷ lục và vé nghỉ; nhóm khác thì không', async () => {
    setClock(() => new Date(2026, 10, 19, 9, 0));
    await createProfile({ ageGroup: 'mam', avatar: 'fox', nickname: '' });
    settings.ageGroup = 'mam';
    const days = ['2026-11-10', '2026-11-17', '2026-11-18', '2026-11-19'];
    await updateActiveDoc((doc) => ({ ...doc, activeDays: days }));
    const want = computeStreak(days, '2026-11-19');
    const w = mount(SettingsView, PARENT);
    expect(w.get('[data-testid="settings-streak-current"]').text()).toBe(`${want.current} ngày`);
    expect(w.get('[data-testid="settings-streak-best"]').text()).toBe(`${want.best} ngày`);
    expect(w.get('[data-testid="settings-streak-tickets"]').text()).toBe(String(want.tickets));
    expect(want.current).toBeGreaterThanOrEqual(3);
    settings.ageGroup = 'choi';
    await flushPromises();
    expect(w.find('[data-testid="settings-streak"]').exists()).toBe(false);
  });
});

describe('SettingsView — mục tiêu ngày (engagement EN-Q4)', () => {
  afterEach(() => {
    delete settings.dailyGoal;
  });

  it('Chồi / Cây tự chọn mục tiêu ở lớp bé; mặc định sáng nút 40', async () => {
    await createProfile({ ageGroup: 'cay', avatar: 'owl', nickname: '' });
    settings.ageGroup = 'cay';
    const w = mount(SettingsView);
    expect(w.get('[data-testid="goal-40"]').attributes('aria-pressed')).toBe('true');
    await w.get('[data-testid="goal-100"]').trigger('click');
    expect(settings.dailyGoal).toBe(100);
    expect(w.get('[data-testid="goal-100"]').attributes('aria-pressed')).toBe('true');
    expect(w.get('[data-testid="goal-40"]').attributes('aria-pressed')).toBe('false');
    // Chọn lại 40 (mặc định) thì bỏ trường, Góc phụ huynh hiện "Mặc định"
    await w.get('[data-testid="goal-40"]').trigger('click');
    expect(settings).not.toHaveProperty('dailyGoal');
    expect(w.get('[data-testid="goal-40"]').attributes('aria-pressed')).toBe('true');
  });

  it('Hạt / Mầm không thấy ô chọn (bố mẹ đổi trong Góc phụ huynh)', async () => {
    await createProfile({ ageGroup: 'mam', avatar: 'fox', nickname: '' });
    for (const age of ['mam', 'hat'] as const) {
      settings.ageGroup = age;
      const w = mount(SettingsView);
      expect(w.find('[data-testid="settings-goal"]').exists(), age).toBe(false);
    }
  });
});
