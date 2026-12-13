import { expect, test, type Locator, type Page } from '@playwright/test';
import { decks } from '@study/content';
import { expectNoHorizontalScroll, muteSpeech, newProfileFreeGame, shot } from './helpers';

// Thư Viện Bay (phase-2 việc 13.1): vào từ Chơi tự do của đảo tiếng Anh, chạm sách cùng nhóm chủ đề. Sách bay liên tục nên
// chạm bằng bàn phím (focus thấy được làm sách đứng yên thành hàng) hoặc bật giảm chuyển động rồi bấm chuột.

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

const topicOfItem = (id: string) => decks.en.items.find((i) => i.id === id)!.topic;

/**
 * Sách của lượt chia theo nhóm cần tìm. Trả locator theo id (không theo vị trí): sách chạm đúng bị gỡ khỏi trời, locator theo
 * vị trí sẽ trỏ sang cuốn khác.
 */
async function shelfBooks(page: Page): Promise<{ targets: Locator[]; others: Locator[] }> {
  const topic = await page.getByTestId('library-topic').getAttribute('data-topic');
  const ids = await page
    .locator('[data-testid^="library-book-"]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')!.slice('library-book-'.length)));
  const targets: Locator[] = [];
  const others: Locator[] = [];
  for (const id of ids) (topicOfItem(id) === topic ? targets : others).push(page.getByTestId(`library-book-${id}`));
  return { targets, others };
}

async function press(book: Locator): Promise<void> {
  await book.focus();
  await book.press('Enter');
}

test('Chồi: Chơi tự do → Thư Viện Bay, chạm sách bằng bàn phím khi sách đang bay, xong màn có kết quả', async ({
  page,
}, info) => {
  await newProfileFreeGame(page, 'en', 'library');
  await expect(page.getByRole('heading', { name: 'Thư Viện Bay' })).toBeVisible();
  await expect(page.getByTestId('library-sky')).not.toHaveClass(/still/);
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'library');

  const result = page.getByTestId('result');
  for (let round = 0; round < 4; round++) {
    const { targets, others } = await shelfBooks(page);
    if (round === 0) {
      // Chạm nhầm: sách bị loại, chưa xong lượt
      await press(others[0]!);
      await expect(others[0]!).toBeDisabled();
    }
    for (const [i, book] of targets.entries()) {
      await press(book);
      if (round === 0 && i === 0) await shot(page, info, 'library-shelf');
    }
    if (round < 3) await expect(page.locator('.slot.filled')).toHaveCount(0);
  }

  await expect(result).toBeVisible();
  await expect(result).toContainText('chạm nhầm 1 lần');
  await expect(result.getByLabel('2 trên 3 sao')).toBeVisible();
});

test('giảm chuyển động: sách đứng yên thành hàng, bấm chuột được', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await newProfileFreeGame(page, 'en', 'library');
  await expect(page.getByTestId('library-sky')).toHaveClass(/still/);
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'library-still');
  const { targets } = await shelfBooks(page);
  for (const book of targets) await book.click();
  await expect(page.locator('.slot.filled')).toHaveCount(0);
});
