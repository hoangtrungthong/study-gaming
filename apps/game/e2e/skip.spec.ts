import { expect, test, type Page } from '@playwright/test';
import { decks, phrases } from '@study/content';
import {
  expectNoHorizontalScroll,
  findItem,
  heardItem,
  muteSpeech,
  openIsland,
  playListen,
  playMatch,
  shot,
  startNewProfile,
  testIds,
  waitSaved,
} from './helpers';

// Kiểm tra vượt vùng (spec engagement, Yêu cầu 3): Chồi / Cây thấy nút "Thử vượt" ở vùng khoá đầu tiên; bài 3 phần × 4 từ
// (Ghép Đôi, Nghe Chọn, Đúng Sai), không Đèn Pin; đúng ≥ 10 câu thì cả vùng mở, trượt thì mai thử lại.

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
});

const REGION = 'en-r2';

/** Đúng Sai: trả lời đúng mọi câu tới khi hiện bảng kết quả. */
async function playTrueFalse(page: Page): Promise<void> {
  const result = page.getByTestId('result');
  while (!(await result.isVisible())) {
    const term = (await page.getByTestId('truefalse-term').textContent())!.trim();
    const claim = (await page.getByTestId('truefalse-claim').locator('.text').textContent())!.trim();
    const truth = decks.en.items.some((i) => i.term === term && i.meaningVi === claim);
    await page.getByTestId(`truefalse-${truth}`).click();
    await page.getByTestId('truefalse-next').click();
  }
}

/** Nghe Chọn: mỗi đề chọn sai một lần rồi mới chọn đúng. */
async function playListenWrong(page: Page): Promise<void> {
  const progress = page.getByText(/^1\/\d+$/);
  await expect(progress).toBeVisible();
  const rounds = Number((await progress.textContent())!.split('/')[1]);
  for (let round = 1; round <= rounds; round++) {
    await expect(page.getByText(`${round}/${rounds}`, { exact: true })).toBeVisible();
    const options = (await testIds(page, 'listen-option-')).map((id) => findItem('en', id));
    const answer = await heardItem(page, 'en', options);
    await page.getByTestId(`listen-option-${options.find((o) => o.id !== answer.id)!.id}`).click();
    await page.getByTestId(`listen-option-${answer.id}`).click();
    await page.getByTestId('listen-next').click();
  }
}

/** Mở bài từ bản đồ: chạm nút, Tomo đọc luật rồi mở phần 1 (Ghép Đôi); Đèn Pin hiện 0. */
async function openSkip(page: Page): Promise<void> {
  await page.getByTestId(`skip-${REGION}`).click();
  await expect(page.getByRole('heading', { name: 'Ghép Đôi' })).toBeVisible();
  await expect(page.getByTestId('match-hint').locator('b')).toHaveText('0');
}

async function nextPart(page: Page, label: string): Promise<void> {
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('result-next')).toHaveText(label);
  await page.getByTestId('result-next').click();
}

test('Chồi: Thử vượt đạt 12/12 thì cả vùng mở với dấu "đã vượt", nút biến mất, tải lại vẫn còn', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-01-12T12:00:00'));
  await startNewProfile(page);
  await openIsland(page, 'en');
  await expect(page.getByTestId(`skip-${REGION}`)).toContainText(phrases.skipButton);
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'skip-button');

  await openSkip(page);
  await playMatch(page);
  await nextPart(page, 'Tiếp: Nghe Chọn');
  // Mỗi phần đúng 4 câu, không theo số câu của nhóm tuổi
  await expect(page.getByText('1/4', { exact: true })).toBeVisible();
  await playListen(page, 'en');
  await nextPart(page, 'Tiếp: Đúng Sai Siêu Tốc');
  await playTrueFalse(page);
  await nextPart(page, phrases.skipSeeResult);

  await expect(page.getByTestId('skip-score')).toHaveText('12');
  await expect(page.getByTestId('skip-verdict')).toHaveText(phrases.skipPassed);
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'skip-passed');

  await page.getByTestId('skip-done').click();
  const level = page.getByTestId(`level-${REGION}-l2`);
  await expect(level).toHaveClass(/level-skipped/);
  await expect(level).toContainText(phrases.mapSkipped);
  await expect(page.getByTestId(`skip-${REGION}`)).toHaveCount(0);
  await shot(page, info, 'skip-map');

  await waitSaved(page, (docs) => docs[0]?.skips?.[REGION]?.score === 12);
  await page.reload();
  await openIsland(page, 'en');
  await expect(page.getByTestId(`level-${REGION}-l2`)).toHaveClass(/level-skipped/);
});

test('Cây: Thử vượt trượt thì vùng vẫn khoá, hôm nay hết nút, ngày mai thử lại được', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2026-01-12T12:00:00'));
  await startNewProfile(page, { age: 'cay' });
  await openIsland(page, 'en');
  await openSkip(page);
  // Sai 1 từ ở Ghép Đôi, sai mọi đề Nghe Chọn: 12 − 1 − 4 = 7 câu đúng
  await playMatch(page, { mistake: true });
  await nextPart(page, 'Tiếp: Nghe Chọn');
  await playListenWrong(page);
  await nextPart(page, 'Tiếp: Đúng Sai Siêu Tốc');
  await playTrueFalse(page);
  await nextPart(page, phrases.skipSeeResult);

  await expect(page.getByTestId('skip-score')).toHaveText('7');
  await expect(page.getByTestId('skip-verdict')).toHaveText(`${phrases.skipFailed} ${phrases.skipTomorrow}`);
  await shot(page, info, 'skip-failed');
  await page.getByTestId('skip-done').click();
  await expect(page.getByTestId(`level-${REGION}-l1`)).toHaveClass(/level-locked/);
  await expect(page.getByTestId(`skip-${REGION}`)).toHaveCount(0);

  await waitSaved(page, (docs) => Object.values(docs[0]?.byDevice ?? {}).some((c) => c.skipTries?.['2026-01-12']));
  await page.clock.setFixedTime(new Date('2026-01-13T12:00:00'));
  await page.reload();
  await openIsland(page, 'en');
  await expect(page.getByTestId(`skip-${REGION}`)).toBeVisible();
});
