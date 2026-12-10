import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { draftRegionsShown, showDraftRegions } from '@study/content';
import DraftBadgeView from './DraftBadge.vue';

type Flags = { __SHOW_DRAFTS__?: boolean };

/** Nạp lại module (hằng `__SHOW_DRAFTS__` đọc lúc nạp) với cờ xem trước bật / tắt. */
async function load(on: boolean) {
  (globalThis as Flags).__SHOW_DRAFTS__ = on;
  vi.resetModules();
  const preview = await import('./draftPreview');
  // Nạp lại module thì `@study/content` cũng là bản mới: kiểm cờ trên đúng bản đó.
  const content = await import('@study/content');
  return { ...preview, content };
}

afterEach(() => {
  (globalThis as Flags).__SHOW_DRAFTS__ = false;
  showDraftRegions(false);
});

describe('xem trước bản nháp (draftPreview)', () => {
  it('bản thường: không bật vùng draft, tên kho giữ nguyên, không có nhãn', async () => {
    const { setupDraftPreview, storageName, DraftBadge, content } = await load(false);
    setupDraftPreview();
    expect(content.draftRegionsShown()).toBe(false);
    expect(storageName('tomo')).toBe('tomo');
    expect(DraftBadge).toBeNull();
  });

  it('bản xem trước: bật vùng draft, kho tiến độ tách riêng, có nhãn "Bản nháp"', async () => {
    const { setupDraftPreview, storageName, DraftBadge, DRAFT_STORAGE_SUFFIX, content } = await load(true);
    setupDraftPreview();
    expect(content.draftRegionsShown()).toBe(true);
    expect(storageName('tomo-progress')).toBe(`tomo-progress${DRAFT_STORAGE_SUFFIX}`);
    // Component tải lazy (bản thường không có chunk này): bộ nạp trả đúng DraftBadge.vue
    const loader = (DraftBadge as unknown as { __asyncLoader: () => Promise<unknown> }).__asyncLoader;
    expect(await loader()).toBe((await import('./DraftBadge.vue')).default);
  });

  it('cờ của bản đang chạy test không đổi', () => {
    expect(draftRegionsShown()).toBe(false);
  });
});

describe('DraftBadge', () => {
  it('mặc định là nhãn nhỏ cạnh tên vùng', () => {
    const w = mount(DraftBadgeView);
    expect(w.get('[data-testid="draft-badge"]').text()).toBe('Bản nháp');
    expect(w.find('[data-testid="draft-banner"]').exists()).toBe(false);
  });

  it('banner: dải ngang trên màn trò, ghi rõ vùng chưa duyệt', () => {
    const w = mount(DraftBadgeView, { props: { banner: true } });
    const banner = w.get('[data-testid="draft-banner"]');
    expect(banner.text()).toContain('Bản nháp');
    expect(banner.text()).toContain('chưa duyệt');
    expect(banner.attributes('role')).toBe('note');
  });
});
