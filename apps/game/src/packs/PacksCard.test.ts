import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { decks } from '@study/content';
import { MEGABYTE } from './constants';
import type { PackInstaller } from './installer';
import { packsView, usePackInstaller } from './manager';
import PacksCard from './PacksCard.vue';

const installed = (id: string, seq: number, at: string) => ({
  id,
  seq,
  subject: 'en' as const,
  installedAt: at,
  regions: [
    { id: 'en-r3', titleVi: 'Khu vườn' },
    { id: 'en-r4', titleVi: 'Bãi biển' },
  ],
  requires: [],
  status: 'active' as const,
  announced: true,
});

afterEach(() => {
  usePackInstaller(null);
  Object.assign(packsView, { installed: [], pendingBytes: 0, busy: false, result: null });
});

describe('PacksCard (Góc phụ huynh)', () => {
  it('chưa cài gì, không có gói chờ', () => {
    const w = mount(PacksCard);
    expect(w.get('[data-testid="parent-packs-none"]').text()).toBe('Chưa cài nội dung mới nào.');
    expect(w.find('[data-testid="parent-packs-download"]').exists()).toBe(false);
    expect(w.find('[data-testid="parent-packs-result"]').exists()).toBe(false);
  });

  it('liệt kê nội dung đã cài (mới nhất trước): ngày cài, đảo, tên vùng', () => {
    packsView.installed = [installed('p-1', 1, '2027-01-05T08:00:00'), installed('p-2', 2, '2027-02-09T08:00:00')];
    const w = mount(PacksCard);
    const items = w.findAll('[data-testid="parent-packs-installed"] li');
    expect(items.map((li) => li.attributes('data-testid'))).toEqual(['parent-pack-p-2', 'parent-pack-p-1']);
    expect(items[1]!.text()).toBe(`${decks.en.titleVi} · 05/01/2027Khu vườn, Bãi biển`);
  });

  it('có gói chờ: ghi cỡ ở nút "Tải (N MB)"; bấm thì tải, nút khoá khi đang tải, báo kết quả', async () => {
    packsView.pendingBytes = 34.2 * MEGABYTE;
    let finish!: (v: 'installed') => void;
    const check = vi.fn(() => new Promise<'installed'>((r) => (finish = r)));
    usePackInstaller({ check } as unknown as PackInstaller);
    const w = mount(PacksCard);
    expect(w.get('[data-testid="parent-packs-pending"]').text()).toBe('Có nội dung mới (≈ 35 MB).');
    const button = w.get('[data-testid="parent-packs-download"]');
    expect(button.text()).toBe('Tải (35 MB)');
    await button.trigger('click');
    expect(check).toHaveBeenCalledWith(true);
    expect(button.text()).toBe('Đang tải…');
    expect(button.attributes('disabled')).toBeDefined();
    finish('installed');
    await flushPromises();
    expect(w.get('[data-testid="parent-packs-result"]').text()).toBe('Đã cài xong nội dung mới.');
  });

  it('gói rất nhỏ vẫn ghi tối thiểu 1 MB; các kết quả khác có lời báo', async () => {
    packsView.pendingBytes = 10;
    const w = mount(PacksCard);
    expect(w.get('[data-testid="parent-packs-download"]').text()).toBe('Tải (1 MB)');
    const texts: Record<string, string> = {
      checked: 'Chưa có nội dung mới.',
      nospace: 'Máy không đủ chỗ trống để tải.',
      offline: 'Chưa kết nối được, thử lại sau nhé.',
      failed: 'Chưa tải được, thử lại sau nhé.',
      off: 'Bản này chưa nhận nội dung mới.',
    };
    for (const [result, text] of Object.entries(texts)) {
      packsView.result = result as typeof packsView.result;
      await w.vm.$nextTick();
      expect(w.get('[data-testid="parent-packs-result"]').text()).toBe(text);
    }
  });
});
