import { expect, test } from '@playwright/test';
import { TOPICS, phrases, playableDeck } from '@study/content';
import {
  currentSpeech,
  editSavedDocs,
  homeHeading,
  muteSpeech,
  playMatch,
  shot,
  startNewProfile,
  waitSaved,
} from './helpers';

// Làm mới trên từ đã có (spec engagement, Yêu cầu 2): Từ của ngày và Thử thách tuần trên trang chủ của Chồi / Cây.

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
});

const animals = playableDeck('en')
  .items.filter((i) => i.topic === 'animal')
  .map((i) => i.id);

test('Chồi: Từ của ngày đọc thẻ kiến thức; đủ từ con vật thì Thử thách tuần chơi được một lần trong tuần', async ({
  page,
}, info) => {
  // Thứ Hai 2026-01-12: tuần thứ 1 tính từ mốc, trò của tuần là Ghép Đôi
  await page.clock.setFixedTime(new Date('2026-01-12T12:00:00'));
  await startNewProfile(page);
  const word = page.getByTestId('word-of-day');
  await expect(word).toBeVisible();
  await expect(page.getByTestId('theme-week')).toHaveCount(0);
  await word.click();
  await expect.poll(async () => (await currentSpeech(page)).map((s) => s.text)).toContain(phrases.wordOfDayTitle);

  // Như hồ sơ đã gặp mọi từ con vật của đảo Anh
  await waitSaved(page, (docs) => docs.length === 1);
  const card = {
    due: '2026-01-12',
    ivl: 1,
    ease: 250,
    lapses: 0,
    updatedAt: '2026-01-12T00:00:00.000Z',
    updatedBy: 'e2e',
  };
  await editSavedDocs(page, (doc) => {
    doc.srs = Object.fromEntries(animals.map((id) => [id, card]));
  });
  await expect(homeHeading(page)).toBeVisible();
  const theme = page.getByTestId('theme-week');
  await expect(page.getByTestId('theme-week-topic')).toHaveText(TOPICS.animal);
  await shot(page, info, 'home-fresh');

  await theme.click();
  await expect(page.getByRole('heading', { name: 'Ghép Đôi' })).toBeVisible();
  await playMatch(page);
  await expect(page.getByTestId('result')).toBeVisible();
  await waitSaved(page, ([doc]) => doc !== undefined && Object.hasOwn(doc.levels, 'theme-2026-01-12'));
  await page.getByTestId('result').getByRole('button', { name: 'Về đảo' }).click();
  await page.getByRole('button', { name: '← Bản đồ' }).click();
  await expect(homeHeading(page)).toBeVisible();

  await expect(theme).toHaveClass(/done/);
  await theme.click();
  await expect.poll(async () => (await currentSpeech(page)).map((s) => s.text)).toEqual([phrases.themeWeekDone]);
});
