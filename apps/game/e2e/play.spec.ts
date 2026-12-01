import { expect, test } from '@playwright/test';
import {
  findItem,
  homeHeading,
  muteSpeech,
  newProfileFreeGame,
  openFreeGame,
  playMatch,
  shot,
  startNewProfile,
  typedAnswer,
  passParentGate,
} from './helpers';

// Hồ sơ mới chỉ mở màn 1 của mỗi đảo (Ghép Đôi): Chơi tự do dùng từ của màn 1.

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

test('Ghép Đôi: ghép hết các cặp thì hiện kết quả 3 sao và thẻ kiến thức song ngữ', async ({ page }, info) => {
  await startNewProfile(page);
  await expect(homeHeading(page)).toBeVisible();
  await shot(page, info, 'home');

  await openFreeGame(page, 'en', 'match');
  await playMatch(page, {
    afterFirst: async (id) => {
      await expect(page.getByTestId('knowledge-card')).toContainText(findItem('en', id).meaningVi);
      await shot(page, info, 'match-card');
    },
  });
  const result = page.getByTestId('result');
  await expect(result).toBeVisible();
  await expect(result.getByLabel('3 trên 3 sao')).toBeVisible();
});

test('Ghép Đôi: ghép sai thì không được tính và bị trừ sao', async ({ page }) => {
  await newProfileFreeGame(page, 'it', 'match');
  await playMatch(page, { mistake: true });
  await expect(page.getByTestId('result').getByLabel('2 trên 3 sao')).toBeVisible();
});

for (const subject of ['ja', 'en'] as const) {
  test(`Mưa Chữ (${subject}): gõ đúng từ trên hạt mưa thì được điểm`, async ({ page }, info) => {
    await newProfileFreeGame(page, subject, 'rain');
    await page.getByTestId('rain-start').click();

    const drop = page.getByTestId('rain-drops').locator('li').first();
    await expect(drop).toBeAttached();
    const id = (await drop.getAttribute('data-item-id'))!;
    await shot(page, info, `rain-${subject}`);

    const input = page.getByTestId('rain-input');
    await input.pressSequentially(typedAnswer(subject, findItem(subject, id)), { delay: 20 });
    await expect(page.getByTestId('rain-score')).toHaveText('1');
    await expect(input).toHaveValue('');
  });
}

test('Cài đặt: chọn nhóm Mầm thì Ghép Đôi chỉ còn 3 cặp', async ({ page }, info) => {
  await startNewProfile(page);
  await page.getByTestId('open-settings').click();
  await page.getByTestId('age-mam').click();
  // Đổi nhóm tuổi phải qua cổng phụ huynh (CC-27).
  await passParentGate(page);
  await expect(page.getByTestId('age-mam')).toHaveAttribute('aria-pressed', 'true');
  await shot(page, info, 'settings');
  await page.getByRole('button', { name: '← Xong' }).click();
  await openFreeGame(page, 'ja', 'match');
  await expect(page.locator('[data-testid^="left-"]')).toHaveCount(3);
});

test('Cài đặt: link nguồn dữ liệu (KanjiVG) chỉ mở sau cổng phụ huynh (CC-22)', async ({ page, context }) => {
  // Không tải trang ngoài thật: chỉ cần biết tab mới mở đúng địa chỉ
  await context.route('https://kanjivg.tagaini.net/**', (route) => route.fulfill({ body: 'ok' }));
  await startNewProfile(page);
  await page.getByTestId('open-settings').click();
  await page.getByTestId('link-kanjivg').click();
  await expect(page.getByTestId('parent-gate')).toBeVisible();
  await expect.poll(() => context.pages().length).toBe(1);
  const popup = context.waitForEvent('page');
  await passParentGate(page);
  expect((await popup).url()).toContain('kanjivg.tagaini.net');
});
