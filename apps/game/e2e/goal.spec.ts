import { expect, test, type Page } from '@playwright/test';
import { phrases } from '@study/content';
import {
  currentSpeech,
  finishWithWrite,
  homeHeading,
  muteSpeech,
  openIsland,
  playMatch,
  shot,
  startNewProfile,
  waitSaved,
  type SavedDoc,
} from './helpers';

// Hạt Sáng và mục tiêu ngày (spec engagement, Yêu cầu 1): chơi màn được điểm, vòng trên trang chủ đầy dần, đạt mục tiêu thì
// Tomo chúc mừng.

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
});

const LEVEL_1 = 'en-r1-l1';

/** Từ trang chủ: mở đảo Anh, chơi màn 1 được 3 sao, về trang chủ. */
async function playLevel1(page: Page): Promise<void> {
  await openIsland(page, 'en');
  await page.getByTestId(`level-${LEVEL_1}`).click();
  await playMatch(page);
  await expect((await finishWithWrite(page, 'en')).getByLabel('3 trên 3 sao')).toBeVisible();
  await page.getByTestId('result').getByRole('button', { name: 'Về đảo' }).click();
  await page.getByRole('button', { name: '← Bản đồ' }).click();
  await expect(homeHeading(page)).toBeVisible();
}

const xpToday = (doc: SavedDoc) =>
  Object.values(doc.byDevice).reduce((sum, c) => sum + Object.values(c.xp ?? {}).reduce((a, b) => a + b, 0), 0);

test('Chồi: chọn mục tiêu 20, chơi màn 1 (16) rồi chơi lại (8) thì vòng đầy và Tomo chúc mừng', async ({
  page,
}, info) => {
  // Giờ cố định giữa ngày: điểm luôn rơi vào cùng một ngày.
  await page.clock.setFixedTime(new Date('2026-03-04T12:00:00'));
  await startNewProfile(page);
  const ring = page.getByTestId('goal-ring');
  await expect(page.getByTestId('goal-today')).toHaveText('0');
  await expect(page.getByTestId('goal-target')).toHaveText('/ 40');
  await expect(page.getByTestId('goal-week')).toHaveText('Tuần: 0');

  // Chồi tự chọn mục tiêu trong Cài đặt (EN-Q4)
  await page.getByTestId('open-settings').click();
  await page.getByTestId('goal-20').click();
  await expect(page.getByTestId('goal-20')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '← Xong' }).click();
  await expect(page.getByTestId('goal-target')).toHaveText('/ 20');

  // Lần đầu xong màn: 10 + 2 × 3 sao
  await playLevel1(page);
  await expect(page.getByTestId('goal-today')).toHaveText('16');
  await expect(ring).not.toHaveClass(/done/);
  await waitSaved(page, ([doc]) => doc !== undefined && xpToday(doc) === 16);
  await shot(page, info, 'home-goal-ring');

  // Chơi lại: nửa điểm → 24 ≥ 20, vòng đầy, Tomo chúc khi về trang chủ
  await playLevel1(page);
  await expect(page.getByTestId('goal-today')).toHaveText('24');
  await expect(page.getByTestId('goal-week')).toHaveText('Tuần: 24');
  await expect(ring).toHaveClass(/done/);
  await expect(ring).toHaveAttribute('data-fill', '1.00');
  await expect.poll(async () => (await currentSpeech(page)).map((s) => s.text)).toContain(phrases.goalReached);
  await waitSaved(page, ([doc]) => doc !== undefined && xpToday(doc) === 24);
  await shot(page, info, 'home-goal-reached');

  // Tải lại vẫn còn điểm
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('goal-today')).toHaveText('24');
});
