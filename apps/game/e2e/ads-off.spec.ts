import { expect, test, type Page } from '@playwright/test';
import type { AgeGroup } from '@study/content';
import { editSavedDocs, homeHeading, muteSpeech, openIsland, playMatch, startNewProfile, waitSaved } from './helpers';

// Bản build mặc định (ADS_ENABLED không đặt, nhà cung cấp `noop`, spec mvp-ads Yêu cầu 8.2): không có phần tử quảng cáo ở
// màn nào, nhóm nào; không gọi mạng tới quảng cáo hay file cấu hình quảng cáo.

test.use({ serviceWorkers: 'block' });

const PAIRS: Record<AgeGroup, number> = { hat: 3, mam: 3, choi: 4, cay: 5 };

/** Mọi yêu cầu mạng tới quảng cáo / file cấu hình quảng cáo trong lúc test. */
function watchAdRequests(page: Page): string[] {
  const seen: string[] = [];
  page.on('request', (req) => {
    if (/googlesyndication|adsbygoogle|ads-config|doubleclick/.test(req.url())) seen.push(req.url());
  });
  return seen;
}

const noAds = async (page: Page) => expect(page.locator('[data-testid^="ad-"]')).toHaveCount(0);

for (const age of ['hat', 'mam', 'choi', 'cay'] as const) {
  test(`Bản tắt quảng cáo, nhóm ${age}: không có quảng cáo ở trang chủ, bản đồ, màn chơi, tổng kết, cài đặt`, async ({
    page,
  }) => {
    await muteSpeech(page);
    await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
    const requests = watchAdRequests(page);
    await startNewProfile(page, { age });
    await noAds(page);
    await openIsland(page, 'en');
    await noAds(page);
    await page.getByTestId('free-play').click();
    await page.getByTestId('play-match').click();
    await noAds(page);
    await playMatch(page, { pairs: PAIRS[age] });
    await expect(page.getByTestId('result')).toBeVisible();
    await noAds(page);
    await page.getByTestId('result').getByRole('button', { name: 'Chơi lại' }).click();
    await playMatch(page, { pairs: PAIRS[age] });
    await page.getByTestId('result').getByRole('button', { name: 'Về đảo' }).click();
    await expect(page.getByTestId('free-play')).toBeVisible();
    await noAds(page);
    // Mưa Chữ đang rơi (đang chơi, đang gõ)
    await page.getByTestId('free-play').click();
    await page.getByTestId('play-rain').click();
    await page.getByTestId('rain-start').click();
    await expect(page.getByTestId('rain-sky')).toBeVisible();
    await noAds(page);
    await page.getByRole('button', { name: '← Đảo' }).click();
    await page.getByRole('button', { name: '← Bản đồ' }).click();
    // Mọi nhóm tuổi (cả Hạt) mở thẳng lớp bé của Cài đặt (UI-8)
    await page.getByTestId('open-settings').click();
    await expect(page.getByRole('heading', { name: /Cài đặt/ })).toBeVisible();
    await noAds(page);
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => 'adsbygoogle' in window || '__adsLog' in window)).toBe(false);
  });
}

for (const age of ['mam', 'choi', 'cay'] as const) {
  test(`Bản tắt quảng cáo, nhóm ${age}: chơi xong việc cuối của nhiệm vụ → màn mở rương ngày không có quảng cáo (learning-loop LL-Q10)`, async ({
    page,
  }) => {
    await muteSpeech(page);
    await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
    const requests = watchAdRequests(page);
    // 2026-03-04: việc đổi món của Mầm / Chồi / Cây hồ sơ mới đều là Chơi tự do Ghép Đôi đảo Anh
    await page.clock.setFixedTime(new Date('2026-03-04T12:00:00'));
    await startNewProfile(page, { age });
    await waitSaved(page, ([doc]) => doc?.missions['2026-03-04'] !== undefined);
    // Còn đúng một việc: Chơi tự do Ghép Đôi
    await editSavedDocs(page, (doc) => {
      const mission = (doc.missions as Record<string, { tasks: { id: string }[]; done: string[] }>)['2026-03-04']!;
      mission.done = mission.tasks.map((t) => t.id).filter((id) => id !== 'free:en-match');
    });
    await openIsland(page, 'en');
    await page.getByTestId('free-play').click();
    await page.getByTestId('play-match').click();
    await playMatch(page, { pairs: PAIRS[age] });
    const result = page.getByTestId('result');
    await expect(result).toBeVisible();
    await noAds(page);
    await result.getByRole('button', { name: 'Về đảo' }).click();
    await page.getByRole('button', { name: '← Bản đồ' }).click();
    const chest = page.getByTestId('chest');
    await expect(chest).toHaveAttribute('data-chest', 'day');
    await noAds(page);
    await expect(chest.getByRole('link')).toHaveCount(0);
    await page.getByTestId('chest-close').click();
    await expect(chest).toBeHidden();
    await expect(homeHeading(page)).toBeVisible();
    await noAds(page);
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => 'adsbygoogle' in window || '__adsLog' in window)).toBe(false);
  });
}
