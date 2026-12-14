import { expect, test, type Page } from '@playwright/test';
import { decks } from '@study/content';
import { expectNoHorizontalScroll, muteSpeech, newProfileFreeGame, shot, testIds } from './helpers';

// Dọn Kho Của Byte (phase-2 việc 13.2): vào từ Chơi tự do của đảo IT, đưa thẻ vào giỏ đúng nhóm bằng kéo (chuột như ngón
// tay, Pointer Events), bằng chạm thẻ rồi chạm giỏ, và bằng bàn phím.

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

const topicOf = (id: string) => decks.it.items.find((i) => i.id === id)!.topic!;

/** Kéo thẻ bằng chuột tới giữa giỏ. */
async function drag(page: Page, id: string, topic: string): Promise<void> {
  const from = (await page.getByTestId(`sort-card-${id}`).boundingBox())!;
  const to = (await page.getByTestId(`sort-bin-${topic}`).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
}

test('Chồi: Chơi tự do → Dọn Kho Của Byte, xếp bằng kéo, chạm và bàn phím, xong màn có kết quả', async ({
  page,
}, info) => {
  await newProfileFreeGame(page, 'it', 'sort');
  await expect(page.getByRole('heading', { name: 'Dọn Kho Của Byte' })).toBeVisible();
  await expect(page.locator('[data-testid^="sort-bin-"]').first()).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'sort');

  const ids = await testIds(page, 'sort-card-');
  for (const [i, id] of ids.entries()) {
    const card = page.getByTestId(`sort-card-${id}`);
    if (i % 3 === 0) await drag(page, id, topicOf(id));
    else if (i % 3 === 1) {
      await card.click();
      await page.getByTestId(`sort-bin-${topicOf(id)}`).click();
    } else {
      await card.focus();
      await page.keyboard.press('Enter');
      await page.getByTestId(`sort-bin-${topicOf(id)}`).focus();
      await page.keyboard.press('Enter');
    }
    await expect(card).toBeHidden();
  }

  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('result')).toContainText(`Bạn xếp xong ${ids.length} thẻ, sai 0 lần.`);
  await shot(page, info, 'sort-result');
});
