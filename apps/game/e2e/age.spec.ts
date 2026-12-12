import { expect, test, type Page } from '@playwright/test';
import {
  currentSpeech,
  expectNoHorizontalScroll,
  homeHeading,
  muteSpeech,
  openFreeGame,
  openParentSettings,
  playMatch,
  shot,
  startNewProfile,
  waitSaved,
} from './helpers';

// Theo tuổi (ui-redesign việc 6): trang chủ riêng của Mầm (UI-7), Cài đặt hai lớp với nút giữ 2 giây (UI-8), chuỗi ngày của
// Mầm chỉ ở phần của bố mẹ (UI-9).

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

/** Phần tử nằm trọn trong màn đầu (không phải cuộn mới thấy). */
async function expectInFirstScreen(page: Page, testId: string): Promise<void> {
  const box = (await page.getByTestId(testId).boundingBox())!;
  expect(box.y + box.height, testId).toBeLessThanOrEqual(page.viewportSize()!.height);
}

test('Mầm: trang chủ riêng có Tomo + nút Chơi lớn và ba đảo hình lớn trong màn đầu, không chuỗi ngày; Chơi vào nhiệm vụ', async ({
  page,
}, info) => {
  await startNewProfile(page, { age: 'mam' });
  await expect(page.locator('.home-mam')).toBeVisible();
  await expect(page.getByTestId('streak')).toHaveCount(0);
  await expect(page.getByTestId('mission-toggle')).toHaveCount(0);
  await expect(page.getByText('Chọn một hòn đảo để bắt đầu.')).toHaveCount(0);
  const play = page.getByTestId('mission-play');
  await expect(play).toBeVisible();
  // Nút Chơi to theo mật độ Mầm (1,5 × vùng chạm 80 px)
  expect((await play.boundingBox())!.height).toBeGreaterThanOrEqual(120);
  for (const id of ['mission-play', 'island-en', 'island-ja', 'island-it']) await expectInFirstScreen(page, id);
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'after-home-mam');
  await play.click();
  await expect(page.getByRole('button', { name: /Đảo/ }).first()).toBeVisible();
  await expect(homeHeading(page)).toHaveCount(0);
});

test('Cài đặt hai lớp: bé thấy âm thanh và giọng Anh / Mỹ; chạm nhẹ nút bố mẹ thì Tomo nhắc; giữ 2 giây + cổng mới mở; chuỗi Mầm ở đây', async ({
  page,
}, info) => {
  await startNewProfile(page, { age: 'mam' });
  // Một ngày học (Chơi tự do ghi ngày ngay, CC-28) để chuỗi có số
  await openFreeGame(page, 'en', 'match');
  await playMatch(page, { pairs: 3 });
  await expect(page.getByTestId('result')).toBeVisible();
  await waitSaved(page, ([doc]) => (doc?.activeDays.length ?? 0) === 1);
  // Lớp phủ kết quả che thanh trên (ui-redesign việc 3): rời màn bằng nút "Về đảo" của bảng kết quả
  await page.getByTestId('result').getByRole('button', { name: 'Về đảo' }).click();
  await page.getByRole('button', { name: /Bản đồ/ }).click();
  await expect(homeHeading(page)).toBeAttached();
  await expect(page.getByTestId('streak')).toHaveCount(0);

  await page.getByTestId('open-settings').click();
  await expect(page.getByRole('heading', { name: 'Cài đặt' })).toBeVisible();
  await expect(page.getByTestId('settings-sfx')).toBeVisible();
  await expect(page.getByTestId('accent-uk')).toBeVisible();
  for (const id of [
    'settings-parent',
    'age-mam',
    'settings-streak',
    'settings-little-qwerty',
    'open-credits',
    'settings-open-account',
  ]) {
    await expect(page.getByTestId(id)).toHaveCount(0);
  }
  await page.getByTestId('parent-hold').click();
  await expect.poll(async () => (await currentSpeech(page)).map((s) => s.text).join(' ')).toContain('dành cho bố mẹ');
  await expect(page.getByTestId('parent-gate')).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'after-settings-child');

  await openParentSettings(page);
  await expect(page.getByTestId('settings-streak-current')).toHaveText('1 ngày');
  await expect(page.getByTestId('settings-streak-best')).toHaveText('1 ngày');
  await expect(page.getByTestId('age-mam')).toHaveAttribute('aria-pressed', 'true');
  // Công tắc "QWERTY cho Mầm" (phase-2 A-4): mặc định bật; tắt thì lưu vào cài đặt của hồ sơ
  const qwerty = page.getByTestId('settings-little-qwerty');
  await expect(qwerty).toBeChecked();
  await qwerty.uncheck();
  await waitSaved(page, ([doc]) => doc?.settings.littleQwerty === false);
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'after-settings-parent');

  // Đi qua màn con (Nguồn dữ liệu) vẫn mở; về trang chủ rồi vào lại thì khoá
  await page.getByTestId('open-credits').click();
  await page.getByTestId('credits-back').click();
  await expect(page.getByTestId('settings-parent')).toBeVisible();
  await page.getByRole('button', { name: '← Xong' }).click();
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('parent-hold')).toBeVisible();
  await expect(page.getByTestId('settings-parent')).toHaveCount(0);
});

test('Chồi: trang chủ thường vẫn có chuỗi ngày, cũng không có chuỗi trong phần bố mẹ', async ({ page }) => {
  await startNewProfile(page);
  await expect(page.locator('.home-mam')).toHaveCount(0);
  await expect(page.getByTestId('streak')).toBeVisible();
  await page.getByTestId('open-settings').click();
  await openParentSettings(page);
  await expect(page.getByTestId('settings-streak')).toHaveCount(0);
});
