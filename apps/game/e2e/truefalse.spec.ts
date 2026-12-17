import { expect, test, type Page } from '@playwright/test';
import { decks } from '@study/content';
import { expectNoHorizontalScroll, muteSpeech, newProfileFreeGame, shot } from './helpers';

// Đúng / Sai Siêu Tốc (phase-2 việc 12.2): vào từ Chơi tự do, trả lời bằng vuốt (chuột / ngón tay, Pointer Events), bằng nút
// và bằng bàn phím.

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

/** Câu đang hỏi đúng hay sai: từ trên thẻ có nghĩa như nghĩa được ghép không (Chồi hiện cả hình và chữ). */
async function truth(page: Page): Promise<boolean> {
  const term = (await page.getByTestId('truefalse-term').textContent())!.trim();
  const claim = (await page.getByTestId('truefalse-claim').locator('.text').textContent())!.trim();
  return decks.en.items.some((i) => i.term === term && i.meaningVi === claim);
}

/**
 * Vuốt thẻ ngang bằng chuột (sự kiện con trỏ như ngón tay). Lúc đang giữ, thẻ kéo ra ngoài mép màn không được làm trang
 * rộng ra: ở khổ điện thoại, trang tràn ngang thì trình duyệt thu nhỏ trang, nút "Tiếp" sau đó lệch chỗ bấm.
 */
async function swipe(page: Page, right: boolean): Promise<void> {
  const box = (await page.getByTestId('truefalse-card').boundingBox())!;
  const y = box.y + box.height / 2;
  const x = box.x + box.width / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + (right ? 120 : -120), y, { steps: 6 });
  const width = page.viewportSize()!.width;
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth, 'thẻ đang kéo làm trang tràn ngang').toBeLessThanOrEqual(width);
  await page.mouse.up();
}

test('Chồi: Chơi tự do → Đúng Sai Siêu Tốc, trả lời bằng vuốt, nút và bàn phím, xong màn có kết quả', async ({
  page,
}, info) => {
  await newProfileFreeGame(page, 'en', 'truefalse');
  await expect(page.getByRole('heading', { name: 'Đúng Sai Siêu Tốc' })).toBeVisible();
  await expect(page.getByTestId('truefalse-card')).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'truefalse');

  const next = page.getByTestId('truefalse-next');
  for (let i = 0; i < 8; i++) {
    const t = await truth(page);
    if (i === 0) {
      // Vuốt sai hướng: nút đó bị loại, chưa sang câu
      await swipe(page, !t);
      await expect(page.getByTestId(`truefalse-${!t}`)).toBeDisabled();
      await expect(next).toBeHidden();
    }
    if (i % 3 === 0) await swipe(page, t);
    else if (i % 3 === 1) await page.getByTestId(`truefalse-${t}`).click();
    else {
      await page.getByTestId(`truefalse-${t}`).focus();
      await page.keyboard.press('Enter');
    }
    await expect(page.getByTestId('knowledge-card')).toBeVisible();
    if (i === 0) await shot(page, info, 'truefalse-solved');
    await next.click();
  }

  const result = page.getByTestId('result');
  await expect(result).toBeVisible();
  await expect(result).toContainText('sai 1 lần');
  await expect(result.getByLabel('2 trên 3 sao')).toBeVisible();
});
