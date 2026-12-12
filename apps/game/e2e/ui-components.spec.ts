import { expect, test } from '@playwright/test';
import { findItem, heardItem, muteSpeech, newProfileFreeGame, playListen, playMatch, shot, testIds } from './helpers';

// Thành phần dùng chung (spec ui-redesign Yêu cầu 3): ô đáp án, lớp phủ kết quả. Ảnh chụp để so trước / sau.

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

test('Ghép Đôi: ô đáp án dùng chung; xong thì kết quả là lớp phủ che cả màn, Tab không rơi xuống màn trò', async ({
  page,
}, info) => {
  await newProfileFreeGame(page, 'en', 'match');
  await expect(page.locator('[data-testid^="left-"]').first()).toBeVisible();
  await shot(page, info, 'ui-match-board');

  await playMatch(page);
  const result = page.getByTestId('result');
  await expect(result.getByLabel('3 trên 3 sao')).toBeVisible();
  await shot(page, info, 'ui-match-result');

  await expect(result).toHaveAttribute('role', 'dialog');
  // Lớp phủ trùm đúng khung nhìn (position: fixed), bảng kết quả nằm trong khung nhìn
  const overlay = page.getByTestId('result-overlay');
  const viewport = page.viewportSize()!;
  const box = (await overlay.boundingBox())!;
  expect(box).toEqual({ x: 0, y: 0, width: viewport.width, height: viewport.height });
  await expect(result).toBeInViewport();
  // Nút "← Đảo" của màn trò bị che: bấm vào giữa nút thì trúng lớp phủ, không trúng nút
  const back = (await page.getByTestId('game-back').boundingBox())!;
  const hit = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x!, y!)?.closest('[data-testid="result-overlay"]') !== null,
    [back.x + back.width / 2, back.y + back.height / 2],
  );
  expect(hit).toBe(true);
  // Tab đi vòng trong lớp phủ
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="result"]'))).toBe(true);
  }
  // Chạm vùng tối ở góc rồi Tab: focus vẫn ở trong lớp phủ
  await page.mouse.click(4, 4);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="result"]'))).toBe(true);
  await result.getByRole('button', { name: 'Về đảo' }).click();
  await expect(result).toBeHidden();
});

test('Nghe Chọn: ô đáp án dùng chung và nút "Tiếp" là nút chính', async ({ page }, info) => {
  await newProfileFreeGame(page, 'en', 'listen');
  await expect(page.locator('[data-testid^="listen-option-"]').first()).toBeVisible();
  await shot(page, info, 'ui-listen');
  await playListen(page, 'en');
  await expect(page.getByTestId('result')).toBeVisible();
  await shot(page, info, 'ui-listen-result');
});

test('Nghe Chọn: chọn đúng thì ô xanh, lớp phủ ✓ trong suốt nên chữ / hình trong ô vẫn thấy rõ', async ({
  page,
}, info) => {
  await newProfileFreeGame(page, 'en', 'listen');
  await expect(page.locator('[data-testid^="listen-option-"]').first()).toBeVisible();
  const options = (await testIds(page, 'listen-option-')).map((id) => findItem('en', id));
  const answer = await heardItem(page, 'en', options);
  const tile = page.getByTestId(`listen-option-${answer.id}`);
  await tile.click();
  const mark = tile.locator('[data-feedback="right"]');
  await expect(mark).toBeVisible();
  // Màu trạng thái "đúng" nằm trên ô (khác ô chưa chọn), không lan xuống lớp phủ nằm trên nội dung ô (z-index 1)
  const background = (el: Element) => getComputedStyle(el).backgroundColor;
  expect(await mark.evaluate(background)).toBe('rgba(0, 0, 0, 0)');
  const other = page.locator('[data-testid^="listen-option-"]').filter({ hasNot: page.locator('[data-feedback]') });
  const paper = await other.first().evaluate(background);
  await expect.poll(() => tile.evaluate(background)).not.toBe(paper);
  await shot(page, info, 'ui-listen-right');
});
