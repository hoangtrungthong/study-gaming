import { expect, test } from '@playwright/test';
import { MASTERED_IVL, examples2Files, regions } from '@study/content';
import {
  editSavedDocs,
  finishWithWrite,
  homeHeading,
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
  // Bản đồ xem trước có đủ vùng draft của mọi đảo (r3–r5) và cả lượt chơi một màn: trên máy CI chậm, khổ điện thoại
  // vượt 30 giây mặc định (run main 2026-12-16 sau PR #109, #111), như các luồng dài ở house / alphabet.
  test.setTimeout(60_000);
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

test('từ đã thuộc: thẻ kiến thức hiện câu ví dụ thứ hai còn draft (engagement Yêu cầu 2.4)', async ({ page }, info) => {
  await startNewProfile(page);
  await waitSaved(page, (docs) => docs.length === 1, PREVIEW_DB);
  // Như hồ sơ đã thuộc mọi từ của màn en-r1-l1 (khoảng ôn ≥ MASTERED_IVL)
  const ids = regions.en[0]!.levels[0]!.items!;
  const card = {
    due: '2099-01-01',
    ivl: MASTERED_IVL,
    ease: 250,
    lapses: 0,
    updatedAt: '2026-12-16T00:00:00.000Z',
    updatedBy: 'e2e',
  };
  await editSavedDocs(
    page,
    (doc) => {
      doc.srs = Object.fromEntries(ids.map((id) => [id, card]));
    },
    PREVIEW_DB,
  );
  await expect(homeHeading(page)).toBeVisible();
  await openIsland(page, 'en');
  await page.getByTestId('level-en-r1-l1').click();
  await playMatch(page, {
    afterFirst: async (id) => {
      const ex = examples2Files.en!.examples.find((e) => e.itemId === id)!;
      const box = page.getByTestId('knowledge-card').getByTestId('example2');
      await expect(box).toContainText(ex.text);
      await expect(box).toContainText(ex.textVi);
      await shot(page, info, 'example2-card');
    },
  });
});
