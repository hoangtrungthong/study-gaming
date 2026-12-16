import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { phrases } from '@study/content';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const fake = vi.hoisted(() => ({
  account: null as unknown as Record<string, unknown> & { deletedElsewhere: string[] },
  progress: null as unknown as { profiles: { id: string; ageGroup: string }[]; activeProfileId: string | null },
  signInWithGoogle: null as unknown as ReturnType<typeof import('vitest').vi.fn>,
  googleCallback: null as null | ((idToken: string) => void),
  nativeToken: 'native-token' as string | null,
}));

vi.mock('../account/session', async () => {
  const { reactive: r } = await import('vue');
  const { vi: v } = await import('vitest');
  fake.account = r({
    status: 'guest',
    userId: null,
    emailMasked: null,
    lastSyncAt: null,
    syncError: null,
    syncing: false,
    deletedElsewhere: [] as string[],
    consentVersion: null,
  });
  fake.signInWithGoogle = v.fn();
  return {
    account: fake.account,
    signInWithGoogle: fake.signInWithGoogle,
    startEmail: v.fn(),
    verifyEmail: v.fn(),
    signOut: v.fn(async () => {}),
    deleteAccount: v.fn(),
    clearLocalProfiles: v.fn(async () => {}),
  };
});
vi.mock('../account/sync', async () => {
  const { vi: v } = await import('vitest');
  return { syncNow: v.fn(async () => {}), resolveDeletedElsewhere: v.fn(async () => {}) };
});
vi.mock('../account/googleWeb', async () => {
  const { vi: v } = await import('vitest');
  return {
    renderGoogleButton: v.fn(async (_el: HTMLElement, _id: string, cb: (t: string) => void) => {
      fake.googleCallback = cb;
    }),
  };
});
vi.mock('../account/googleNative', async () => {
  const { vi: v } = await import('vitest');
  return { googleNative: v.fn(() => ({ signIn: async () => fake.nativeToken })) };
});
vi.mock('../progress/store', async () => {
  const { reactive: r } = await import('vue');
  fake.progress = r({ profiles: [], activeProfileId: null });
  return { progress: fake.progress };
});

vi.stubEnv('VITE_GOOGLE_WEB_CLIENT_ID', 'web-client');
const session = await import('../account/session');
const sync = await import('../account/sync');
const googleWeb = await import('../account/googleWeb');
const { settings } = await import('../settings');
const { default: AccountView } = await import('./AccountView.vue');

const m = <T extends (...args: never[]) => unknown>(fn: T) => vi.mocked(fn);
const $ = (w: VueWrapper, id: string) => w.find(`[data-testid="${id}"]`);
const message = (w: VueWrapper) =>
  $(w, 'account-message')
    .text()
    .replace(/^🤖\s*/u, '');

async function passGate(w: VueWrapper) {
  const [, a, op, b] = /^(\d+) ([+×]) (\d+) = \?$/.exec($(w, 'gate-question').text())!;
  const answer = op === '+' ? Number(a) + Number(b) : Number(a) * Number(b);
  await $(w, 'gate-answer').setValue(String(answer));
  await w.get('[data-testid="parent-gate"] form').trigger('submit');
  await flushPromises();
}

const online = (on: boolean) => Object.defineProperty(navigator, 'onLine', { value: on, configurable: true });
const native = (on: boolean) => vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(on);

function signedIn(extra: Record<string, unknown> = {}) {
  Object.assign(fake.account, { status: 'signedIn', userId: 'u1', emailMasked: 'a***@gmail.com', ...extra });
}

async function mountView() {
  const w = mount(AccountView, { attachTo: document.body });
  await flushPromises();
  return w;
}

/** Đi tới bước nhập mã: email → gửi mã. */
async function toCode(w: VueWrapper) {
  m(session.startEmail).mockResolvedValueOnce({ ok: true, challengeId: 'c1', resendAfterSeconds: 60 });
  await $(w, 'account-email').trigger('click');
  await flushPromises();
  await $(w, 'account-email-input').setValue('an@gmail.com');
  await w.get('form').trigger('submit');
  await flushPromises();
}

beforeEach(() => {
  audio.mock!.said.length = 0;
  online(true);
  settings.ageGroup = 'cay';
  fake.nativeToken = 'native-token';
  fake.googleCallback = null;
  Object.assign(fake.progress, { profiles: [], activeProfileId: null });
  Object.assign(fake.account, {
    status: 'guest',
    userId: null,
    emailMasked: null,
    lastSyncAt: null,
    syncError: null,
    syncing: false,
    deletedElsewhere: [],
    consentVersion: null,
  });
});

afterEach(() => {
  vi.clearAllMocks();
  for (const fn of [session.signInWithGoogle, session.startEmail, session.verifyEmail, session.deleteAccount])
    m(fn).mockReset();
  native(false);
  document.body.innerHTML = '';
});

describe('AccountView — đăng nhập', () => {
  it('khách: Tomo đọc lời giới thiệu, hiện nút Google (web) và email, link chính sách', async () => {
    const w = await mountView();
    expect(message(w)).toBe(phrases.accountIntro);
    expect(audio.mock!.said[0]![0]!.text).toBe(phrases.accountIntro);
    expect(googleWeb.renderGoogleButton).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      'web-client',
      expect.any(Function),
    );
    expect($(w, 'account-privacy').attributes('href')).toBe('/privacy.html');
    // Lời giới thiệu chỉ hiện một lần (ở lời Tomo), không lặp trong thẻ
    expect(w.text().split(phrases.accountIntro)).toHaveLength(2);
    await $(w, 'account-back').trigger('click');
    expect(w.emitted('done')).toHaveLength(1);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('mất mạng: nút khoá, Tomo báo cần mạng; có mạng lại thì mở', async () => {
    online(false);
    const w = await mountView();
    expect(message(w)).toBe(phrases.accountNeedsNetwork);
    expect($(w, 'account-offline').exists()).toBe(true);
    // Tomo đang nói chuyện khác thì thẻ vẫn giải thích vì sao đăng nhập
    expect($(w, 'account-choose').text()).toContain(phrases.accountIntro);
    expect($(w, 'account-email').attributes('disabled')).toBeDefined();
    window.dispatchEvent(new Event('online'));
    await flushPromises();
    expect($(w, 'account-email').attributes('disabled')).toBeUndefined();
    window.dispatchEvent(new Event('offline'));
    await flushPromises();
    expect(message(w)).toBe(phrases.accountNeedsNetwork);
  });

  it('không tải được nút Google: vẫn còn email', async () => {
    m(googleWeb.renderGoogleButton).mockRejectedValueOnce(new Error('script'));
    const w = await mountView();
    expect($(w, 'account-email').exists()).toBe(true);
  });

  it('Google web: đăng nhập được → màn đã đăng nhập', async () => {
    m(session.signInWithGoogle).mockImplementation(async () => {
      signedIn();
      return { ok: true, isNewUser: true };
    });
    const w = await mountView();
    fake.googleCallback!('id-token');
    await flushPromises();
    expect(session.signInWithGoogle).toHaveBeenCalledWith('id-token');
    expect(message(w)).toBe(phrases.accountSaved);
    expect($(w, 'account-email-masked').text()).toBe('a***@gmail.com');
  });

  it('cần đồng ý: hiện ô đồng ý, chưa tích thì không gửi, tích rồi gửi lại kèm consent', async () => {
    m(session.signInWithGoogle)
      .mockImplementationOnce(async () => {
        fake.account.consentVersion = '2026-11';
        return { ok: false, code: 'consent_required' };
      })
      .mockResolvedValueOnce({ ok: true, isNewUser: true });
    const w = await mountView();
    fake.googleCallback!('id-token');
    await flushPromises();
    expect(message(w)).toBe(phrases.accountConsent);
    expect($(w, 'account-consent-next').attributes('disabled')).toBeDefined();
    await $(w, 'account-consent-next').trigger('click');
    expect(session.signInWithGoogle).toHaveBeenCalledTimes(1);
    await $(w, 'account-consent').setValue(true);
    await $(w, 'account-consent-next').trigger('click');
    await flushPromises();
    expect(session.signInWithGoogle).toHaveBeenLastCalledWith('id-token', { version: '2026-11', adult: true });
    expect($(w, 'account-signed-in').exists()).toBe(true);
  });

  it('app Android: nút Google gốc; huỷ thì không gửi; có token thì đăng nhập', async () => {
    native(true);
    m(session.signInWithGoogle).mockResolvedValue({ ok: false, code: 'offline' });
    const w = await mountView();
    expect(googleWeb.renderGoogleButton).not.toHaveBeenCalled();
    fake.nativeToken = null;
    await $(w, 'account-google').trigger('click');
    await flushPromises();
    expect(session.signInWithGoogle).not.toHaveBeenCalled();
    fake.nativeToken = 'native-token';
    await $(w, 'account-google').trigger('click');
    await flushPromises();
    expect(session.signInWithGoogle).toHaveBeenCalledWith('native-token');
    expect(message(w)).toBe(phrases.accountNeedsNetwork);
  });

  it('email: email sai → báo; gửi mã → nhập mã sai (còn lần) → đúng; gửi lại mã; quay lại', async () => {
    const w = await mountView();
    await $(w, 'account-email').trigger('click');
    await w.get('button[type="button"]:not([data-testid])').trigger('click');
    expect($(w, 'account-choose').exists()).toBe(true);
    await $(w, 'account-email').trigger('click');
    m(session.startEmail).mockResolvedValueOnce({ ok: false, code: 'validation_failed' });
    await $(w, 'account-email-input').setValue('sai');
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(message(w)).toContain('Email chưa đúng');
    m(session.startEmail).mockResolvedValueOnce({ ok: false, code: 'otp_daily_cap' });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(message(w)).toBe(phrases.otpDailyCap);
    m(session.startEmail).mockResolvedValueOnce({ ok: false, code: 'lạ' });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(message(w)).toBe(phrases.accountError);

    await w.unmount();
    const v = await mountView();
    await toCode(v);
    expect(message(v)).toBe(phrases.otpSent);
    expect(v.text()).toContain('an@gmail.com');
    m(session.verifyEmail).mockResolvedValueOnce({ ok: false, code: 'otp_invalid', attemptsLeft: 2 });
    await $(v, 'account-otp').setValue('12 34-56');
    await flushPromises();
    expect(session.verifyEmail).toHaveBeenCalledWith('an@gmail.com', 'c1', '123456');
    expect(message(v)).toBe(`${phrases.otpWrong} Còn 2 lần.`);
    m(session.verifyEmail).mockResolvedValueOnce({ ok: false, code: 'otp_expired' });
    await v.get('form').trigger('submit');
    await flushPromises();
    expect(message(v)).toBe(phrases.otpExpired);
    m(session.startEmail).mockResolvedValueOnce({ ok: true, challengeId: 'c2', resendAfterSeconds: 60 });
    await $(v, 'account-resend').trigger('click');
    await flushPromises();
    m(session.verifyEmail).mockResolvedValueOnce({ ok: true, isNewUser: false });
    await $(v, 'account-otp').setValue('654321');
    await flushPromises();
    expect(session.verifyEmail).toHaveBeenLastCalledWith('an@gmail.com', 'c2', '654321');
    expect($(v, 'account-signed-in').exists()).toBe(true);
  });

  it('đang gửi thì bấm thêm không gửi lần nữa', async () => {
    let finish!: (v: unknown) => void;
    m(session.startEmail).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)) as never);
    const w = await mountView();
    await $(w, 'account-email').trigger('click');
    await $(w, 'account-email-input').setValue('an@gmail.com');
    await w.get('form').trigger('submit');
    await w.get('form').trigger('submit');
    expect(session.startEmail).toHaveBeenCalledTimes(1);
    finish({ ok: false, code: 'offline' });
    await flushPromises();
  });

  it('nhóm Hạt / Mầm / Chồi: qua cổng phụ huynh trước; Cây không cổng; huỷ cổng thì đóng màn', async () => {
    for (const ageGroup of ['hat', 'choi']) {
      Object.assign(fake.progress, { profiles: [{ id: 'p1', ageGroup }], activeProfileId: 'p1' });
      const gated = await mountView();
      expect($(gated, 'parent-gate').exists()).toBe(true);
      gated.unmount();
    }
    Object.assign(fake.progress, { profiles: [{ id: 'p1', ageGroup: 'cay' }], activeProfileId: 'p1' });
    const open = await mountView();
    expect($(open, 'parent-gate').exists()).toBe(false);
    open.unmount();
    Object.assign(fake.progress, { profiles: [{ id: 'p1', ageGroup: 'mam' }], activeProfileId: 'p1' });
    const w = await mountView();
    expect($(w, 'parent-gate').exists()).toBe(true);
    await passGate(w);
    expect($(w, 'account-choose').exists()).toBe(true);
    expect(message(w)).toBe(phrases.accountIntro);
    const v = await mountView();
    await v.get('[data-testid="parent-gate"] [data-testid="gate-cancel"]').trigger('click');
    expect(v.emitted('done')).toHaveLength(1);
  });

  it('nhóm Mầm: đọc tên nút rồi mới làm; bị cắt thì thôi', async () => {
    settings.ageGroup = 'mam';
    const w = await mountView();
    await $(w, 'account-email').trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)![0]!.text).toBe(phrases.buttonEmailSignIn);
    expect($(w, 'account-email-input').exists()).toBe(true);
    await w.unmount();
    const v = await mountView();
    // Lời tên nút bị một lời khác cắt (lượt đọc đổi sau khi bắt đầu)
    m(audio.mock!.speaker.say).mockImplementationOnce(async () => {
      await Promise.resolve();
      audio.mock!.speaker.turn += 2;
    });
    await $(v, 'account-email').trigger('click');
    await flushPromises();
    expect(v.find('[data-testid="account-email-input"]').exists()).toBe(false);
  });
});

describe('AccountView — đã đăng nhập', () => {
  it('trạng thái đồng bộ: chưa, đang, đã lúc, bản game cũ; bấm đồng bộ ngay', async () => {
    signedIn();
    const w = await mountView();
    expect($(w, 'account-sync-status').text()).toBe('Chưa đồng bộ');
    fake.account.syncing = true;
    await flushPromises();
    expect($(w, 'account-sync-status').text()).toBe('Đang đồng bộ…');
    Object.assign(fake.account, { syncing: false, lastSyncAt: '2026-11-20T08:00:00Z' });
    await flushPromises();
    expect($(w, 'account-sync-status').text()).toContain('Đã đồng bộ lúc');
    fake.account.syncError = 'newer';
    await flushPromises();
    expect($(w, 'account-sync-status').text()).toBe(phrases.accountUpdateGame);
    fake.account.syncError = 'too_large';
    await flushPromises();
    expect($(w, 'account-sync-status').text()).toBe(phrases.accountTooLarge);
    await $(w, 'account-sync-now').trigger('click');
    await flushPromises();
    expect(sync.syncNow).toHaveBeenCalled();
  });

  it('hồ sơ bị xoá ở máy khác: qua cổng rồi xoá / giữ; huỷ cổng thì quay lại', async () => {
    signedIn({ deletedElsewhere: ['p1', 'p2'] });
    const w = await mountView();
    expect(w.findAll('[data-testid="account-deleted-elsewhere"]')).toHaveLength(2);
    await w.findAll('[data-testid="elsewhere-delete"]')[0]!.trigger('click');
    await w.get('[data-testid="gate-cancel"]').trigger('click');
    expect($(w, 'account-signed-in').exists()).toBe(true);
    await w.findAll('[data-testid="elsewhere-delete"]')[0]!.trigger('click');
    await passGate(w);
    expect(sync.resolveDeletedElsewhere).toHaveBeenCalledWith('p1', 'delete');
    await w.findAll('[data-testid="elsewhere-keep"]')[1]!.trigger('click');
    await passGate(w);
    expect(sync.resolveDeletedElsewhere).toHaveBeenCalledWith('p2', 'keep');
  });

  it('đăng xuất → hỏi xoá dữ liệu trên máy: giữ lại / qua cổng rồi xoá; huỷ cổng thì quay lại', async () => {
    signedIn();
    const w = await mountView();
    await $(w, 'account-signout').trigger('click');
    await flushPromises();
    expect(session.signOut).toHaveBeenCalled();
    expect(message(w)).toBe(phrases.accountSignedOut);
    await $(w, 'account-clear-local').trigger('click');
    await w.get('[data-testid="gate-cancel"]').trigger('click');
    expect($(w, 'account-left').exists()).toBe(true);
    await $(w, 'account-clear-local').trigger('click');
    await passGate(w);
    expect(session.clearLocalProfiles).toHaveBeenCalled();
    expect(w.emitted('done')).toHaveLength(1);
    const v = await mountView();
    signedIn();
    await $(v, 'account-signout').trigger('click');
    await flushPromises();
    await $(v, 'account-keep-local').trigger('click');
    expect(v.emitted('done')).toHaveLength(1);
  });

  it('xoá tài khoản: cổng phụ huynh, gõ XOÁ; lỗi mạng; cần đăng nhập lại rồi xoá', async () => {
    signedIn();
    const w = await mountView();
    await $(w, 'account-delete').trigger('click');
    await passGate(w);
    expect($(w, 'account-delete-box').exists()).toBe(true);
    await w.get('form').trigger('submit');
    expect(session.deleteAccount).not.toHaveBeenCalled();
    await w.get('.danger-box button[type="button"]').trigger('click');
    expect($(w, 'account-signed-in').exists()).toBe(true);

    await $(w, 'account-delete').trigger('click');
    await passGate(w);
    await $(w, 'account-delete-confirm').setValue(' XOÁ ');
    m(session.deleteAccount).mockResolvedValueOnce({ ok: false, code: 'offline' });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(message(w)).toBe(phrases.accountNeedsNetwork);
    m(session.deleteAccount).mockResolvedValueOnce({ ok: false, code: 'lạ' });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(message(w)).toBe(phrases.accountError);

    m(session.deleteAccount).mockResolvedValueOnce({ ok: false, code: 'reauth_required' });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(message(w)).toContain('đăng nhập lại');
    expect($(w, 'account-choose').exists()).toBe(true);
    m(session.signInWithGoogle).mockResolvedValueOnce({ ok: true, isNewUser: false });
    fake.googleCallback!('again');
    await flushPromises();
    expect($(w, 'account-delete-box').exists()).toBe(true);
    m(session.deleteAccount).mockResolvedValueOnce({ ok: true });
    await $(w, 'account-delete-confirm').setValue('XOÁ');
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(message(w)).toBe(phrases.accountDeleted);
    expect($(w, 'account-left').text()).toContain(phrases.accountDeleted);
  });
});
