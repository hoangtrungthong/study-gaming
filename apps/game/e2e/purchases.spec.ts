import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, request, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { muteSpeech, openParentSettings, passParentGate, shot, startNewProfile } from './helpers';

// Gói bỏ quảng cáo (spec mvp-purchases, việc 12): luồng chuyển khoản trên web và trang quản trị. Cần máy chủ thử (compose hoặc
// `node apps/server/dist/main.js`) có SePay bật với khoá thử, Google giả: chỉ chạy khi có `E2E_API=1` như account.spec.ts.
test.skip(!process.env.E2E_API, 'cần máy chủ: E2E_API=1 với db + server có SEPAY_ENABLED=true (docs/deploy.md mục 7)');

const ROOT_ENV = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(ROOT_ENV)) process.loadEnvFile(ROOT_ENV);

/** Máy chủ thử (gọi thẳng webhook, không qua trình duyệt). */
const SERVER = process.env.E2E_SERVER ?? `http://localhost:${process.env.SERVER_PORT ?? '3000'}`;
/** Khoá SePay thử: trùng `SEPAY_API_KEY` của máy chủ thử. */
const SEPAY_KEY = process.env.E2E_SEPAY_KEY ?? process.env.SEPAY_API_KEY ?? 'fake-sepay-api-key-change-me';
/** Trang quản trị (preview của apps/admin, `playwright.config.ts`). */
const ADMIN = process.env.E2E_ADMIN_URL ?? 'http://localhost:4175/admin/';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'boss@example.com';

const uniqueEmail = (info: TestInfo, tag: string) =>
  `e2e-buy-${tag}-${info.project.name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;

let webhookId = Date.now();

/**
 * Webhook SePay giả (thân theo tài liệu SePay) gửi tới máy chủ thử bằng khoá thử. `content` là nội dung chuyển khoản; tài
 * khoản nhận lấy theo máy chủ (`BANK_ACCOUNT_NO`).
 */
async function fakeSepayWebhook(content: string, amount: number): Promise<void> {
  // Ngữ cảnh riêng, không mang cookie phiên của trình duyệt (như SePay gọi từ ngoài)
  const sepay = await request.newContext();
  const res = await sepay.post(`${SERVER}/api/billing/webhooks/sepay`, {
    headers: { Authorization: `Apikey ${SEPAY_KEY}` },
    data: {
      id: webhookId++,
      gateway: 'MBBank',
      transactionDate: new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 19).replace('T', ' '),
      accountNumber: process.env.BANK_ACCOUNT_NO ?? '0000000000',
      code: null,
      content,
      transferType: 'in',
      transferAmount: amount,
      referenceCode: 'FT-E2E',
      accumulated: 0,
    },
  });
  expect(res.status(), await res.text()).toBe(200);
  await sepay.dispose();
}

/** Bản giả của Google Identity Services (như account.spec.ts): nút `fake-google` đăng nhập bằng `credential`. */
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

async function prepare(page: Page): Promise<void> {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
}

/** Người mua mới: hồ sơ, Cài đặt → Bỏ quảng cáo (cổng phụ huynh nếu Mầm / Chồi) → đăng nhập → quay lại màn mua. */
async function buyerAtOffer(page: Page, info: TestInfo, age: 'choi' | 'cay'): Promise<void> {
  const email = uniqueEmail(info, age);
  await fakeGoogle(page, `fake:sub-${email}:${email}`);
  await prepare(page);
  await startNewProfile(page, { age });
  await page.getByTestId('open-settings').click();
  await openParentSettings(page);
  await page.getByTestId('settings-open-buy').click();
  if (age !== 'cay') await passParentGate(page);
  await expect(page.getByTestId('buy-sign-in')).toBeVisible();
  await page.getByTestId('buy-sign-in-open').click();
  if (age !== 'cay') await passParentGate(page);
  await page.getByTestId('fake-google').click();
  const consent = page.getByTestId('account-consent-box');
  await expect(consent.or(page.getByTestId('account-signed-in'))).toBeVisible();
  if (await consent.isVisible()) {
    await page.getByTestId('account-consent').check();
    await page.getByTestId('account-consent-next').click();
  }
  await expect(page.getByTestId('account-signed-in')).toBeVisible();
  await page.getByTestId('account-back').click();
  await expect(page.getByTestId('buy-price')).toBeVisible();
}

/** Bấm mua: trả mã đơn và số tiền (đọc từ màn hình). */
async function openOrder(page: Page): Promise<{ code: string; amount: number }> {
  await page.getByTestId('buy-transfer').click();
  await expect(page.getByTestId('transfer-qr').locator('svg')).toBeVisible();
  const code = (await page.getByTestId('transfer-code').textContent())!.trim();
  const amount = Number((await page.getByTestId('transfer-amount').locator('b').textContent())!.replace(/\D/g, ''));
  expect(code).toMatch(/^[A-Z]{2,8}[0-9A-HJKMNP-TV-Z]{6}$/);
  return { code, amount };
}

/** Tài khoản quản trị: đăng nhập một lần (tạo tài khoản), gán vai trò bằng lệnh CLI của máy chủ (`admin:grant`). */
async function adminPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await fakeGoogle(page, `fake:sub-${ADMIN_EMAIL}:${ADMIN_EMAIL}`);
  const api = await request.newContext();
  const signIn = await api.post(`${SERVER}/api/auth/google`, {
    data: {
      idToken: `fake:sub-${ADMIN_EMAIL}:${ADMIN_EMAIL}`,
      client: 'android',
      consent: { version: process.env.CONSENT_VERSION ?? '2026-12-01', adult: true },
    },
  });
  expect(signIn.ok(), await signIn.text()).toBe(true);
  await api.dispose();
  const cli = fileURLToPath(new URL('../../server/dist/cli.js', import.meta.url));
  execFileSync(process.execPath, [cli, 'admin:grant', ADMIN_EMAIL], { env: process.env, stdio: 'pipe' });
  await page.goto(ADMIN);
  await page.getByTestId('fake-google').click();
  await expect(page.getByTestId('admin-email')).toBeVisible();
  return page;
}

test('web: Bỏ quảng cáo → QR + mã đơn → chuyển thiếu "Còn thiếu" → đủ tiền "Đã mở khoá" → tải lại offline vẫn không quảng cáo', async ({
  page,
  context,
}, info) => {
  await buyerAtOffer(page, info, 'choi');
  await shot(page, info, 'buy-offer');
  const { code, amount } = await openOrder(page);
  await expect(page.getByTestId('transfer-status')).toHaveText('Đang chờ chuyển khoản.');
  await shot(page, info, 'buy-qr');

  // Chuyển thiếu (CC-8): màn đơn tự cập nhật (hỏi mỗi 3 giây), QR mới cho số còn thiếu
  const first = Math.floor(amount / 3);
  await fakeSepayWebhook(`chuyen tien ${code.toLowerCase()}`, first);
  await expect(page.getByTestId('transfer-remaining')).toContainText((amount - first).toLocaleString('vi-VN'), {
    timeout: 10_000,
  });
  await shot(page, info, 'buy-underpaid');

  await fakeSepayWebhook(code, amount - first);
  await expect(page.getByTestId('transfer-unlocked')).toBeVisible({ timeout: 10_000 });
  await shot(page, info, 'buy-unlocked');

  // Quyền lưu trên máy (SQLite): mất mạng, tải lại vẫn "đã bỏ quảng cáo"
  await page.getByTestId('buy-back').click();
  await expect(page.getByTestId('settings-ad-free-done')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }),
      );
    }
  });
  await context.setOffline(true);
  await page.reload();
  await page.getByTestId('open-settings').click();
  await openParentSettings(page);
  await expect(page.getByTestId('settings-ad-free-done')).toBeVisible();
  await context.setOffline(false);
});

test('quản trị: giao dịch chưa khớp → gán vào đơn → người mua thấy mở khoá; từ chối → người mua thấy lý do', async ({
  page,
  browser,
}, info) => {
  await buyerAtOffer(page, info, 'cay');
  const { code, amount } = await openOrder(page);
  const note = `E2E ${info.project.name} ${Date.now()}`;
  // Người mua quên ghi mã đơn: giao dịch không khớp, chờ quản trị
  await fakeSepayWebhook(note, amount);

  const admin = await adminPage(browser);
  await admin.getByTestId('tab-transactions').click();
  const row = admin.locator('tr', { hasText: note });
  await row.getByRole('button', { name: 'Gán vào đơn' }).click();
  await admin.getByTestId('assign-q').fill(code);
  await admin.getByTestId('assign-search').click();
  await admin.getByTestId(`assign-pick-${code}`).click();
  await admin.getByTestId('confirm-next').click();
  await admin.getByTestId('confirm-yes').click();
  await expect(admin.getByTestId('tx-done')).toContainText(code);
  await shot(admin, info, 'admin-assign');
  await expect(page.getByTestId('transfer-unlocked')).toBeVisible({ timeout: 10_000 });

  // Người mua thứ hai: quản trị từ chối đơn, người mua thấy lý do
  const second = await (await browser.newContext()).newPage();
  await buyerAtOffer(second, info, 'cay');
  const other = await openOrder(second);
  await admin.getByTestId('tab-orders').click();
  await admin.getByTestId('orders-q').fill(other.code);
  await admin.getByTestId('orders-search').click();
  await admin.getByTestId(`order-open-${other.code}`).click();
  await admin.getByTestId('order-reject').click();
  await admin.getByTestId('confirm-text').fill('Không thấy tiền trên sao kê');
  await admin.getByTestId('confirm-next').click();
  await admin.getByTestId('confirm-yes').click();
  await expect(admin.getByTestId('order-detail-status')).toContainText('Bị từ chối');
  await expect(second.getByTestId('transfer-reason')).toHaveText('Không thấy tiền trên sao kê', { timeout: 10_000 });
  await shot(second, info, 'buy-rejected');
});
