import { expect, test, type Page } from '@playwright/test';
import {
  expectNoHorizontalScroll,
  fillProfileForm,
  muteSpeech,
  openFreeGame,
  openParentSettings,
  passParentGate,
  shot,
  startNewProfile,
  waitSaved,
} from './helpers';

// Góc phụ huynh (phase-2 P2-E, việc 18.5): vào qua cổng của Cài đặt (UI-8), đặt giới hạn giờ cho Mầm (P2-Q31) với đồng hồ
// giả, hết giờ thì ra cổng; đổi hồ sơ từ trẻ nhỏ sang nhóm lớn phải qua cổng, giữa trẻ nhỏ thì không (P2-Q33).

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

/** Hồ sơ đang chơi theo nhãn của nút đổi hồ sơ (trang chủ Mầm chỉ hiện hình, tên nằm trong nhãn). */
async function expectActive(page: Page, nickname: string): Promise<void> {
  await expect(page.getByTestId('switch-profile')).toHaveAttribute('aria-label', new RegExp(`đang chơi: ${nickname}$`));
}

/** Từ trang chủ mở Góc phụ huynh: Cài đặt → giữ nút bố mẹ + cổng → nút Góc phụ huynh. */
async function openCorner(page: Page): Promise<void> {
  await page.getByTestId('open-settings').click();
  await openParentSettings(page);
  await page.getByTestId('open-parent-corner').click();
  await expect(page.getByTestId('parent-corner')).toBeVisible();
}

test('Mầm: vào Góc phụ huynh qua cổng, đặt 10 phút mỗi ngày; chơi đủ 10 phút thì lớp nghỉ và cổng phụ huynh', async ({
  page,
}, info) => {
  await page.clock.install({ time: new Date('2026-03-02T09:00:00') });
  await startNewProfile(page, { age: 'mam' });
  await openCorner(page);
  for (const id of ['parent-report', 'parent-time', 'parent-profile', 'parent-ad-free']) {
    await expect(page.getByTestId(id)).toBeVisible();
  }
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'parent-corner');
  await page.getByTestId('parent-limit').selectOption('10');
  await waitSaved(page, ([doc]) => doc?.settings.playLimit === 10);

  await page.getByTestId('parent-corner-back').click();
  await page.getByRole('button', { name: '← Xong' }).click();
  await openFreeGame(page, 'en', 'match');
  await expect(page.getByTestId('play-rest')).toHaveCount(0);
  // Đồng hồ giả chạy 10 phút trong màn chơi
  await page.clock.runFor(10 * 60_000);
  await expect(page.getByTestId('play-rest')).toBeVisible();
  await page.getByTestId('rest-ask').click();
  await expect(page.getByTestId('parent-gate')).toBeVisible();
  await passParentGate(page);
  await expect(page.getByTestId('play-rest')).toHaveCount(0);
});

test('đổi hồ sơ: Mầm sang Cây phải qua cổng (Thôi thì ở lại); Cây sang Mầm, Mầm ↔ Hạt không cần cổng', async ({
  page,
}) => {
  await startNewProfile(page, { age: 'mam', nickname: 'Na' });
  const addProfile = async (age: 'cay' | 'hat', nickname: string) => {
    await page.getByTestId('switch-profile').click();
    await page.getByTestId('profile-add').click();
    await fillProfileForm(page, { age, avatar: 'dog', nickname });
    await page.getByTestId('intro-skip').click();
    await expectActive(page, nickname);
  };
  const pick = async (nickname: string) => {
    await page.getByTestId('switch-profile').click();
    await page.getByRole('button', { name: new RegExp(`^${nickname},`) }).click();
  };
  await addProfile('hat', 'Hi');
  await addProfile('cay', 'Bo');

  // Cây → Mầm: không cổng
  await pick('Na');
  await expectActive(page, 'Na');
  // Mầm → Cây: cổng; Thôi thì vẫn ở màn chọn hồ sơ, hồ sơ không đổi
  await pick('Bo');
  await expect(page.getByTestId('parent-gate')).toBeVisible();
  await page.getByTestId('gate-cancel').click();
  await expect(page.getByTestId('parent-gate')).toHaveCount(0);
  await page.getByRole('button', { name: /^Bo,/ }).click();
  await passParentGate(page);
  await expectActive(page, 'Bo');
  // Cây → Hạt → Mầm → Hạt: không cổng
  for (const nickname of ['Hi', 'Na', 'Hi']) {
    await pick(nickname);
    await expect(page.getByTestId('parent-gate')).toHaveCount(0);
    await expectActive(page, nickname);
  }
});
