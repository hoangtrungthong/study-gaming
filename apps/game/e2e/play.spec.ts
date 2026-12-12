import { expect, test } from '@playwright/test';
import {
  findItem,
  homeHeading,
  muteSpeech,
  newProfileFreeGame,
  openFreeGame,
  openParentSettings,
  passParentGate,
  playMatch,
  shot,
  startNewProfile,
  typedAnswer,
  waitSaved,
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

test('Cài đặt: giọng tiếng Anh mặc định Anh (UK), đổi sang Mỹ (US) thì giọng đọc đổi và tải lại vẫn giữ', async ({
  page,
}, info) => {
  await startNewProfile(page);
  await page.getByTestId('open-settings').click();
  const uk = page.getByTestId('accent-uk');
  const us = page.getByTestId('accent-us');
  await expect(uk).toHaveAttribute('aria-pressed', 'true');
  const lastVoice = () => page.evaluate(() => (window as unknown as { __lastVoice?: string }).__lastVoice);
  const previewEnglish = async () => {
    // Xoá giọng của câu đọc trước (vd. câu chào "Hello?" ở cảnh mở đầu) để chắc giọng kiểm là của "Nghe thử".
    await page.evaluate(() => ((window as unknown as { __lastVoice?: string }).__lastVoice = undefined));
    await page
      .locator('.voice', { has: page.locator('#voice-en') })
      .getByRole('button', { name: /Nghe thử/ })
      .click();
  };
  // Nút nghe thử giọng nằm ở phần của bố mẹ; nút giọng Anh / Mỹ ở lớp bé (UI-8)
  await openParentSettings(page);
  // Bản build test không có file tạo sẵn: giọng của máy đọc theo accent.
  await previewEnglish();
  await expect.poll(lastVoice).toBe('en-GB');

  await us.click();
  await expect(us).toHaveAttribute('aria-pressed', 'true');
  await previewEnglish();
  await expect.poll(lastVoice).toBe('en-US');
  await shot(page, info, 'settings-accent');

  await waitSaved(page, ([doc]) => doc?.settings.englishAccent === 'us');
  await page.reload();
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('accent-us')).toHaveAttribute('aria-pressed', 'true');
});

test('Cài đặt: chọn nhóm Mầm thì Ghép Đôi chỉ còn 3 cặp, nút chính to theo mật độ trẻ nhỏ (UI-7)', async ({
  page,
}, info) => {
  await startNewProfile(page);
  // Hồ sơ mặc định là Chồi: mật độ gốc, nút chính cao 64 px
  await expect(page.locator('html')).toHaveAttribute('data-age', 'choi');
  await page.getByTestId('open-settings').click();
  await openParentSettings(page);
  await page.getByTestId('age-mam').click();
  // Đổi nhóm tuổi phải qua cổng phụ huynh (CC-27).
  await passParentGate(page);
  await expect(page.getByTestId('age-mam')).toHaveAttribute('aria-pressed', 'true');
  await shot(page, info, 'settings');
  await expect(page.locator('html')).toHaveAttribute('data-age', 'mam');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--touch').trim())).toBe(
    '80px',
  );
  await page.getByRole('button', { name: '← Xong' }).click();
  await openFreeGame(page, 'ja', 'match');
  await expect(page.locator('[data-testid^="left-"]')).toHaveCount(3);
});

test('Nguồn dữ liệu: màn riêng mở từ Cài đặt, link giấy phép chỉ mở sau cổng phụ huynh (CC-22, CS-Q17)', async ({
  page,
  context,
}) => {
  // Không tải trang ngoài thật: chỉ cần biết tab mới mở đúng địa chỉ
  await context.route('https://creativecommons.org/**', (route) => route.fulfill({ body: 'ok' }));
  await startNewProfile(page);
  await page.getByTestId('open-settings').click();
  await openParentSettings(page);
  await page.getByTestId('open-credits').click();
  await expect(page.getByTestId('credit-kanjivg')).toContainText('KanjiVG của Ulrich Apel');
  await page.getByTestId('license-kanjivg').click();
  await expect(page.getByTestId('parent-gate')).toBeVisible();
  await expect.poll(() => context.pages().length).toBe(1);
  const popup = context.waitForEvent('page');
  await passParentGate(page);
  expect((await popup).url()).toContain('creativecommons.org/licenses/by-sa/3.0');
  await page.getByTestId('credits-back').click();
  await expect(page.getByTestId('open-credits')).toBeVisible();
});
