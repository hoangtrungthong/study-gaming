import { expect, test, type Page } from '@playwright/test';
import { REGION_SHAPE, decorFile, phrases, regionDecor, regions, type AgeGroup, type DecorItem } from '@study/content';
import {
  abcHeading,
  currentSpeech,
  editSavedDocs,
  fillProfileForm,
  expectNoHorizontalScroll,
  finishWithWrite,
  homeHeading,
  muteSpeech,
  openIsland,
  playMatch,
  shot,
  startNewProfile,
  waitSaved,
} from './helpers';

// Nhà của Tomo (phase-2 việc 19.5, design §7.2): xong vùng thấy màn nhận đồ, "Bày ngay" mở Nhà ở ô của đồ, bày đồ, tải lại
// vẫn còn; nút trang chủ ẩn với Hạt. Mất mạng ở offline.spec.ts.

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
});

const REGION = 'en-r1';
/** Màn chơi cuối cùng để xong vùng: màn 1 (Ghép Đôi rồi Viết Lại Từ, đã có helper); 5 màn thường còn lại ghi sẵn vào máy. */
const LAST_LEVEL = 'en-r1-l1';
const regionItem: DecorItem = regionDecor(REGION).find((i) => i.source === 'region')!;
const slotName = (id: string): string => decorFile.slots.find((s) => s.id === id)!.nameVi;

/**
 * Ghi vào máy như đã xong các màn thường của vùng `REGION` trừ `LAST_LEVEL` (chơi đủ 6 màn trong E2E quá lâu, như
 * little-keyboard.spec.ts), rồi về trang chủ.
 */
async function seedRegionAlmostDone(page: Page): Promise<void> {
  // Như `regionDone` (progress/decor.ts): 6 màn thường đầu của vùng, không tính màn trùm `<vùng>-l7`
  const others = regions.en
    .find((r) => r.id === REGION)!
    .levels.filter((l) => l.kind !== 'boss' && l.id !== `${REGION}-l7`)
    .slice(0, REGION_SHAPE.levels)
    .map((l) => l.id)
    .filter((id) => id !== LAST_LEVEL);
  await waitSaved(page, (docs) => docs.length === 1);
  await editSavedDocs(page, (doc) => {
    const levels = doc.levels as Record<string, unknown>;
    for (const id of others) levels[id] = { bestStars: 3, firstDoneAt: new Date().toISOString() };
  });
  await expect(homeHeading(page)).toBeVisible();
}

test('Chồi: xong vùng thấy màn nhận đồ, "Bày ngay" mở Nhà ở ô của đồ, bày đồ, tải lại vẫn còn, cất đi được', async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await startNewProfile(page);
  await seedRegionAlmostDone(page);
  // Chưa xong vùng: phòng chưa bày gì, đồ của vùng còn khoá
  await page.getByTestId('open-house').click();
  await expect(page.getByTestId(`house-slot-${regionItem.slot}`)).toHaveAccessibleName(
    `${slotName(regionItem.slot)}: trống`,
  );
  await page.getByTestId(`house-slot-${regionItem.slot}`).click();
  await expect(page.getByTestId(`house-item-${regionItem.id}`)).toHaveAttribute('data-state', 'locked');
  await page.getByTestId('house-back').click();

  await openIsland(page, 'en');
  await page.getByTestId(`level-${LAST_LEVEL}`).click();
  await playMatch(page);
  const result = await finishWithWrite(page, 'en');
  await expect(result.getByLabel('3 trên 3 sao')).toBeVisible();
  // Lượt cho đồ mới: bước tiếp là màn nhận đồ, không phải "Màn tiếp"
  await expect(result.getByTestId('result-next')).toHaveText('Nhận đồ mới');
  await result.getByTestId('result-next').click();

  const reward = page.getByTestId('decor-reward');
  await expect(reward).toBeVisible();
  await expect(reward.getByRole('heading', { name: phrases.decorRewardNew })).toBeVisible();
  await expect(page.getByTestId(`decor-reward-${regionItem.id}`)).toContainText(regionItem.nameVi);
  // Chồi chưa nhận đồ thưởng (nhân đôi ở việc 19.3; chỉ Mầm nhận luôn, D-1)
  await expect(page.locator('[data-testid^="decor-reward-"][data-testid$="-bonus"]')).toHaveCount(0);
  await expect
    .poll(async () => (await currentSpeech(page)).map((s) => s.text))
    .toEqual(expect.arrayContaining([phrases.decorRewardNew, regionItem.nameVi]));
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'decor-reward');

  // "Bày ngay": Nhà mở sẵn ô của đồ vừa nhận, đồ đã có đứng đầu dải đồ
  await page.getByTestId('decor-reward-place').click();
  await expect(page.getByRole('heading', { name: phrases.houseName, level: 1 })).toBeVisible();
  const slot = page.getByTestId(`house-slot-${regionItem.slot}`);
  await expect(slot).toHaveAttribute('aria-pressed', 'true');
  const tray = page.getByTestId('house-tray');
  await expect(tray.getByRole('heading', { name: slotName(regionItem.slot) })).toBeVisible();
  const item = page.getByTestId(`house-item-${regionItem.id}`);
  await expect(item).toHaveAttribute('data-state', 'owned');
  await expect(tray.locator('[data-testid^="house-item-"]').first()).toHaveAttribute(
    'data-testid',
    `house-item-${regionItem.id}`,
  );
  await item.click();
  await expect(slot).toHaveAccessibleName(`${slotName(regionItem.slot)}: ${regionItem.nameVi}`);
  await expect(item).toHaveClass(/placed/);
  await expect(page.getByTestId('house-put-away')).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'house-placed');
  await waitSaved(page, ([doc]) => doc?.decor?.room[regionItem.slot] === regionItem.id);

  // Tải lại: đồ vẫn bày ở ô đó
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await page.getByTestId('open-house').click();
  await expect(slot).toHaveAccessibleName(`${slotName(regionItem.slot)}: ${regionItem.nameVi}`);
  await expect(slot).toHaveClass(/filled/);

  // Cất đi: ô trống lại, tải lại vẫn trống
  await slot.click();
  await page.getByTestId('house-put-away').click();
  await expect(slot).toHaveAccessibleName(`${slotName(regionItem.slot)}: trống`);
  await waitSaved(page, ([doc]) => doc?.decor?.room[regionItem.slot] === undefined);
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await page.getByTestId('open-house').click();
  // Đồ vẫn là "đã có" (gói đã nạp xong) thì ô trống mới là trống thật, không phải lúc chưa nạp gói
  await slot.click();
  await expect(page.getByTestId(`house-item-${regionItem.id}`)).toHaveAttribute('data-state', 'owned');
  await expect(slot).toHaveAccessibleName(`${slotName(regionItem.slot)}: trống`);
});

test('Màn nhận đồ: "Để sau" về đảo; Nhà vẫn có đồ để bày', async ({ page }) => {
  test.setTimeout(60_000);
  await startNewProfile(page);
  await seedRegionAlmostDone(page);
  await openIsland(page, 'en');
  await page.getByTestId(`level-${LAST_LEVEL}`).click();
  await playMatch(page);
  const result = await finishWithWrite(page, 'en');
  await result.getByTestId('result-next').click();
  await page.getByTestId('decor-reward-later').click();
  await expect(page.getByTestId('free-play')).toBeVisible();
  await expect(page.getByTestId(`level-${LAST_LEVEL}`)).toHaveClass(/level-done/);

  await page.getByTestId('island-back').click();
  await page.getByTestId('open-house').click();
  await page.getByTestId(`house-slot-${regionItem.slot}`).click();
  await expect(page.getByTestId(`house-item-${regionItem.id}`)).toHaveAttribute('data-state', 'owned');
});

test('Hồ sơ mới: đồ chưa có hiện khoá, chạm thì Tomo nói cách nhận, không bày được', async ({ page }, info) => {
  await startNewProfile(page);
  await page.getByTestId('open-house').click();
  const slot = page.getByTestId(`house-slot-${regionItem.slot}`);
  await slot.click();
  // Ô chưa có đồ nào: Tomo đọc tên ô và nhắc chơi xong vùng
  await expect
    .poll(async () => (await currentSpeech(page)).map((s) => s.text))
    .toEqual([slotName(regionItem.slot), phrases.houseSlotEmpty]);
  const item = page.getByTestId(`house-item-${regionItem.id}`);
  await expect(item).toHaveAttribute('data-state', 'locked');
  await expect(item).toHaveAccessibleName(`${regionItem.nameVi}, chưa có`);
  // Đồ khoá mang `aria-disabled` nhưng vẫn chạm được (để Tomo nói cách nhận): Playwright coi là "không bật" nên phải `force`
  await item.click({ force: true });
  await expect
    .poll(async () => (await currentSpeech(page)).map((s) => s.text))
    .toEqual([phrases.houseLockedRegion, regions.en.find((r) => r.id === REGION)!.titleVi, phrases.houseLockedTail]);
  await expect(slot).toHaveAccessibleName(`${slotName(regionItem.slot)}: trống`);
  await expect(page.getByTestId('house-put-away')).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'house-empty');
});

test('Hạt: trang chủ không có nút Nhà của Tomo (P2-Q24)', async ({ page }) => {
  // Bản thường chưa có góc chữ cái (file chữ cái còn là bản nháp): Hạt vào trang chủ thường. Khi file được duyệt thì Hạt
  // vào góc chữ cái; ở đâu cũng không có nút Nhà.
  await page.goto('/');
  await fillProfileForm(page, { age: 'hat' });
  await page.getByTestId('intro-skip').click();
  await expect(homeHeading(page).or(abcHeading(page))).toBeVisible();
  await expect(page.getByTestId('open-house')).toHaveCount(0);
});

const OLDER: readonly AgeGroup[] = ['mam', 'choi', 'cay'];
for (const age of OLDER) {
  test(`${age}: trang chủ có nút Nhà của Tomo, mở được Nhà rồi quay lại`, async ({ page }) => {
    await startNewProfile(page, { age });
    await page.getByTestId('open-house').click();
    await expect(page.getByRole('heading', { name: phrases.houseName, level: 1 })).toBeVisible();
    await expect(page.getByTestId('house-room').locator('[data-testid^="house-slot-"]')).toHaveCount(
      decorFile.slots.length,
    );
    // Mầm chỉ hình và giọng, không chữ tên ô (UI-7)
    await expect(page.getByTestId('house-room').locator('.slot-name')).toHaveCount(
      age === 'mam' ? 0 : decorFile.slots.length,
    );
    await page.getByTestId('house-back').click();
    await expect(homeHeading(page)).toBeVisible();
  });
}
