import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import {
  finishWithWrite,
  homeHeading,
  muteSpeech,
  openIsland,
  openParentSettings,
  passParentGate,
  playMatch,
  shot,
  startNewProfile,
  testIds,
} from './helpers';

// Tài khoản, đăng nhập, đồng bộ (spec mvp-accounts, việc 9). Cần máy chủ + Mailpit (compose dev, docs/deploy.md mục 2):
// chỉ chạy khi có `E2E_API=1`; job `e2e` thường (không có máy chủ) bỏ qua file này.
test.skip(!process.env.E2E_API, 'cần máy chủ: E2E_API=1 với db + mailpit + server (docs/deploy.md mục 2)');

const MAILPIT = process.env.E2E_MAILPIT ?? `http://localhost:${process.env.MAILPIT_PORT ?? '8025'}`;
const LEVEL_1 = 'en-r1-l1';

test.use({ serviceWorkers: 'block' });

async function prepare(page: Page): Promise<void> {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
}

test.beforeEach(async ({ page }) => prepare(page));

/** Email riêng cho mỗi lần chạy, mỗi khổ màn hình (không đụng tài khoản của test khác). */
const uniqueEmail = (info: TestInfo, tag: string) =>
  `e2e-${tag}-${info.project.name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;

/** Đọc mã 6 số trong thư mới nhất gửi tới `email` (API Mailpit). */
async function otpFor(page: Page, email: string): Promise<string> {
  let code = '';
  await expect
    .poll(
      async () => {
        const search = await page.request.get(`${MAILPIT}/api/v1/search`, { params: { query: `to:"${email}"` } });
        const id = ((await search.json()) as { messages?: { ID: string }[] }).messages?.[0]?.ID;
        if (!id) return '';
        const message = (await (await page.request.get(`${MAILPIT}/api/v1/message/${id}`)).json()) as { Text: string };
        code = /\b(\d{6})\b/.exec(message.Text)?.[1] ?? '';
        return code;
      },
      { message: `chưa có thư gửi mã tới ${email}`, timeout: 15_000 },
    )
    .not.toBe('');
  return code;
}

/** Trang chủ → Cài đặt → Tài khoản. */
async function openAccount(page: Page): Promise<void> {
  await page.getByTestId('open-settings').click();
  await openParentSettings(page);
  await page.getByTestId('settings-open-account').click();
  await expect(page.getByRole('heading', { name: 'Tài khoản' })).toBeVisible();
}

async function acceptConsentIfAsked(page: Page): Promise<void> {
  const consent = page.getByTestId('account-consent-box');
  const signedIn = page.getByTestId('account-signed-in');
  await expect(consent.or(signedIn)).toBeVisible();
  if (await consent.isVisible()) {
    await page.getByTestId('account-consent').check();
    await page.getByTestId('account-consent-next').click();
  }
}

/** Bản đồ đảo Anh: chơi màn 1 (Ghép Đôi rồi Viết Lại Từ) được 3 sao, về trang chủ. */
async function playLevel1(page: Page): Promise<void> {
  await openIsland(page, 'en');
  await page.getByTestId(`level-${LEVEL_1}`).click();
  // Nhóm Cây: 5 cặp
  await playMatch(page, { pairs: 5 });
  const result = await finishWithWrite(page, 'en');
  await expect(result.getByLabel('3 trên 3 sao')).toBeVisible();
  await result.getByRole('button', { name: 'Về đảo' }).click();
  await page.getByRole('button', { name: '← Bản đồ' }).click();
  await expect(homeHeading(page)).toBeVisible();
}

/** Bản giả của Google Identity Services có sẵn trên trang (game thấy `google.accounts.id` thì không tải script thật). */
async function fakeGoogle(page: Page, credential: string): Promise<void> {
  await page.addInitScript((token) => {
    let options: { callback: (r: { credential: string }) => void } | null = null;
    Object.assign(window, {
      google: {
        accounts: {
          id: {
            initialize: (o: typeof options) => (options = o),
            renderButton: (el: HTMLElement) => {
              const b = document.createElement('button');
              b.type = 'button';
              b.textContent = 'Sign in with Google (giả)';
              b.dataset.testid = 'fake-google';
              b.onclick = () => options?.callback({ credential: token });
              el.append(b);
            },
          },
        },
      },
    });
  }, credential);
}

/** Mở thêm một "máy" (context trình duyệt mới, không chung dữ liệu). */
async function otherDevice(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  await prepare(page);
  return page;
}

test('Email: khách chơi rồi đăng nhập giữ tiến độ; máy thứ hai (Google cùng email) thấy sao; đăng xuất giữ hồ sơ', async ({
  page,
  browser,
}, info) => {
  const email = uniqueEmail(info, 'otp');
  await startNewProfile(page, { age: 'cay', avatar: 'fox' });
  await playLevel1(page);

  await openAccount(page);
  await expect(page.getByTestId('account-choose')).toBeVisible();
  await shot(page, info, 'account-choose');
  await page.getByTestId('account-email').click();
  await page.getByTestId('account-email-input').fill(email);
  await page.getByTestId('account-send-code').click();
  await expect(page.getByTestId('account-otp')).toBeVisible();
  await shot(page, info, 'account-otp');
  await page.getByTestId('account-otp').fill(await otpFor(page, email));
  await expect(page.getByTestId('account-consent-box')).toBeVisible();
  await shot(page, info, 'account-consent');
  await page.getByTestId('account-consent').check();
  await page.getByTestId('account-consent-next').click();
  await expect(page.getByTestId('account-signed-in')).toBeVisible();
  await expect(page.getByTestId('account-sync-status')).toContainText('Đã đồng bộ lúc');
  await expect(page.getByTestId('account-email-masked')).toHaveText(/^e\*\*\*@example\.test$/);
  await shot(page, info, 'account-signed-in');

  // Máy thứ hai: hồ sơ riêng, đăng nhập cùng email → nhận thêm hồ sơ của máy một, có sao của màn đã chơi.
  const second = await otherDevice(browser);
  await fakeGoogle(second, `fake:sub-${Date.now()}-${info.project.name}:${email}`);
  await startNewProfile(second, { age: 'cay', avatar: 'cat' });
  await second.getByTestId('switch-profile').click();
  const own = await testIds(second, 'profile-');
  expect(own.filter((id) => id !== 'add')).toHaveLength(1);
  await second.getByTestId('picker-back').click();
  // Cùng email qua Google là cùng tài khoản (CC-10); xin mã email mới cho cùng email phải chờ 60 giây.
  await openAccount(second);
  await second.getByTestId('fake-google').click();
  await acceptConsentIfAsked(second);
  await expect(second.getByTestId('account-signed-in')).toBeVisible();
  await expect(second.getByTestId('account-sync-status')).toContainText('Đã đồng bộ lúc');
  await second.getByTestId('account-back').click();
  await second.getByRole('button', { name: '← Xong' }).click();
  await expect(homeHeading(second)).toBeVisible();
  await second.getByTestId('switch-profile').click();
  const synced = (await testIds(second, 'profile-')).filter((id) => !own.includes(id));
  expect(synced).toHaveLength(1);
  await second.getByTestId(`profile-${synced[0]}`).click();
  await expect(homeHeading(second)).toBeVisible();
  await openIsland(second, 'en');
  await expect(second.getByTestId(`level-${LEVEL_1}`)).toHaveClass(/level-done/);
  await expect(second.getByTestId(`level-${LEVEL_1}`).locator('.stars .on')).toHaveCount(3);

  // Đăng xuất ở máy thứ hai: hỏi có xoá dữ liệu trên máy không; giữ lại thì vẫn còn cả hai hồ sơ.
  await second.getByRole('button', { name: '← Bản đồ' }).click();
  await openAccount(second);
  await second.getByTestId('account-signout').click();
  await expect(second.getByTestId('account-left')).toBeVisible();
  await shot(second, info, 'account-signed-out');
  await second.getByTestId('account-keep-local').click();
  await expect(second.getByTestId('settings-open-account')).toContainText('Đăng nhập');
  await second.getByRole('button', { name: '← Xong' }).click();
  await second.getByTestId('switch-profile').click();
  expect((await testIds(second, 'profile-')).filter((id) => id !== 'add')).toHaveLength(2);
  await second.context().close();
});

test.describe('có service worker (chơi được khi mất mạng)', () => {
  test.use({ serviceWorkers: 'allow' });

  /** Sao màn 1 trên máy chủ (đọc lại qua `POST /api/sync/progress` không gửi gói nào, bằng cookie phiên của trang). */
  async function serverStars(page: Page): Promise<number> {
    const res = await page.request.post('/api/sync/progress', {
      headers: { Origin: new URL(page.url()).origin },
      data: { schema: 1, deviceId: 'e2e-check', docs: [] },
    });
    const body = (await res.json()) as { docs?: { levels: Record<string, { bestStars: number }> }[] };
    return Math.max(0, ...(body.docs ?? []).map((d) => d.levels[LEVEL_1]?.bestStars ?? 0));
  }

  test('Google (giả), mất mạng vẫn chơi rồi tự đồng bộ khi có mạng lại, xoá tài khoản', async ({
    page,
    context,
  }, info) => {
    const email = uniqueEmail(info, 'google');
    await fakeGoogle(page, `fake:sub-${Date.now()}-${info.project.name}:${email}`);
    await startNewProfile(page, { age: 'cay' });
    // Chờ service worker nắm trang (các phần tải lazy có trong bộ nhớ đệm khi mất mạng).
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolve) =>
          navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }),
        );
      }
    });

    // Khách, mất mạng: nút đăng nhập khoá, Tomo báo cần mạng.
    await context.setOffline(true);
    await openAccount(page);
    await expect(page.getByTestId('account-offline')).toBeVisible();
    await expect(page.getByTestId('account-email')).toBeDisabled();
    await shot(page, info, 'account-offline');
    await context.setOffline(false);
    await expect(page.getByTestId('account-email')).toBeEnabled();

    await page.getByTestId('fake-google').click();
    await acceptConsentIfAsked(page);
    await expect(page.getByTestId('account-signed-in')).toBeVisible();
    await expect(page.getByTestId('account-sync-status')).toContainText('Đã đồng bộ lúc');
    expect(await serverStars(page)).toBe(0);

    // Đã đăng nhập, mất mạng: vẫn chơi được, nút "Đồng bộ ngay" khoá; có mạng lại thì tự gửi tiến độ mới.
    await page.getByTestId('account-back').click();
    await page.getByRole('button', { name: '← Xong' }).click();
    await context.setOffline(true);
    await playLevel1(page);
    await openAccount(page);
    await expect(page.getByTestId('account-sync-now')).toBeDisabled();
    await context.setOffline(false);
    await expect.poll(() => serverStars(page), { message: 'có mạng lại mà chưa đồng bộ' }).toBe(3);
    await expect(page.getByTestId('account-sync-now')).toBeEnabled();

    // Xoá tài khoản: cổng phụ huynh → gõ XOÁ → xoá; rồi xoá luôn dữ liệu trên máy.
    await page.getByTestId('account-delete').click();
    await passParentGate(page);
    await expect(page.getByTestId('account-delete-box')).toBeVisible();
    await page.getByTestId('account-delete-confirm').fill('XOÁ');
    await shot(page, info, 'account-delete');
    await page.getByTestId('account-delete-submit').click();
    await expect(page.getByTestId('account-left')).toBeVisible();
    expect((await page.request.get('/api/me')).status()).toBe(401);
    await page.getByTestId('account-clear-local').click();
    await passParentGate(page);
    // Không còn hồ sơ nào trên máy: về màn tạo hồ sơ.
    await expect(page.getByTestId('profile-question')).toBeVisible();

    // Tài khoản đã bị xoá: đăng nhập lại cùng Google là tài khoản mới (lại hỏi đồng ý), không còn sao cũ.
    await startNewProfile(page, { age: 'cay' });
    await openAccount(page);
    await page.getByTestId('fake-google').click();
    await expect(page.getByTestId('account-consent-box')).toBeVisible();
    await page.getByTestId('account-consent').check();
    await page.getByTestId('account-consent-next').click();
    await expect(page.getByTestId('account-signed-in')).toBeVisible();
    expect(await serverStars(page)).toBe(0);
  });
});
