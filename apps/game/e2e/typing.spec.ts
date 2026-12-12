import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalScroll, muteSpeech, shot, startNewProfile } from './helpers';

// Kiểm khói góc Luyện Gõ (phase-2 việc 3). E2E đầy đủ (Cây Thử thách tốc độ, Hạt không thấy nút, mất mạng) ở việc 7.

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
