import { expect, test } from '@playwright/test';
import { phrases } from '@study/content';
import {
  currentSpeech,
  editSavedDocs,
  expectNoHorizontalScroll,
  finishWithWrite,
  muteSpeech,
  openIsland,
  playListen,
  playMatch,
  shot,
  startNewProfile,
  waitSaved,
} from './helpers';

// Đèn Năng Lượng (spec engagement, Yêu cầu 4): Cây có 5 đèn, mỗi từ sai ở màn mới tắt một đèn lúc xong màn; hết đèn thì màn
// chưa xong tạm khoá, Tomo nhắc ôn; xong phần 1 của một lượt ôn thì nạp đầy.

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
});

const NOW = new Date('2026-03-02T12:00:00');

test('Cây: sai ở màn mới thì hết đèn, màn chưa xong tạm khoá, ôn một lượt thì nạp đầy', async ({ page }, info) => {
  await page.clock.setFixedTime(NOW);
  await startNewProfile(page, { age: 'cay' });
  await waitSaved(page, (docs) => docs.length === 1);
  // Còn 1 đèn (như đã sai 4 từ trước đó trong ngày)
  const at = NOW.toISOString();
  await editSavedDocs(page, (doc) => {
    doc.energy = { lamps: 1, at, updatedAt: at, updatedBy: 'e2e' };
  });
  await expect(page.getByTestId('energy-lamps')).toHaveAccessibleName('Đèn Năng Lượng còn 1 trên 5');

  await openIsland(page, 'en');
  await expect(page.getByTestId('energy-lamps')).toHaveAttribute('data-lamps', '1');
  await page.getByTestId('level-en-r1-l1').click();
  await expect(page.getByTestId('game-hud').getByTestId('energy-lamps')).toHaveAttribute('data-lamps', '1');
  await playMatch(page, { pairs: 5, mistake: true });
  const result = await finishWithWrite(page, 'en');
  await expect(result.getByTestId('result-energy')).toContainText('Bạn mất 1 Đèn Năng Lượng.');
  await expect(result.getByTestId('result-energy')).toContainText(phrases.energyEmpty);
  // Màn sau chưa xong: không mời "Màn tiếp"
  await expect(result.getByTestId('result-next')).toHaveCount(0);
  await shot(page, info, 'energy-lost');
  await waitSaved(page, ([doc]) => doc?.energy?.lamps === 0 && Object.keys(doc.srs).length > 0);

  // Từ vừa gặp đến hạn ôn ngay hôm nay (để có lượt ôn mà không đổi giờ, đèn không tự hồi)
  await editSavedDocs(page, (doc) => {
    for (const card of Object.values(doc.srs as Record<string, { due: string }>)) card.due = '2026-03-02';
  });
  await expect(page.getByTestId('home-energy-empty')).toContainText(phrases.energyEmpty);
  await openIsland(page, 'en');
  await expect(page.getByTestId('energy-empty')).toBeVisible();
  await page.getByTestId('level-en-r1-l2').click();
  // Tomo đọc câu ngắn khi chạm (chắc chắn đã xử lý lượt chạm) và vẫn ở bản đồ
  await expect.poll(async () => (await currentSpeech(page)).map((s) => s.text)).toEqual([phrases.energyEmptyTap]);
  await expect(page.getByTestId('tomo-says')).toHaveText('');
  await expect(page.getByTestId('game-hud')).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'energy-empty');
  // Màn đã xong vẫn chơi lại được
  await page.getByTestId('level-en-r1-l1').click();
  await expect(page.getByRole('heading', { name: 'Ghép Đôi' })).toBeVisible();
  await page.getByTestId('game-back').click();

  // Ôn từ lời nhắc: xong phần 1 thì nạp đầy
  await page.getByTestId('energy-review').click();
  await expect(page.getByRole('heading', { name: 'Nghe Chọn' })).toBeVisible();
  await expect(page.getByTestId('game-hud').getByTestId('energy-lamps')).toHaveCount(0);
  await playListen(page, 'en');
  await expect(result.getByTestId('result-energy')).toHaveText(`🔋 ${phrases.energyRefilled}`);
  await shot(page, info, 'energy-refilled');
  await waitSaved(page, ([doc]) => doc?.energy?.lamps === 5);
  await result.getByRole('button', { name: 'Về đảo' }).click();
  await expect(page.getByTestId('energy-lamps')).toHaveAttribute('data-lamps', '5');
  await expect(page.getByTestId('energy-empty')).toHaveCount(0);
});
