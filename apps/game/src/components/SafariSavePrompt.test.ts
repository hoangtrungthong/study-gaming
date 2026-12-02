import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { phrases } from '@study/content';
import { useDatabase } from '../db';
import { memoryDb, memoryStorage } from '../test/progress';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { disposeProgress, flushProgress, initProgress, progress } = await import('../progress/store');
const {
  default: SafariSavePrompt,
  browserEnv,
  isIos,
  isSafari,
  shouldShowSafariPrompt,
} = await import('./SafariSavePrompt.vue');

type Env = ReturnType<typeof browserEnv>;
type Doc = Parameters<typeof shouldShowSafariPrompt>[0];

const UA = {
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  macChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
  android: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
};

const env = (userAgent: string, extra: Partial<Env> = {}): Env => ({
  userAgent,
  maxTouchPoints: 0,
  standalone: false,
  native: false,
  ...extra,
});
const doneLevels = (n: number) =>
  ({ levels: Object.fromEntries(Array.from({ length: n }, (_, i) => [`l${i}`, { bestStars: 1 }])) }) as unknown as Doc;

beforeEach(async () => {
  audio.mock!.said.length = 0;
  await initProgress({
    db: await memoryDb(),
    flush: async () => {},
    onSaveError: () => () => {},
    storage: memoryStorage(),
    channel: null,
    openSavedFile: async () => null,
    persist: async () => {},
    newId: () => 'dev',
  });
});

afterEach(async () => {
  await flushProgress();
  disposeProgress();
  useDatabase(null);
  vi.unstubAllGlobals();
});

describe('nhận diện Safari / iOS', () => {
  it('iPhone, iPad (báo là Mac có cảm ứng) là iOS; Safari trên Mac là Safari; Chrome thì không', () => {
    expect(isIos(env(UA.iphone))).toBe(true);
    expect(isIos(env(UA.mac, { maxTouchPoints: 5 }))).toBe(true);
    expect(isIos(env(UA.mac))).toBe(false);
    expect(isSafari(env(UA.mac))).toBe(true);
    expect(isSafari(env(UA.macChrome))).toBe(false);
    expect(isSafari(env(UA.iphoneChrome))).toBe(false);
    expect(isSafari(env(UA.android))).toBe(false);
  });

  it('đọc user agent, cảm ứng, chế độ màn hình chính và app Capacitor của trình duyệt đang chạy', () => {
    expect(browserEnv()).toMatchObject({ standalone: false, native: false, userAgent: navigator.userAgent });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('Capacitor', { isNativePlatform: () => true });
    expect(browserEnv()).toMatchObject({ standalone: true, native: true });
  });
});

describe('shouldShowSafariPrompt', () => {
  it('chỉ nhắc một lần, sau màn xong thứ 3, trên iOS / Safari chưa cài', () => {
    expect(shouldShowSafariPrompt(doneLevels(3), false, env(UA.iphone))).toBe(true);
    expect(shouldShowSafariPrompt(doneLevels(3), false, env(UA.iphoneChrome))).toBe(true);
    expect(shouldShowSafariPrompt(doneLevels(4), false, env(UA.mac))).toBe(true);
    expect(shouldShowSafariPrompt(doneLevels(2), false, env(UA.iphone))).toBe(false);
    expect(shouldShowSafariPrompt(doneLevels(3), true, env(UA.iphone))).toBe(false);
    expect(shouldShowSafariPrompt(null, false, env(UA.iphone))).toBe(false);
    expect(shouldShowSafariPrompt(doneLevels(3), false, env(UA.iphone, { standalone: true }))).toBe(false);
    expect(shouldShowSafariPrompt(doneLevels(3), false, env(UA.iphone, { native: true }))).toBe(false);
    expect(shouldShowSafariPrompt(doneLevels(3), false, env(UA.android))).toBe(false);
    // Mặc định đọc trình duyệt đang chạy (jsdom không phải Safari)
    expect(shouldShowSafariPrompt(doneLevels(3), false)).toBe(false);
  });
});

describe('SafariSavePrompt', () => {
  it('Tomo nói, hiện hướng dẫn iOS, ghi đã nhắc ngay khi hiện; "Để sau" đóng', async () => {
    const w = mount(SafariSavePrompt, { props: { env: env(UA.iphone) }, attachTo: document.body });
    expect(audio.mock!.said[0]).toEqual([{ lang: 'vi', text: phrases.safariSave }]);
    expect(w.find('[data-testid="safari-steps-ios"]').exists()).toBe(true);
    expect(document.activeElement).toBe(w.get('[data-testid="safari-prompt"]').element);
    await flushProgress();
    expect(progress.safariSaveShown).toBe(true);

    await w.get('.tomo').trigger('click');
    expect(audio.mock!.said).toHaveLength(2);
    await w.get('[data-testid="safari-account"]').trigger('click');
    expect(w.emitted('account')).toHaveLength(1);
    await w.get('[data-testid="safari-later"]').trigger('click');
    expect(w.emitted('close')).toHaveLength(1);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('Safari trên Mac thì hướng dẫn "Thêm vào Dock"; không truyền env thì đọc trình duyệt', () => {
    expect(
      mount(SafariSavePrompt, { props: { env: env(UA.mac) } })
        .find('[data-testid="safari-steps-mac"]')
        .exists(),
    ).toBe(true);
    expect(mount(SafariSavePrompt).find('[data-testid="safari-steps-mac"]').exists()).toBe(true);
  });

  it('Escape đóng; Tab / Shift+Tab giữ focus trong hộp; đóng thì trả focus về nút trước đó', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const w = mount(SafariSavePrompt, { props: { env: env(UA.iphone) }, attachTo: document.body });
    const dialog = w.get('[data-testid="safari-prompt"]');
    const tomo = w.get('.tomo').element as HTMLElement;
    const later = w.get('[data-testid="safari-later"]').element as HTMLElement;

    await dialog.trigger('keydown', { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(later);
    await w.get('[data-testid="safari-later"]').trigger('keydown', { key: 'Tab' });
    expect(document.activeElement).toBe(tomo);
    await w.get('.tomo').trigger('keydown', { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(later);
    // Tab giữa hộp: để trình duyệt tự chuyển
    tomo.focus();
    await w.get('.tomo').trigger('keydown', { key: 'Tab' });
    expect(document.activeElement).toBe(tomo);

    await dialog.trigger('keydown', { key: 'Escape' });
    expect(w.emitted('close')).toHaveLength(1);
    w.unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it('màn cha đã đặt focus chỗ khác thì không kéo focus về', () => {
    const opener = document.createElement('button');
    const other = document.createElement('button');
    document.body.append(opener, other);
    opener.focus();
    const w = mount(SafariSavePrompt, { props: { env: env(UA.iphone) }, attachTo: document.body });
    other.focus();
    w.unmount();
    expect(document.activeElement).toBe(other);
    opener.remove();
    other.remove();
  });
});
