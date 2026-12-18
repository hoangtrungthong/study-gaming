import { expect, test, type Page, type TestInfo } from '@playwright/test';
import type { AgeGroup } from '@study/content';
import {
  LEVEL_NEXT,
  editSavedDocs,
  finishWithWrite,
  muteSpeech,
  openIsland,
  playMatch,
  shot,
  startNewProfile,
  waitSaved,
} from './helpers';

// Bản build ADS_ENABLED=true ADS_PROVIDER=fake (playwright.config.ts, cổng 4174; spec mvp-ads Yêu cầu 8.3). Nhà cung cấp
// giả vẽ lớp phủ `ad-fake-*` thay cho quảng cáo thật. "App" = `window.__adsFakePlatform = 'android'` (chỉ bản fake đọc,
// `adService.detectPlatform`); không có thì là web.

test.use({ serviceWorkers: 'block' });

const CONFIG = {
  schema: 1,
  enabled: true,
  placements: {
    rewarded: { enabled: true },
    interstitial: { enabled: true, everyLevels: 3, minGapSeconds: 180 },
    banner: { enabled: true },
  },
  rewards: { hint: true, revive: true, doubleDecor: true },
  dailyCaps: { hint: 3, total: 10 },
  platforms: { android: true, ios: false, web: true },
};

const PAIRS: Record<AgeGroup, number> = { hat: 3, mam: 3, choi: 4, cay: 5 };

interface Setup {
  age: AgeGroup;
  /** Chạy như app Android (mặc định) hay web. */
  app?: boolean;
  /** Trả lời của file cấu hình: JSON, hoặc mã lỗi HTTP. */
  config?: object | number;
  /** Đã mua gói bỏ quảng cáo (kho quyền của mvp-purchases trên máy). */
  noAds?: boolean;
  /** Đã nhận đủ trần +3 Đèn Pin hôm nay (bộ đếm trên máy). */
  hintCapReached?: boolean;
}

async function open(
  page: Page,
  { age, app = true, config = CONFIG, noAds = false, hintCapReached = false }: Setup,
): Promise<void> {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
  await page.route('**/ads-config.json', (route) =>
    typeof config === 'number' ? route.fulfill({ status: config, body: '' }) : route.fulfill({ json: config }),
  );
  await page.addInitScript(
    ({ app, noAds, hintCapReached }) => {
      if (app) (window as { __adsFakePlatform?: string }).__adsFakePlatform = 'android';
      if (noAds) localStorage.setItem('tomo.entitlement.v1', JSON.stringify({ noAds: true }));
      if (hintCapReached) {
        const d = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        const rewardsToday = { hint: 3, revive: 0, doubleDecor: 0 };
        localStorage.setItem('tomo.ads.counters.v1', JSON.stringify({ day, rewardsToday }));
      }
    },
    { app, noAds, hintCapReached },
  );
  const configRead = page.waitForResponse('**/ads-config.json');
  await startNewProfile(page, { age });
  await configRead;
}

const banner = (page: Page) => page.getByTestId('ad-fake-banner');
const anyAd = (page: Page) => page.locator('[data-testid^="ad-"]');
interface FakeLog {
  type: string;
  treatment: object;
}
/** Nhật ký của nhà cung cấp giả (`src/ads/providers/fake.ts`). */
const fakeLog = (page: Page) => page.evaluate(() => (window as unknown as { __adsLog?: FakeLog[] }).__adsLog ?? []);
const adLog = async (page: Page) => (await fakeLog(page)).map((l) => l.type);
/** Các quảng cáo đã hiện (bỏ khởi tạo / đổi cờ trẻ em). */
const shownAds = async (page: Page) =>
  (await adLog(page)).filter((t) => t === 'rewarded' || t === 'interstitial' || t === 'banner');

/** Bản đồ đảo Anh, chờ đủ lâu để banner (nếu được phép) kịp hiện. */
async function mapWithoutBanner(page: Page): Promise<void> {
  await openIsland(page, 'en');
  await expect.poll(() => adLog(page)).toContain('init');
  await page.waitForTimeout(300);
  await expect(anyAd(page)).toHaveCount(0);
}

/** Từ bản đồ đảo: Chơi tự do → Ghép Đôi → chơi xong (`hint`: dùng một Đèn Pin), bảng kết quả hiện. */
async function freeMatch(page: Page, age: AgeGroup, hint = false): Promise<void> {
  await page.getByTestId('free-play').click();
  await page.getByTestId('play-match').click();
  await playMatch(page, { pairs: PAIRS[age], hint });
  await expect(page.getByTestId('result')).toBeVisible();
}

const resultButton = (page: Page, name: 'Chơi lại' | 'Về đảo') =>
  page.getByTestId('result').getByRole('button', { name });

/** Mưa Chữ chơi tự do, không gõ gì cho tới khi hết chậu hoa. */
async function loseRain(page: Page): Promise<void> {
  await page.getByTestId('free-play').click();
  await page.getByTestId('play-rain').click();
  await page.getByTestId('rain-start').click();
  await expect(page.getByTestId('rain-sky')).toBeVisible();
  // Đang chơi / đang gõ: không có quảng cáo nào
  await expect(anyAd(page)).toHaveCount(0);
  await expect(page.getByTestId('reward-offer').or(page.getByTestId('result'))).toBeVisible({ timeout: 60_000 });
}

test('Mầm: không quảng cáo ở bản đồ, tổng kết, không lời mời thưởng', async ({ page }) => {
  await open(page, { age: 'mam' });
  await mapWithoutBanner(page);
  // Dùng Đèn Pin mỗi màn: kho còn ít nhưng Mầm không có lời mời "+3 Đèn Pin" (CK-1)
  for (let i = 0; i < 3; i++) {
    await freeMatch(page, 'mam', true);
    await expect(anyAd(page)).toHaveCount(0);
    await page.waitForTimeout(300);
    await expect(page.getByTestId('reward-offer')).toHaveCount(0);
    await resultButton(page, 'Về đảo').click();
  }
  await expect(anyAd(page)).toHaveCount(0);
  expect(await shownAds(page)).toEqual([]);
});

test('Chồi: không banner, không toàn màn hình; hết chậu hoa thì mời xem quảng cáo, xem xong thì chơi tiếp', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await open(page, { age: 'choi' });
  await mapWithoutBanner(page);
  for (let i = 0; i < 3; i++) {
    await freeMatch(page, 'choi');
    await resultButton(page, 'Về đảo').click();
  }
  await expect(anyAd(page)).toHaveCount(0);
  await loseRain(page);
  await expect(page.getByTestId('reward-offer')).toBeVisible();
  await expect(page.getByTestId('reward-decline')).toBeVisible();
  await shot(page, info, 'ads-revive-offer');
  await page.getByTestId('reward-watch').click();
  await expect(page.getByTestId('ad-fake-rewarded')).toBeVisible();
  await page.getByTestId('ad-fake-rewarded-done').click();
  await expect(page.getByTestId('rain-hud')).toContainText('🌼 1');
  await expect(page.getByTestId('rain-sky')).toBeVisible();
  // Mỗi trận 1 lần: hết chậu hoa lần nữa thì vào tổng kết
  await expect(page.getByTestId('result')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('reward-offer')).toHaveCount(0);
  const log = await adLog(page);
  expect(log.filter((t) => t === 'rewarded')).toHaveLength(1);
  expect(log).not.toContain('interstitial');
  expect(log).not.toContain('banner');
  // Chồi: cờ trẻ em, nội dung G, không cá nhân hoá
  const rewarded = (await fakeLog(page)).find((l) => l.type === 'rewarded')!.treatment;
  expect(rewarded).toEqual({ childDirected: true, maxRating: 'G', npa: true });
});

test('Chồi: kho Đèn Pin còn ≤ 1 thì tổng kết mời "+3 Đèn Pin", xem xong thì có thêm 3 (CK-1)', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await open(page, { age: 'choi' });
  await openIsland(page, 'en');
  // Còn 2 Đèn Pin: chưa mời
  await freeMatch(page, 'choi', true);
  await page.waitForTimeout(300);
  await expect(page.getByTestId('reward-offer')).toHaveCount(0);
  await resultButton(page, 'Về đảo').click();
  // Còn 1: mời ở tổng kết
  await freeMatch(page, 'choi', true);
  await expect(page.getByTestId('reward-offer')).toBeVisible();
  await expect(page.getByTestId('reward-decline')).toBeVisible();
  await shot(page, info, 'ads-hint-offer');
  await page.getByTestId('reward-watch').click();
  await expect(page.getByTestId('ad-fake-rewarded')).toBeVisible();
  await page.getByTestId('ad-fake-rewarded-done').click();
  await expect(page.getByTestId('reward-offer')).toHaveCount(0);
  await expect(page.getByTestId('result')).toBeVisible();
  await resultButton(page, 'Về đảo').click();
  await page.getByTestId('free-play').click();
  await page.getByTestId('play-match').click();
  await expect(page.getByTestId('match-hint').locator('b')).toHaveText('4');
  const rewarded = (await fakeLog(page)).filter((l) => l.type === 'rewarded');
  expect(rewarded).toHaveLength(1);
  expect(rewarded[0]!.treatment).toEqual({ childDirected: true, maxRating: 'G', npa: true });
});

test('Chồi: đã nhận đủ 3 lần "+3 Đèn Pin" hôm nay thì không mời nữa (CK-1)', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, { age: 'choi', hintCapReached: true });
  await openIsland(page, 'en');
  for (let i = 0; i < 2; i++) {
    await freeMatch(page, 'choi', true);
    await page.waitForTimeout(300);
    await expect(page.getByTestId('reward-offer')).toHaveCount(0);
    await resultButton(page, 'Về đảo').click();
  }
  expect(await shownAds(page)).toEqual([]);
});

test('Chồi: đóng quảng cáo sớm thì không hồi chậu hoa, vào tổng kết', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, { age: 'choi' });
  await openIsland(page, 'en');
  await loseRain(page);
  await page.getByTestId('reward-watch').click();
  await page.getByTestId('ad-fake-rewarded-close').click();
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('rain-hud')).toHaveCount(0);
});

test('Cây (app): toàn màn hình chỉ khi bấm "Màn tiếp" (UI-12, UI-14), banner ở bản đồ', async ({ page }, info) => {
  test.setTimeout(150_000);
  await open(page, { age: 'cay' });
  await openIsland(page, 'en');
  await expect(banner(page)).toBeVisible();
  await shot(page, info, 'ads-map-banner');
  // Bốn lần tổng kết (đã đủ 3 màn từ lần thứ 3): "Chơi lại" (bé muốn ở lại tập) và "Về đảo" (thoát) không bao giờ có
  await freeMatch(page, 'cay');
  await expect(banner(page)).toHaveCount(0);
  for (let i = 0; i < 3; i++) {
    await resultButton(page, 'Chơi lại').click();
    await expect(page.getByTestId('ad-fake-interstitial')).toHaveCount(0);
    await playMatch(page, { pairs: PAIRS.cay });
    await expect(page.getByTestId('result')).toBeVisible();
    expect(await adLog(page)).not.toContain('interstitial');
  }
  await resultButton(page, 'Về đảo').click();
  await expect(page.getByTestId('free-play')).toBeVisible();
  await expect(page.getByTestId('ad-fake-interstitial')).toHaveCount(0);
  expect(await adLog(page)).not.toContain('interstitial');
  await expect(banner(page)).toBeVisible();
  // Màn 1 trên bản đồ: "Tiếp: Viết Lại Từ" vẫn là màn đó, không có quảng cáo
  await page.getByTestId('level-en-r1-l1').click();
  await playMatch(page, { pairs: PAIRS.cay });
  const result = await finishWithWrite(page, 'en');
  await expect(result.getByTestId('result-next')).toHaveText(LEVEL_NEXT);
  // Không hiện ngay khi tổng kết vừa mở, chỉ khi bấm "Màn tiếp" (CC-16)
  await expect(page.getByTestId('ad-fake-interstitial')).toHaveCount(0);
  expect(await adLog(page)).not.toContain('interstitial');
  await result.getByTestId('result-next').click();
  await expect(page.getByTestId('ad-fake-interstitial')).toBeVisible();
  await shot(page, info, 'ads-interstitial');
  await page.getByTestId('ad-fake-close').click();
  // Đóng quảng cáo thì vào màn sau (en-r1-l2 là Nghe Chọn)
  await expect(page.getByTestId('result')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Nghe Chọn' })).toBeVisible();
  const log = await adLog(page);
  expect(log.filter((t) => t === 'interstitial')).toHaveLength(1);
  // Cây: không gắn cờ trẻ em nhưng không cá nhân hoá (CK-5)
  const inter = (await fakeLog(page)).find((l) => l.type === 'interstitial')!.treatment;
  expect(inter).toEqual({ childDirected: false, maxRating: 'T', npa: true });
});

test('Cây (web): khối trong trang ở tổng kết màn thứ 3, banner ở bản đồ; không có quảng cáo có thưởng', async ({
  page,
}, info: TestInfo) => {
  test.setTimeout(120_000);
  await open(page, { age: 'cay', app: false });
  await openIsland(page, 'en');
  await expect(banner(page)).toBeVisible();
  for (let i = 1; i <= 3; i++) {
    await freeMatch(page, 'cay');
    const inPage = page.getByTestId('ad-slot-interstitial');
    if (i < 3) await expect(inPage).toHaveCount(0);
    else {
      await expect(inPage.getByTestId('ad-fake-banner')).toBeVisible();
      await shot(page, info, 'ads-web-result');
    }
    await resultButton(page, 'Về đảo').click();
    await expect(page.getByTestId('ad-fake-interstitial')).toHaveCount(0);
  }
  await loseRain(page);
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('reward-offer')).toHaveCount(0);
});

test('Cây: mất mạng thì không có banner, không chừa chỗ trống', async ({ page, context }) => {
  await open(page, { age: 'cay' });
  await context.setOffline(true);
  try {
    await mapWithoutBanner(page);
  } finally {
    await context.setOffline(false);
  }
});

test('Đã mua gói bỏ quảng cáo: không quảng cáo nào, vẫn nhận thưởng bằng "Nhận ngay"', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, { age: 'cay', noAds: true });
  await mapWithoutBanner(page);
  for (let i = 0; i < 3; i++) {
    await freeMatch(page, 'cay');
    await resultButton(page, 'Về đảo').click();
  }
  await expect(anyAd(page)).toHaveCount(0);
  await loseRain(page);
  await expect(page.getByTestId('reward-watch')).toHaveCount(0);
  await page.getByTestId('reward-free').click();
  await expect(page.getByTestId('rain-hud')).toContainText('🌼 1');
  expect(await shownAds(page)).toEqual([]);
});

for (const [name, config] of [
  ['cấu hình tắt chung', { ...CONFIG, enabled: false }],
  ['chưa từng đọc được cấu hình (lỗi 404)', 404],
] as const) {
  test(`Cây, ${name}: không có quảng cáo`, async ({ page }) => {
    await open(page, { age: 'cay', config });
    await mapWithoutBanner(page);
  });
}

const AGE_NAME = { mam: 'Mầm', choi: 'Chồi', cay: 'Cây' } as const;

for (const age of ['mam', 'choi', 'cay'] as const) {
  test(`${AGE_NAME[age]} (app): rương ngày, rương tuần, "Bày ngay", dải tuần không có quảng cáo nào (learning-loop LL-Q10)`, async ({
    page,
  }, info) => {
    // 2026-03-05 là thứ Năm: đã có rương ngày thứ Hai → thứ Tư, nhiệm vụ hôm nay xong → rương ngày + rương tuần
    await page.clock.setFixedTime(new Date('2026-03-05T12:00:00'));
    await open(page, { age });
    await waitSaved(page, ([doc]) => doc?.missions['2026-03-05'] !== undefined);
    await editSavedDocs(page, (doc) => {
      const claim = { at: '2026-03-02T03:00:00.000Z', hints: 1 };
      doc.claims = { 'day:2026-03-02': claim, 'day:2026-03-03': claim, 'day:2026-03-04': claim };
      const mission = (doc.missions as Record<string, { tasks: { id: string }[]; done: string[] }>)['2026-03-05']!;
      mission.done = mission.tasks.map((t) => t.id);
    });
    const chest = page.getByTestId('chest');
    await expect(chest).toHaveAttribute('data-chest', 'day');
    await page.waitForTimeout(300);
    await expect(anyAd(page)).toHaveCount(0);
    await page.getByTestId('chest-close').click();
    await expect(chest).toHaveAttribute('data-chest', 'week');
    await page.waitForTimeout(300);
    await expect(anyAd(page)).toHaveCount(0);
    await expect(chest.getByRole('link')).toHaveCount(0);
    if (age === 'cay') {
      await shot(page, info, 'ads-week-chest');
      // "Bày ngay" của đồ của tuần (LL-W5) mở Nhà: cũng không quảng cáo
      await page.getByTestId('chest-place').click();
      await expect(page.getByTestId('house-tray')).toBeVisible();
      await page.waitForTimeout(300);
      await expect(anyAd(page)).toHaveCount(0);
      await page.getByTestId('house-back').click();
    } else {
      await page.getByTestId('chest-close').click();
      // Mầm nghe tên nút rồi rương mới đóng
      await expect(chest).toBeHidden();
    }
    await expect(page.getByTestId('week-strip')).toBeVisible();
    await expect(anyAd(page)).toHaveCount(0);
    expect(await shownAds(page)).toEqual([]);
    // Bản này vẫn bật quảng cáo: Cây có banner ở bản đồ (rương không phải vì quảng cáo tắt)
    if (age === 'cay') {
      await openIsland(page, 'en');
      await expect(banner(page)).toBeVisible();
    }
  });
}

test('Cây (app): chơi xong việc cuối của nhiệm vụ → về trang chủ mở rương ngày: không quảng cáo nào, bản đồ vẫn có banner (learning-loop LL-Q10)', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date('2026-03-03T12:00:00'));
  await open(page, { age: 'cay' });
  await waitSaved(page, ([doc]) => doc?.missions['2026-03-03'] !== undefined);
  // Còn đúng một việc: màn 1 đảo Anh (rương nhận trong cùng lần lưu kết quả màn)
  await editSavedDocs(page, (doc) => {
    const mission = (doc.missions as Record<string, { tasks: { id: string }[]; done: string[] }>)['2026-03-03']!;
    mission.done = mission.tasks.map((t) => t.id).filter((id) => id !== 'level:en-r1-l1');
  });
  await openIsland(page, 'en');
  await expect(banner(page)).toBeVisible();
  await page.getByTestId('level-en-r1-l1').click();
  await playMatch(page, { pairs: PAIRS.cay });
  const result = await finishWithWrite(page, 'en');
  await waitSaved(page, ([doc]) => {
    const claims = (doc as unknown as { claims?: Record<string, { hints: number }> } | undefined)?.claims ?? {};
    return claims['day:2026-03-03']?.hints === 1;
  });
  await result.getByRole('button', { name: 'Về đảo' }).click();
  await page.getByRole('button', { name: '← Bản đồ' }).click();
  const chest = page.getByTestId('chest');
  await expect(chest).toHaveAttribute('data-chest', 'day');
  await page.waitForTimeout(300);
  await expect(anyAd(page)).toHaveCount(0);
  await expect(chest.getByRole('link')).toHaveCount(0);
  await page.getByTestId('chest-close').click();
  await expect(chest).toHaveCount(0);
  await expect(anyAd(page)).toHaveCount(0);
  expect(await adLog(page)).not.toContain('interstitial');
  expect(await adLog(page)).not.toContain('rewarded');
  // Bản này vẫn bật quảng cáo: bản đồ vẫn có banner (rương không có quảng cáo không phải vì quảng cáo tắt)
  await openIsland(page, 'en');
  await expect(banner(page)).toBeVisible();
});
