import { expect, test, type Page } from '@playwright/test';
import { emptyCounters, phrases } from '@study/content';
import {
  editSavedDocs,
  expectNoHorizontalScroll,
  fillProfileForm,
  homeHeading,
  muteSpeech,
  passParentGate,
  shot,
  startNewProfile,
  waitSaved,
} from './helpers';

// Bảng tuần gia đình + chính mình (spec engagement, Yêu cầu 5): mọi hồ sơ trên máy một dòng với Hạt Sáng tuần này, dòng của
// hồ sơ đang chơi có tuần trước; Hạt chỉ thấy thanh. Chỉ đọc gói trên máy, không gọi máy chủ.

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
});

// Thứ Tư: tuần này từ 2026-12-14, tuần trước từ 2026-12-07
const NOW = new Date('2026-12-16T12:00:00');

const rows = (page: Page) => page.locator('[data-testid^="week-row-"]');
const row = (page: Page, name: string) => rows(page).filter({ hasText: name });

async function addProfile(page: Page, age: 'mam' | 'hat', nickname: string): Promise<void> {
  await page.getByTestId('switch-profile').click();
  await page.getByTestId('profile-add').click();
  await fillProfileForm(page, { age, avatar: 'dog', nickname });
  await page.getByTestId('intro-skip').click();
  await expect(homeHeading(page)).toBeVisible();
}

/** Mã hồ sơ có biệt danh `nickname`, đọc ở màn chọn hồ sơ (mở từ trang chủ rồi quay lại). */
async function profileIdOf(page: Page, nickname: string): Promise<string> {
  await page.getByTestId('switch-profile').click();
  const testId = await page.getByRole('button', { name: new RegExp(`^${nickname},`) }).getAttribute('data-testid');
  await page.getByTestId('picker-back').click();
  await expect(homeHeading(page)).toBeVisible();
  return testId!.replace(/^profile-/, '');
}

async function openBoard(page: Page): Promise<void> {
  await page.getByTestId('open-week-board').click();
  await expect(page.getByRole('heading', { name: phrases.weekBoardName, level: 1 })).toBeVisible();
}

test('hai hồ sơ: mỗi hồ sơ một dòng; dòng của mình có tuần trước; Hạt chỉ thấy thanh; không gọi máy chủ', async ({
  page,
}, info) => {
  const api: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/')) api.push(r.url());
  });
  await page.clock.setFixedTime(NOW);
  await startNewProfile(page, { nickname: 'An' });
  await addProfile(page, 'mam', 'Bin');
  await waitSaved(page, (docs) => docs.length === 2);
  // Điểm có sẵn (như đã chơi ở máy khác rồi đồng bộ về), gán theo mã hồ sơ: An 30 tuần này + 12 tuần trước, Bin 60 tuần này
  const xp = {
    [await profileIdOf(page, 'An')]: { '2026-12-14': 30, '2026-12-08': 12 },
    [await profileIdOf(page, 'Bin')]: { '2026-12-16': 60 },
  };
  await editSavedDocs(page, (doc) => {
    const points = xp[doc.profileId as string];
    if (!points) throw new Error(`hồ sơ lạ ${String(doc.profileId)}`);
    // Thêm bộ đếm của một máy khác, giữ nguyên bộ đếm của máy này
    doc.byDevice = { ...(doc.byDevice as object), 'e2e-dev': { ...emptyCounters(), xp: points } };
  });
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('open-week-board')).toBeVisible();
  await shot(page, info, 'home-week-board-entry');

  // Bin (Mầm) đang chơi: thấy số, dòng của mình có "Tuần trước: 0"
  await openBoard(page);
  await expect(rows(page)).toHaveCount(2);
  await expect(row(page, 'Bin').getByTestId('week-points')).toContainText('60');
  await expect(row(page, 'Bin').getByTestId('week-last')).toHaveText('Tuần trước: 0');
  await expect(row(page, 'An').getByTestId('week-points')).toContainText('30');
  await expect(row(page, 'An').getByTestId('week-last')).toHaveCount(0);
  await expect(row(page, 'An')).toHaveAttribute('data-share', '0.50');
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'week-board-mam');
  await page.getByTestId('week-board-back').click();
  await expect(homeHeading(page)).toBeVisible();

  // Đổi sang An (Chồi, qua cổng phụ huynh): dòng của An có tuần trước 12
  await page.getByTestId('switch-profile').click();
  await page.getByRole('button', { name: /^An,/ }).click();
  await passParentGate(page);
  await expect(page.getByTestId('switch-profile')).toHaveAttribute('aria-label', /đang chơi: An$/);
  await openBoard(page);
  await expect(row(page, 'An').getByTestId('week-last')).toHaveText('Tuần trước: 12');
  await expect(row(page, 'Bin').getByTestId('week-last')).toHaveCount(0);
  await expect(row(page, 'An')).toHaveClass(/mine/);
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'week-board');
  await page.getByTestId('week-board-back').click();
  await expect(homeHeading(page)).toBeVisible();

  // Hạt (trang chủ thường khi chưa có góc chữ cái): chỉ thanh, không số
  await addProfile(page, 'hat', 'Hi');
  await openBoard(page);
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByTestId('week-points')).toHaveCount(0);
  await expect(page.getByTestId('week-last')).toHaveCount(0);
  await expect(row(page, 'Bin')).toHaveAttribute('data-share', '1.00');
  await expect(row(page, 'Hi')).toHaveAttribute('data-share', '0.00');
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'week-board-hat');
  await page.getByTestId('week-board-back').click();
  await expect(homeHeading(page)).toBeVisible();

  expect(api).toEqual([]);
});
