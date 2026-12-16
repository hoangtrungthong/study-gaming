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

test('Chồi: thẻ đến hạn hôm sau; lượt ôn 2 phần khác trò; task ôn xong ở phần 1; đúng thì thưa ra, sai thì mai ôn lại', async ({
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
  // Lịch thích ứng (learning-loop §2.1): đúng đúng hạn → floor(1 × 250 / 100) = 2 ngày, ease 255
  await waitSaved(page, ([doc]) => cardsOf(doc).every((c) => c.ivl === 2 && c.ease === 255 && c.due === '2026-03-05'));

  // 2 ngày sau: thẻ lại đến hạn; lượt thứ 2 bắt đầu bằng trò khác (Ghép Đôi), phần 2 là Viết Lại Từ
  await goToDay(page, '2026-03-05');
  await openIsland(page, 'en');
  await review.click();
  await expect(page.getByRole('heading', { name: 'Ghép Đôi' })).toBeVisible();
  await playMatch(page, { pairs: Math.min(4, cards) });
  await expect(result.getByTestId('result-next')).toHaveText(WRITE_NEXT);
  await result.getByTestId('result-next').click();
  await expect(page.getByRole('heading', { name: 'Viết Lại Từ' })).toBeVisible();
  await shot(page, info, 'review-part2');
  // Gõ sai một từ ở lượt đầu của phần 2
  await playWrite(page, 'en', 1);
  await expect(result).toBeVisible();
  await expect(result.getByTestId('result-next')).toHaveCount(0);
  await waitSaved(page, ([doc]) => doc !== undefined && reviewRunsOf(doc) === 2);

  // Đúng ở phần 1 → thẻ thưa ra: floor(2 × 255 / 100) = 5 ngày; từ gõ sai → 1 ngày, đến hạn ngày mai, thêm một lần quên
  await waitSaved(page, ([doc]) => cardsOf(doc).some((c) => c.lapses === 1));
  const after = cardsOf((await savedDocs(page))[0]);
  const wrong = after.filter((c) => c.lapses === 1);
  expect(wrong.length).toBeGreaterThan(0);
  // ease − 20 từ 260 (đã đúng ở phần 1) hoặc 255 (chưa ôn ở phần 1)
  for (const c of wrong) {
    expect(c).toMatchObject({ ivl: 1, due: '2026-03-06' });
    expect([240, 235]).toContain(c.ease);
  }
  // Mọi thẻ còn lại: đã thưa ra đúng một lần (phần 2 cùng ngày không tính thêm vì chưa đến hạn), hoặc chưa ôn lượt này
  const rest = after.filter((c) => c.lapses === 0);
  const spaced = { ivl: 5, ease: 260, due: '2026-03-10' };
  const untouched = { ivl: 2, ease: 255, due: '2026-03-05' };
  for (const c of rest) expect([spaced, untouched]).toContainEqual({ ivl: c.ivl, ease: c.ease, due: c.due });
  expect(rest.some((c) => c.ivl === spaced.ivl)).toBe(true);

  // Hôm sau: chỉ thẻ đến hạn (từ gõ sai, cùng thẻ chưa ôn nếu có) hiện ở nút "Ôn"; thẻ đã thưa ra chưa đến hạn
  const dueTomorrow = after.filter((c) => c.due <= '2026-03-06').length;
  expect(dueTomorrow).toBeLessThan(after.length);
  await goToDay(page, '2026-03-06');
  await openIsland(page, 'en');
  await expect(review).toHaveAccessibleName(`Ôn tập, ${dueTomorrow} từ đến hạn`);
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
