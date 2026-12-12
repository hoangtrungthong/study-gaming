import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalScroll, muteSpeech, openFreeGame, shot, startNewProfile } from './helpers';

// Đèn Nhị Phân (I2, phase-2 việc 12.1): vào từ Chơi tự do của đảo IT (số sinh trong luật, mở ngay với hồ sơ mới).

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

const bulb = (page: Page, value: number) => page.getByTestId(`binary-bulb-${value}`);

/** Số của các bóng đang hiện, lớn trước. */
async function bulbValues(page: Page): Promise<number[]> {
  const ids = await page
    .locator('[data-testid^="binary-bulb-"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!));
  return ids.map((id) => Number(id.slice('binary-bulb-'.length)));
}

/** Bật đúng các bóng của số đang hỏi rồi bấm Xong. */
async function lightTarget(page: Page): Promise<number> {
  const target = Number(await page.getByTestId('binary-target').textContent());
  for (const v of await bulbValues(page)) {
    const want = (target & v) !== 0;
    if ((await bulb(page, v).getAttribute('aria-pressed')) !== String(want)) await bulb(page, v).click();
  }
  await page.getByTestId('binary-check').click();
  return target;
}

test('Chồi: đảo IT → Chơi tự do → Đèn Nhị Phân, sai một lần rồi sửa, đủ 6 lượt, 2 sao', async ({ page }, info) => {
  await startNewProfile(page);
  await openFreeGame(page, 'it', 'binary');
  await expect(page.getByRole('heading', { name: 'Đèn Nhị Phân' })).toBeVisible();
  await expect(bulb(page, 1)).toBeVisible();
  expect(await bulbValues(page)).toEqual([8, 4, 2, 1]);
  await expect(page.getByTestId('binary-sum')).toHaveText('Đang có: 0');

  // Lượt 1: bấm Xong khi chưa bật bóng nào là sai, bóng giữ nguyên để sửa
  await page.getByTestId('binary-check').click();
  await expect(page.getByTestId('binary-next')).toHaveCount(0);
  await shot(page, info, 'binary-round');
  await expectNoHorizontalScroll(page);

  for (let round = 1; round <= 6; round++) {
    const target = await lightTarget(page);
    await expect(page.getByTestId('binary-answer')).toContainText(target.toString(2));
    await page.getByTestId('binary-next').click();
  }
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('result')).toContainText('sai 1 lần');
  await expect(page.getByTestId('result').locator('[aria-label="2 trên 3 sao"]')).toBeVisible();
  await shot(page, info, 'binary-result');
});

test('Cây: 8 bóng xuống hàng ở khổ điện thoại, không tràn ngang; không hiện tổng', async ({ page }, info) => {
  await startNewProfile(page, { age: 'cay' });
  await openFreeGame(page, 'it', 'binary');
  await expect(bulb(page, 1)).toBeVisible();
  expect(await bulbValues(page)).toEqual([128, 64, 32, 16, 8, 4, 2, 1]);
  await expect(page.getByTestId('binary-sum')).toHaveCount(0);
  await bulb(page, 128).click();
  await expect(bulb(page, 128)).toHaveAttribute('aria-pressed', 'true');
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'binary-cay');
});
