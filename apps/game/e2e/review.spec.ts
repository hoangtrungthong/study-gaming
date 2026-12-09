import { expect, test, type Page } from '@playwright/test';
import { phrases } from '@study/content';
import {
  WRITE_NEXT,
  finishWithWrite,
  homeHeading,
  muteSpeech,
  openFreeGame,
  openIsland,
  playListen,
  playMatch,
  playWrite,
  reviewRunsOf,
  savedDocs,
  shot,
  startNewProfile,
  waitSaved,
  type SavedDoc,
} from './helpers';

// Ôn tập lặp lại ngắt quãng (spec review-srs): thẻ đến hạn theo ngày, lượt ôn nhiều phần, xoay trò, chỗ vào ôn.

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
});

/** Giữa ngày theo giờ máy: không đổi ngày dù múi giờ máy chạy test là gì. */
const noon = (day: string) => new Date(`${day}T12:00:00`);

/** Sang ngày khác: đổi đồng hồ rồi tải lại (app tính "hôm nay" lúc mở màn). */
async function goToDay(page: Page, day: string): Promise<void> {
  await page.clock.setFixedTime(noon(day));
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
}

const cardsOf = (doc: SavedDoc | undefined) => Object.values(doc?.srs ?? {});

test('Chồi: thẻ đến hạn hôm sau; lượt ôn 2 phần khác trò; task ôn xong ở phần 1; lượt sau bắt đầu trò khác', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(noon('2026-03-02'));
  await startNewProfile(page);
  await openIsland(page, 'en');
  // Hôm nay chưa có thẻ đến hạn: nút "Ôn" khoá, chạm thì Tomo nói lý do
  const review = page.getByTestId('island-review');
  await expect(review).toHaveAttribute('data-state', 'none');
  await review.click();
  await expect(page.getByTestId('tomo-says')).toContainText(phrases.reviewNone);

  // Màn 1: các từ gặp lần đầu có thẻ ôn, đến hạn ngày mai
  await page.getByTestId('level-en-r1-l1').click();
  await playMatch(page);
  await finishWithWrite(page, 'en');
  await waitSaved(page, ([doc]) => cardsOf(doc).length > 0 && cardsOf(doc).every((c) => c.due === '2026-03-03'));
  const cards = cardsOf((await savedDocs(page))[0]).length;

  // Hôm sau: nhiệm vụ có task ôn với trò phần 1 và số từ; nút "Ôn" trên bản đồ có số thẻ
  await goToDay(page, '2026-03-03');
  const task = page.getByTestId('mission-task-review:2026-03-03');
  await expect(task).toContainText(`Ôn tập · Nghe Chọn · ${cards} từ`);
  await shot(page, info, 'review-mission');
  await openIsland(page, 'en');
  await expect(review).toHaveAttribute('data-state', 'open');
  await expect(review).toHaveAccessibleName(`Ôn tập, ${cards} từ đến hạn`);
  await shot(page, info, 'review-island');

  // Phần 1: trò nhận ra (Nghe Chọn); bảng kết quả mời "Tiếp: Mưa Chữ"
  await review.click();
  await expect(page.getByRole('heading', { name: 'Nghe Chọn' })).toBeVisible();
  await playListen(page, 'en');
  const result = page.getByTestId('result');
  await expect(result.getByTestId('result-next')).toHaveText('Tiếp: Mưa Chữ');
  await shot(page, info, 'review-part1-result');
  await waitSaved(page, ([doc]) => doc !== undefined && reviewRunsOf(doc) === 1);

  // Dừng sau phần 1 vẫn tính là đã ôn: task ôn của nhiệm vụ xong
  await result.getByRole('button', { name: 'Về đảo' }).click();
  await page.getByRole('button', { name: '← Bản đồ' }).click();
  await expect(task).toHaveClass(/done/);
  await waitSaved(page, ([doc]) => cardsOf(doc).every((c) => c.step === 1 && c.due === '2026-03-06'));

  // 3 ngày sau: thẻ lại đến hạn; lượt thứ 2 bắt đầu bằng trò khác (Ghép Đôi), phần 2 là Viết Lại Từ
  await goToDay(page, '2026-03-06');
  await openIsland(page, 'en');
  await review.click();
  await expect(page.getByRole('heading', { name: 'Ghép Đôi' })).toBeVisible();
  await playMatch(page, { pairs: Math.min(4, cards) });
  await expect(result.getByTestId('result-next')).toHaveText(WRITE_NEXT);
  await result.getByTestId('result-next').click();
  await expect(page.getByRole('heading', { name: 'Viết Lại Từ' })).toBeVisible();
  await shot(page, info, 'review-part2');
  await playWrite(page, 'en');
  await expect(result).toBeVisible();
  await expect(result.getByTestId('result-next')).toHaveCount(0);
  await waitSaved(page, ([doc]) => doc !== undefined && reviewRunsOf(doc) === 2);
});

test('Mầm: lượt ôn chỉ 1 phần (trò nhận ra), không có "Tiếp"', async ({ page }, info) => {
  await page.clock.setFixedTime(noon('2026-03-02'));
  await startNewProfile(page, { age: 'mam' });
  // Chơi tự do cũng tạo thẻ ôn (SR-Q7)
  await openFreeGame(page, 'en', 'match');
  await playMatch(page, { pairs: 3 });
  await expect(page.getByTestId('result')).toBeVisible();
  await waitSaved(page, ([doc]) => cardsOf(doc).length === 3);

  await goToDay(page, '2026-03-03');
  await openIsland(page, 'en');
  const review = page.getByTestId('island-review');
  await expect(review).toHaveAccessibleName('Ôn tập, 3 từ đến hạn');
  await review.click();
  await expect(page.getByRole('heading', { name: 'Nghe Chọn' })).toBeVisible();
  await playListen(page, 'en');
  const result = page.getByTestId('result');
  await expect(result).toBeVisible();
  await expect(result.getByTestId('result-next')).toHaveCount(0);
  await shot(page, info, 'review-mam-result');
  await waitSaved(page, ([doc]) => doc !== undefined && reviewRunsOf(doc) === 1);

  // Ôn hết thẻ đến hạn: nút khoá lại
  await result.getByRole('button', { name: 'Về đảo' }).click();
  await expect(review).toHaveAttribute('data-state', 'none');
});
