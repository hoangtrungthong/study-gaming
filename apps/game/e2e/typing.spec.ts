import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { PHONE_SIZE, expectNoHorizontalScroll, muteSpeech, shot, startNewProfile, typeLesson } from './helpers';

// Góc Luyện Gõ (phase-2 việc 3, tốc độ việc 4, E2E việc 7). Mất mạng ở offline.spec.ts; Mầm xong chặng QWERTY thấy QWERTY trong Mưa Chữ ở
// little-keyboard.spec.ts.

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
});

/**
 * Ảnh màn bài gõ ở khổ 390 × 844 (khổ điện thoại hẹp nhất): đủ 26 phím chữ, phím nào cũng nằm trọn trong bề ngang màn và
 * không co quá nhỏ, màn không trượt ngang. Trả lại khổ cũ sau khi chụp.
 */
async function shotPhoneKeyboard(page: Page, info: TestInfo, name: string): Promise<void> {
  const before = page.viewportSize()!;
  await page.setViewportSize(PHONE_SIZE);
  try {
    const keys = page.locator('[data-testid^="qkey-"]');
    await expect(keys).toHaveCount(26);
    await expect
      .poll(
        () =>
          keys.evaluateAll(
            (els, width) =>
              els.filter((e) => {
                const r = e.getBoundingClientRect();
                // Phím co quá nhỏ cũng tính là hỏng (P2-Q3: ≈ 36 px một phím ở khổ 390 px)
                return r.left < 0 || r.right > width || r.width < 28;
              }).length,
            PHONE_SIZE.width,
          ),
        { message: 'có phím tràn ra ngoài hoặc co quá nhỏ ở khổ 390 px' },
      )
      .toBe(0);
    await expectNoHorizontalScroll(page);
    await shot(page, info, `${name}-390`);
  } finally {
    await page.setViewportSize(before);
  }
}

test('Mầm: trang chủ → Luyện Gõ → bài 1 bằng phím thật và chạm phím, 3 sao, về góc thấy bài 2 mở', async ({
  page,
}, info) => {
  await startNewProfile(page, { age: 'mam' });
  await page.getByTestId('open-typing').click();
  await expect(page.getByRole('heading', { name: 'Luyện Gõ', level: 1 })).toBeVisible();
  await expect(page.getByTestId('typing-lesson-typing-l1')).toHaveAttribute('data-state', 'open');
  await expect(page.getByTestId('typing-lesson-typing-l2')).toHaveAttribute('data-state', 'locked');
  await shot(page, info, 'typing-home');

  await page.getByTestId('typing-play').click();
  await expect(page.getByTestId('qwerty-keyboard')).toBeVisible();
  await shot(page, info, 'typing-lesson');
  await shotPhoneKeyboard(page, info, 'typing-lesson');
  await typeLesson(page);

  const result = page.getByTestId('result');
  await expect(result.getByLabel('3 trên 3 sao')).toBeVisible();
  await result.getByRole('button', { name: 'Về Luyện Gõ' }).click();
  await expect(page.getByTestId('typing-lesson-typing-l1')).toHaveAttribute('data-state', 'done');
  await expect(page.getByTestId('typing-lesson-typing-l2')).toHaveAttribute('data-state', 'open');
});

test('Chồi: bật "Đếm giờ" thì bài có đồng hồ, xong bài thấy thời gian và kỷ lục giờ mới', async ({ page }, info) => {
  await startNewProfile(page, { age: 'choi' });
  await page.getByTestId('open-typing').click();
  const clockSwitch = page.getByTestId('typing-clock-switch');
  await expect(clockSwitch).toHaveAttribute('aria-checked', 'false');
  await clockSwitch.click();
  await expect(clockSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('typing-speed')).toHaveCount(0);

  await page.getByTestId('typing-play').click();
  await expect(page.getByTestId('typing-clock')).toContainText('0:00');
  await shot(page, info, 'typing-clock');
  await typeLesson(page);
  const result = page.getByTestId('result');
  await expect(result.getByLabel('3 trên 3 sao')).toBeVisible();
  await expect(result.getByTestId('typing-time')).toContainText('Kỷ lục mới!');
});

test('Cây: Thử thách tốc độ sau bài 1, hết 60 giây thấy từ / phút, độ chính xác, kỷ lục ở góc', async ({
  page,
}, info) => {
  await startNewProfile(page, { age: 'cay' });
  await page.getByTestId('open-typing').click();
  await expect(page.getByTestId('typing-clock-switch')).toHaveCount(0);
  await expect(page.getByTestId('typing-speed-best')).toHaveText('Chưa có kỷ lục');
  // Chưa học phím nào: không mở
  await page.getByTestId('typing-speed').click();
  await expect(page.getByTestId('typing-speed-word')).toHaveCount(0);

  await page.getByTestId('typing-play').click();
  await typeLesson(page);
  await page.getByTestId('result').getByRole('button', { name: 'Về Luyện Gõ' }).click();

  // Đồng hồ giả của trình duyệt: không phải chờ đủ 60 giây thật
  await page.clock.install();
  await page.getByTestId('typing-speed').click();
  const word = page.getByTestId('typing-speed-word');
  await expect(word).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'typing-speed');
  for (let i = 0; i < 10; i++) {
    const letter = (await page.locator('.char.now').textContent())!.trim();
    await page.keyboard.press(`Key${letter.toUpperCase()}`);
    await page.clock.runFor(1000);
  }
  await page.clock.runFor(61_000);
  const result = page.getByTestId('result');
  await expect(result).toContainText('từ / phút');
  await expect(result.getByTestId('typing-speed-record')).toBeVisible();
  await shot(page, info, 'typing-speed-result');
  await result.getByRole('button', { name: 'Về Luyện Gõ' }).click();
  await expect(page.getByTestId('typing-speed-best')).toContainText('Kỷ lục:');
});

// Luật sao chung `starsByMistakes` (games/result.ts): không sai 3 sao, sai 1–2 lần 2 sao. Việc 7 ghi "sai một lần vẫn 3 sao":
// test theo luật đang có, chờ chủ sản phẩm quyết (việc E2E không đổi luật).
test('Mầm: gõ sai một lần thì không sang chữ khác, phím đúng vẫn sáng, Tomo đọc lại phím; xong bài 2 sao theo luật sao chung', async ({
  page,
}, info) => {
  await startNewProfile(page, { age: 'mam' });
  await page.getByTestId('open-typing').click();
  await page.getByTestId('typing-play').click();
  await typeLesson(page, { mistakeAt: 1 });

  const result = page.getByTestId('result');
  await expect(result).toContainText('sai 1 lần');
  await expect(result.getByLabel('2 trên 3 sao')).toBeVisible();
  await shot(page, info, 'typing-one-mistake');
  // Có sao là xong bài: bài 2 mở
  await result.getByRole('button', { name: 'Về Luyện Gõ' }).click();
  await expect(page.getByTestId('typing-lesson-typing-l1')).toHaveAttribute('data-state', 'done');
  await expect(page.getByTestId('typing-lesson-typing-l2')).toHaveAttribute('data-state', 'open');
});

test('Hạt: trang chủ không có nút Luyện Gõ (AB-2)', async ({ page }) => {
  // Bản thường chưa có góc chữ cái (file chữ cái còn là bản nháp): Hạt vào trang chủ thường, vẫn không có nút gõ
  await startNewProfile(page, { age: 'hat' });
  await expect(page.getByTestId('island-en')).toBeVisible();
  await expect(page.getByTestId('open-typing')).toHaveCount(0);
});
