import { expect, test } from '@playwright/test';
import {
  finishWithWrite,
  muteSpeech,
  openIsland,
  playMatch,
  savedDocs,
  shot,
  startNewProfile,
  waitSaved,
} from './helpers';

// Bản xem trước bản nháp (`VITE_SHOW_DRAFTS=1`, playwright.config.ts cổng 4176; docs/content-authoring.md mục 10): chủ sản
// phẩm chơi thử vùng `draft` trước khi duyệt. Vùng `draft` hiện sau vùng đã duyệt, mọi màn của nó mở sẵn, có nhãn
// "Bản nháp"; tiến độ chơi thử nằm ở kho riêng `tomo-draft-preview`, không đụng kho thật `tomo`.

const PREVIEW_DB = 'tomo-draft-preview';

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

test('vùng draft hiện theo thứ tự, có nhãn Bản nháp, chơi được; tiến độ vào kho riêng', async ({ page }, info) => {
  await startNewProfile(page);
  await openIsland(page, 'en');

  const regions = page.locator('[data-testid^="region-en-r"]');
  await expect(regions.nth(0)).toHaveAttribute('data-testid', 'region-en-r1');
  await expect(regions.nth(1)).toHaveAttribute('data-testid', 'region-en-r2');
  await expect(regions.nth(2)).toHaveAttribute('data-testid', 'region-en-r3');
  await expect(page.getByTestId('region-en-r1').getByTestId('draft-badge')).toHaveCount(0);
  const draft = page.getByTestId('region-en-r3');
  await expect(draft.getByTestId('draft-badge')).toHaveText('Bản nháp');
  // Màn giữa vùng draft mở sẵn dù chưa chơi màn trước (xem trước màn bất kỳ)
  const level = page.getByTestId('level-en-r3-l3');
  await expect(level).not.toHaveClass(/level-locked/);
  await level.scrollIntoViewIfNeeded();
  await shot(page, info, 'draft-map');

  await level.click();
  await expect(page.getByTestId('draft-banner')).toContainText('Bản nháp');
  await shot(page, info, 'draft-game');
  await playMatch(page);
  await finishWithWrite(page, 'en');
  await waitSaved(page, ([doc]) => doc?.levels['en-r3-l3'] !== undefined, PREVIEW_DB);
  expect(await savedDocs(page, 'tomo')).toEqual([]);
  const names = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  expect(names).toContain(PREVIEW_DB);
  expect(names).not.toContain('tomo');

  // Về đảo: dải Bản nháp chỉ ở màn trò; màn đã chơi hiện xong
  await page.getByTestId('result').getByRole('button', { name: 'Về đảo' }).click();
  await expect(page.getByTestId('draft-banner')).toHaveCount(0);
  await expect(page.getByTestId('level-en-r3-l3')).toHaveClass(/level-done/);
});
