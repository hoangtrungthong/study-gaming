import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalScroll, muteSpeech, shot, startNewProfile } from './helpers';

// Kiểm khói góc Luyện Gõ (phase-2 việc 3) và tốc độ (việc 4). E2E đầy đủ (Hạt không thấy nút, mất mạng) ở việc 7.

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

/** Gõ hết bài phím đang mở: chữ chẵn bằng phím thật (theo vị trí phím), chữ lẻ chạm phím trên màn. */
async function typeLesson(page: Page): Promise<void> {
  const result = page.getByTestId('result');
  for (let i = 0; i < 40 && !(await result.isVisible()); i++) {
    const letter = (await page.getByTestId('typing-letter').textContent())!.trim();
    await expect(page.getByTestId(`qkey-${letter.toLowerCase()}`)).toHaveAttribute('aria-current', 'true');
    const done = await page.getByTestId('game-progress').getAttribute('aria-valuenow');
    if (i % 2 === 0) await page.keyboard.press(`Key${letter}`);
    else await page.getByTestId(`qkey-${letter.toLowerCase()}`).click();
    // Chờ sang lượt sau (hoặc hiện kết quả) rồi mới đọc chữ tiếp, không đọc chữ cũ
    await expect(async () => {
      const now = await page
        .getByTestId('game-progress')
        .getAttribute('aria-valuenow')
        .catch(() => null);
      expect((await result.isVisible()) || now !== done).toBe(true);
    }).toPass();
  }
}

test('Mầm: trang chủ → Luyện Gõ → bài 1 bằng phím thật và chạm phím, 3 sao, về góc thấy bài 2 mở', async ({
  page,
}, info) => {
  await startNewProfile(page, { age: 'mam' });
  await page.getByTestId('open-typing').click();
  await expect(page.getByRole('heading', { name: 'Luyện Gõ', level: 1 })).toBeVisible();
  await expect(page.getByTestId('typing-lesson-typing-l1')).toHaveAttribute('data-state', 'open');
  await expect(page.getByTestId('typing-lesson-typing-l2')).toHaveAttribute('data-state', 'locked');
  await shot(page, info, 'typing-home');

  await page.getByTestId('typing-play').click();
  await expect(page.getByTestId('qwerty-keyboard')).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'typing-lesson');
  await typeLesson(page);

  const result = page.getByTestId('result');
  await expect(result.getByLabel('3 trên 3 sao')).toBeVisible();
  await result.getByRole('button', { name: 'Về Luyện Gõ' }).click();
  await expect(page.getByTestId('typing-lesson-typing-l1')).toHaveAttribute('data-state', 'done');
  await expect(page.getByTestId('typing-lesson-typing-l2')).toHaveAttribute('data-state', 'open');
});

test('Chồi: bật "Đếm giờ" thì bài có đồng hồ, xong bài thấy thời gian và kỷ lục giờ mới', async ({ page }, info) => {
  await startNewProfile(page, { age: 'choi' });
  await page.getByTestId('open-typing').click();
  const clockSwitch = page.getByTestId('typing-clock-switch');
  await expect(clockSwitch).toHaveAttribute('aria-checked', 'false');
  await clockSwitch.click();
  await expect(clockSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('typing-speed')).toHaveCount(0);

  await page.getByTestId('typing-play').click();
  await expect(page.getByTestId('typing-clock')).toContainText('0:00');
  await shot(page, info, 'typing-clock');
  await typeLesson(page);
  const result = page.getByTestId('result');
  await expect(result.getByLabel('3 trên 3 sao')).toBeVisible();
  await expect(result.getByTestId('typing-time')).toContainText('Kỷ lục mới!');
});

test('Cây: Thử thách tốc độ sau bài 1, hết 60 giây thấy từ / phút, độ chính xác, kỷ lục ở góc', async ({
  page,
}, info) => {
  await startNewProfile(page, { age: 'cay' });
  await page.getByTestId('open-typing').click();
  await expect(page.getByTestId('typing-clock-switch')).toHaveCount(0);
  await expect(page.getByTestId('typing-speed-best')).toHaveText('Chưa có kỷ lục');
  // Chưa học phím nào: không mở
  await page.getByTestId('typing-speed').click();
  await expect(page.getByTestId('typing-speed-word')).toHaveCount(0);

  await page.getByTestId('typing-play').click();
  await typeLesson(page);
  await page.getByTestId('result').getByRole('button', { name: 'Về Luyện Gõ' }).click();

  // Đồng hồ giả của trình duyệt: không phải chờ đủ 60 giây thật
  await page.clock.install();
  await page.getByTestId('typing-speed').click();
  const word = page.getByTestId('typing-speed-word');
  await expect(word).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'typing-speed');
  for (let i = 0; i < 10; i++) {
    const letter = (await page.locator('.char.now').textContent())!.trim();
    await page.keyboard.press(`Key${letter.toUpperCase()}`);
    await page.clock.runFor(1000);
  }
  await page.clock.runFor(61_000);
  const result = page.getByTestId('result');
  await expect(result).toContainText('từ / phút');
  await expect(result.getByTestId('typing-speed-record')).toBeVisible();
  await shot(page, info, 'typing-speed-result');
  await result.getByRole('button', { name: 'Về Luyện Gõ' }).click();
  await expect(page.getByTestId('typing-speed-best')).toContainText('Kỷ lục:');
});
