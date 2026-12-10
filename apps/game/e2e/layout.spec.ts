import { expect, test } from '@playwright/test';
import type { AgeGroup, GameKind } from '@study/content';
import { expectNoHorizontalScroll, muteSpeech, openFreeGame, startNewProfile } from './helpers';

// Không trang nào của trò trượt ngang ở khổ điện thoại 390 px (audit 2026-12-10 F-01: Viết Lại Từ tràn 91 px). Sáu trò vào
// thẳng bằng Chơi tự do ở đây; Xếp Câu, Vẽ Kana, Đưa Bit Về Nhà cần thắng các màn trước nên được kiểm trong mvp-games.spec.ts.

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
});

const cases: { game: GameKind; age: AgeGroup; start?: string }[] = [
  { game: 'match', age: 'mam' },
  { game: 'listen', age: 'mam' },
  { game: 'memory', age: 'choi' },
  // Mầm có bàn phím ảo, Chồi gõ bằng bàn phím máy: cả hai từng tràn (audit phone-12, phone-44)
  { game: 'write', age: 'mam' },
  { game: 'write', age: 'choi' },
  { game: 'rain', age: 'choi', start: 'rain-start' },
  { game: 'star', age: 'choi', start: 'star-start' },
];

for (const { game, age, start } of cases) {
  test(`${game} (${age}): không tràn ngang ở khổ 390 px`, async ({ page }) => {
    await startNewProfile(page, { age });
    await openFreeGame(page, 'en', game);
    await expect(page.getByTestId('game-hud')).toBeVisible();
    await expectNoHorizontalScroll(page);
    if (start) {
      await page.getByTestId(start).click();
      await expect(page.getByTestId('game-progress').or(page.getByTestId('rain-hud'))).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
  });
}
