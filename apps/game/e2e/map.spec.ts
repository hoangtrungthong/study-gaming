import { expect, test, type Page } from '@playwright/test';
import { phrases, type AgeGroup } from '@study/content';
import { expectNoHorizontalScroll, muteSpeech, openIsland, shot, startNewProfile } from './helpers';

// Bản đồ đường đi (spec ui-redesign Yêu cầu 7, UI-6): một con đường cuộn dọc, điểm "bạn ở đây", nút quay về điểm đó, lượt
// ôn là một điểm trên đường, không còn tab tầng.

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
});

const here = (page: Page) => page.getByTestId('level-en-r1-l1');

for (const age of ['mam', 'choi', 'cay'] as AgeGroup[]) {
  test(`${age}: đường đi có "bạn ở đây", lượt ôn trên đường, không tràn ngang`, async ({ page }, info) => {
    await startNewProfile(page, { age });
    await openIsland(page, 'en');
    await expect(page.locator('[aria-pressed]')).toHaveCount(0);
    await expect(here(page)).toHaveClass(/next/);
    await expect(here(page)).toContainText(phrases.mapHere);
    await expect(here(page)).toBeInViewport();
    // Lượt ôn đứng ngay trước "bạn ở đây", trong cùng khúc đường
    const stops = page.getByTestId('region-en-r1').locator('.stop > button');
    await expect(stops.nth(0)).toHaveAttribute('data-testid', 'island-review');
    await expect(stops.nth(1)).toHaveAttribute('data-testid', 'level-en-r1-l1');
    // Điểm theo mật độ tuổi (UI-7): Mầm to hơn Cây
    const size = (await page.getByTestId('level-en-r1-l2').boundingBox())!.width;
    expect(Math.abs(size - { mam: 96, choi: 80, cay: 64, hat: 96 }[age])).toBeLessThanOrEqual(1);
    await expectNoHorizontalScroll(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, info, `map-path-${age}`);
  });
}

test('cuộn xa "bạn ở đây" thì hiện nút quay về; bấm thì về đúng chỗ', async ({ page }, info) => {
  await startNewProfile(page, { age: 'mam' });
  await openIsland(page, 'en');
  const jump = page.getByTestId('map-here');
  await expect(jump).toBeHidden();
  // Giữa đường (vùng 2): nút dính đáy màn hình, không chỉ nằm cuối bản đồ
  await page.getByTestId('level-en-r2-l2').scrollIntoViewIfNeeded();
  await expect(here(page)).not.toBeInViewport();
  await expect(jump).toBeInViewport();
  await expect(jump).toContainText(`⬆ ${phrases.buttonMapHere}`);
  await page.screenshot({ path: info.outputPath(`map-jump-${info.project.name}.png`) });
  await jump.click();
  await expect(here(page)).toBeInViewport();
  await expect(here(page)).toBeFocused();
  await expect(jump).toBeHidden();
});

test('giảm chuyển động: Tomo cạnh "bạn ở đây" đứng yên', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startNewProfile(page);
  await openIsland(page, 'en');
  const tomo = here(page).locator('.here-tomo');
  await expect(tomo).toBeVisible();
  expect(await tomo.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
});
