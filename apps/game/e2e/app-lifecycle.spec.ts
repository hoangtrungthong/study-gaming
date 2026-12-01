import { expect, test, type Page } from '@playwright/test';
import { findItem, muteSpeech, newProfileFreeGame, shot } from './helpers';

// Spec mvp-android: bộ gõ soạn chữ Latin (Gboard) và app / tab bị ẩn giữa ván. Phần chỉ có trên máy thật (nút Back của
// Android, plugin Capacitor) nằm ở checklist máy thật của docs/mobile-app.md.

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

async function startRain(page: Page) {
  await newProfileFreeGame(page, 'en', 'rain');
  await page.getByTestId('rain-start').click();
  const drop = page.getByTestId('rain-drops').locator('li').first();
  await expect(drop).toBeAttached();
  return findItem('en', (await drop.getAttribute('data-item-id'))!);
}

/** Đặt trạng thái ẩn / hiện của trang như khi chuyển tab, bấm Home hay khoá màn. */
async function setVisibility(page: Page, state: 'hidden' | 'visible') {
  await page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
}

test('Mưa Chữ tiếng Anh với bộ gõ đang soạn chữ (như Gboard): chấm ngay khi gõ xong, ô gõ được xoá', async ({
  page,
}) => {
  const item = await startRain(page);
  const input = page.getByTestId('rain-input');
  // Gboard: chữ đang gõ có gạch chân (composition) tới khi bấm cách / OK
  await input.evaluate((el: HTMLInputElement, word) => {
    el.dispatchEvent(new CompositionEvent('compositionstart', { data: '' }));
    el.value = word;
    el.dispatchEvent(new InputEvent('input', { data: word, isComposing: true }));
  }, item.term);
  await expect(page.getByTestId('rain-score')).toHaveText('1');
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
});

test('ẩn tab giữa Mưa Chữ: dừng đọc, mưa dừng; quay lại thì bấm "Chơi tiếp" mới chơi', async ({ page }, info) => {
  await startRain(page);
  await setVisibility(page, 'hidden');
  await setVisibility(page, 'visible');
  const dialog = page.getByTestId('game-hold-resume');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Chơi tiếp');
  await shot(page, info, 'rain-resume');
  const time = await page.getByTestId('rain-hud').getByLabel('Thời gian còn lại').textContent();
  await page.waitForTimeout(1500);
  // Đồng hồ đứng yên khi đang chờ "Chơi tiếp"
  await expect(page.getByTestId('rain-hud').getByLabel('Thời gian còn lại')).toHaveText(time!);
  await page.getByTestId('hold-stay').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('rain-hud').getByLabel('Thời gian còn lại')).not.toHaveText(time!);
});
