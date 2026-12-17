import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, defineComponent } from 'vue';
import { PACK_KEYS, decks, deckOf, installedPacks, phrases, viSegment, type PackContent } from '@study/content';
import { manifest } from '../audio';
import { emptyPacksState } from './state';
import type { PackInstaller } from './installer';
import {
  applyPacks,
  bootPacks,
  contentVersion,
  downloadPacksNow,
  newContentSegments,
  onFirstScreenShown,
  onHomeShown,
  packInstaller,
  packsOrigin,
  packsView,
  showState,
  trackRenderErrors,
  trustedKeys,
  usePackInstaller,
} from './manager';

function fake(over: Partial<Record<keyof PackInstaller, unknown>> = {}) {
  const f = {
    boot: vi.fn(async () => {}),
    markScreenShown: vi.fn(),
    check: vi.fn(async () => 'installed' as const),
    takeAnnouncement: vi.fn(() => ['en', 'ja']),
    ...over,
  };
  usePackInstaller(f as unknown as PackInstaller);
  return f;
}

afterEach(() => {
  usePackInstaller(null);
  applyPacks([]);
  packsView.result = null;
});

describe('packs/manager', () => {
  it('gốc nơi phát: VITE_PACKS_ORIGIN, rồi VITE_WEB_ORIGIN; web không có thì cùng origin, app không có thì không tải', () => {
    expect(packsOrigin(true, { VITE_PACKS_ORIGIN: 'https://cdn.example/', VITE_WEB_ORIGIN: 'https://a' })).toBe(
      'https://cdn.example',
    );
    expect(packsOrigin(true, { VITE_WEB_ORIGIN: 'https://tomo.example' })).toBe('https://tomo.example');
    expect(packsOrigin(false, {})).toBe('');
    expect(packsOrigin(true, {})).toBeNull();
  });

  it('khoá tin: PACK_KEYS cộng khoá thử của bản E2E (bản thường rỗng)', () => {
    expect(trustedKeys()).toEqual(PACK_KEYS);
    const jwk = { kty: 'EC' as const, crv: 'P-256' as const, x: 'X', y: 'Y' };
    expect(trustedKeys({ e2e: jwk })).toEqual({ ...PACK_KEYS, e2e: jwk });
  });

  it('applyPacks bật nội dung, âm thanh và báo giao diện tính lại', () => {
    const item = { id: 'en-zebra-pack', term: 'zebra', emoji: '🦓', meaningVi: 'ngựa vằn' };
    const pack: PackContent = {
      regions: [],
      items: [item],
      levelIds: [],
      voices: [{ id: 'en-x', lang: 'en', engine: 'kokoro', label: 'X' }],
      clips: { 'en-x': { 'en|zebra': 'packs/p/audio/en-x/0123456789abcdef.m4a' } },
    };
    const before = contentVersion.value;
    applyPacks([pack]);
    expect(installedPacks()).toEqual([pack]);
    expect(deckOf('en').items.at(-1)).toEqual(item);
    expect(manifest.value.voices.at(-1)).toMatchObject({ id: 'en-x', packOnly: true });
    expect(contentVersion.value).toBe(before + 1);
  });

  it('showState đưa gói đang bật và cỡ gói chờ ra giao diện', () => {
    const base = { seq: 1, subject: 'en' as const, installedAt: 'x', regions: [], requires: [], announced: true };
    showState({
      ...emptyPacksState(),
      packs: [
        { ...base, id: 'a', status: 'active' },
        { ...base, id: 'b', status: 'disabled' },
      ],
      pending: [{ id: 'c', seq: 3, subject: 'en', size: 5, requires: [] }],
    });
    expect(packsView.installed.map((p) => p.id)).toEqual(['a']);
    expect(packsView.pendingBytes).toBe(5);
  });

  it('khởi động, màn đầu tiên hiện, trang chủ hiện, bố mẹ bấm tải đi qua bộ cài dùng chung', async () => {
    const f = fake();
    expect(packInstaller()).toBe(f);
    await bootPacks();
    expect(f.boot).toHaveBeenCalledOnce();
    onFirstScreenShown();
    expect(f.markScreenShown).toHaveBeenCalledOnce();
    expect(f.check).not.toHaveBeenCalled();
    onHomeShown();
    expect(f.check).toHaveBeenCalledWith(false);
    const done = downloadPacksNow();
    expect(packsView.busy).toBe(true);
    expect(await done).toBe('installed');
    expect(f.check).toHaveBeenLastCalledWith(true);
    expect(packsView).toMatchObject({ busy: false, result: 'installed' });
  });

  it('lượt tải lỗi bất ngờ vẫn mở lại nút', async () => {
    fake({ check: vi.fn(async () => Promise.reject(new Error('x'))) });
    await expect(downloadPacksNow()).rejects.toThrow('x');
    expect(packsView.busy).toBe(false);
  });

  it('lượt kiểm tự động lỗi bất ngờ: ghi cảnh báo, không để lỗi trôi', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fake({ check: vi.fn(async () => Promise.reject(new Error('x'))) });
    onHomeShown();
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith('[packs] Lượt kiểm gói tự động lỗi.', expect.any(Error)));
    warn.mockRestore();
  });

  // Đặt sau mọi test chờ markScreenShown: lỗi dựng màn ghi cho cả module
  it('component lỗi khi dựng: in lỗi, giữ cờ quay lui (không gọi markScreenShown)', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = fake();
    const app = createApp(
      defineComponent({
        setup() {
          throw new Error('hỏng');
        },
      }),
    );
    trackRenderErrors(app);
    app.mount(document.createElement('div'));
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ message: 'hỏng' }));
    onFirstScreenShown();
    expect(f.markScreenShown).not.toHaveBeenCalled();
    app.unmount();
    error.mockRestore();
  });

  it('khởi động lỗi sau khi gộp gói (kho tiến độ): giữ cờ quay lui như lỗi dựng màn', async () => {
    vi.resetModules();
    const fresh = await import('./manager');
    const f = { markScreenShown: vi.fn() };
    fresh.usePackInstaller(f as unknown as PackInstaller);
    fresh.noteStartupError();
    fresh.onFirstScreenShown();
    expect(f.markScreenShown).not.toHaveBeenCalled();
    fresh.usePackInstaller(null);
  });

  it('lời Tomo: mỗi đảo có gói mới một câu, không có thì rỗng', () => {
    fake();
    expect(newContentSegments()).toEqual([
      viSegment(phrases.newContent),
      viSegment(decks.en.titleVi),
      viSegment(phrases.newContentEnd),
      viSegment(phrases.newContent),
      viSegment(decks.ja.titleVi),
      viSegment(phrases.newContentEnd),
    ]);
    fake({ takeAnnouncement: vi.fn(() => []) });
    expect(newContentSegments()).toEqual([]);
  });
});
