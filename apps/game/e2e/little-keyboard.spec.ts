import { expect, test, type Page } from '@playwright/test';
import { QWERTY_STAGE_LESSON, decks } from '@study/content';
import {
  editSavedDocs,
  expectNoHorizontalScroll,
  findItem,
  heardItem,
  homeHeading,
  muteSpeech,
  openFreeGame,
  shot,
  startNewProfile,
  waitSaved,
} from './helpers';

// Bàn phím của Mầm trong Mưa Chữ / Viết Lại Từ (phase-2 P2-Q9 (b), P2-Q10 (a), design §2.6): hồ sơ Mầm đã xong chặng QWERTY
// của Luyện gõ thấy QWERTY đủ phím; vùng mưa không bị bàn phím che ở khổ 390 × 844.

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
});

/** Hồ sơ Mầm mới, rồi ghi vào máy như đã có sao bài 17 của Luyện gõ (chơi đủ 17 bài trong E2E quá lâu). */
async function mamWithQwertyDone(page: Page): Promise<void> {
  await startNewProfile(page, { age: 'mam' });
  // Chờ cả cờ đã bỏ qua cảnh mở đầu (lưu gom sau): sửa file trước khi cờ này xuống máy thì mở lại app sẽ hiện lại cảnh mở đầu
  await waitSaved(page, (docs) => docs.length === 1 && docs[0]!.introSeen === true);
  await editSavedDocs(page, (doc) => {
    (doc.levels as Record<string, unknown>)[QWERTY_STAGE_LESSON] = {
      bestStars: 3,
      firstDoneAt: new Date().toISOString(),
    };
  });
  await expect(homeHeading(page)).toBeVisible();
}

/** Gõ một từ bằng cách chạm phím QWERTY trên màn. */
async function tapWord(page: Page, word: string): Promise<void> {
  for (const c of word.toLowerCase()) await page.getByTestId(`qkey-${c}`).click();
}

test('Mưa Chữ (Mầm xong chặng QWERTY): QWERTY không sáng phím, vùng mưa không bị che, gõ trúng hạt', async ({
  page,
}, info) => {
  await mamWithQwertyDone(page);
  await openFreeGame(page, 'en', 'rain');
  await page.getByTestId('rain-start').click();
  const keyboard = page.getByTestId('qwerty-keyboard');
  await expect(keyboard).toBeVisible();
  await expect(page.getByTestId('virtual-keyboard')).toHaveCount(0);
  await expect(keyboard.locator('[aria-current]')).toHaveCount(0);

  const drop = page.getByTestId('rain-drops').locator('li').first();
  await expect(drop).toBeAttached();
  await expect(page.getByTestId('rain-sky').locator('canvas')).toBeVisible();
  const sky = (await page.getByTestId('rain-sky').boundingBox())!;
  const keys = (await keyboard.boundingBox())!;
  const viewport = page.viewportSize()!;
  // Vùng mưa nằm trọn phía trên bàn phím, còn đủ cao để chơi; bàn phím nằm trong màn, không cần cuộn
  expect(sky.y + sky.height).toBeLessThanOrEqual(keys.y);
  expect(sky.height).toBeGreaterThanOrEqual(200);
  expect(keys.y + keys.height).toBeLessThanOrEqual(viewport.height);
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'rain-mam-qwerty');

  const item = findItem('en', (await drop.getAttribute('data-item-id'))!);
  await tapWord(page, item.term);
  await expect(page.getByTestId('rain-score')).toHaveText('1');
  await expect(page.getByTestId('rain-input')).toHaveValue('');
});

test('Viết Lại Từ (Mầm xong chặng QWERTY): gõ bằng phím trên màn và phím thật', async ({ page }, info) => {
  await mamWithQwertyDone(page);
  await openFreeGame(page, 'en', 'write');
  const keyboard = page.getByTestId('qwerty-keyboard');
  await expect(keyboard).toBeVisible();
  await expect(page.getByTestId('virtual-keyboard')).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  // Thẻ đề và ô gõ nằm trên bàn phím; cả bàn phím nằm trong màn
  const keys = (await keyboard.boundingBox())!;
  for (const id of ['write-card', 'write-input']) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(keys.y);
  }
  expect(keys.y + keys.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await shot(page, info, 'write-mam-qwerty');

  const input = page.getByTestId('write-input');
  const item = await heardItem(page, 'en', decks.en.items);
  // Phím thật gõ chữ đầu (ô chỉ đọc, bộ gõ của máy không soạn chữ), phần còn lại chạm trên màn
  await page.keyboard.press(`Key${item.term[0]!.toUpperCase()}`);
  await expect(input).toHaveValue(item.term[0]!);
  await tapWord(page, item.term.slice(1));
  await expect(input).toHaveValue(item.term);
  await page.getByTestId('write-check').click();
  await expect(page.getByTestId('write-done')).toContainText(item.term);
});
