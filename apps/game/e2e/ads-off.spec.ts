import { expect, test, type Page } from '@playwright/test';
import type { AgeGroup } from '@study/content';
import { muteSpeech, openIsland, passParentGate, playMatch, startNewProfile } from './helpers';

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
    await page.getByTestId('open-settings').click();
    // Cài đặt của Hạt sau cổng phụ huynh (spec alphabet AB-Q13 (a)).
    if (age === 'hat') await passParentGate(page);
    await expect(page.getByRole('heading', { name: /Cài đặt/ })).toBeVisible();
    await noAds(page);
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => 'adsbygoogle' in window || '__adsLog' in window)).toBe(false);
  });
}
