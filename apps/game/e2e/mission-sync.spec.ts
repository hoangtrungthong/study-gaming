import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import {
  editSavedDocs,
  homeHeading,
  muteSpeech,
  openParentSettings,
  savedDocs,
  startNewProfile,
  waitSaved,
} from './helpers';

// Rương ngày qua đồng bộ hai máy (learning-loop việc 11.3, design §5.2, §10): hai máy cùng một tài khoản, cùng một hồ sơ, mỗi
// máy làm một nửa nhiệm vụ hôm nay khi chưa đồng bộ. Gộp xong mới đủ → mỗi máy tự nhận rương ngày; khoá `day:<ngày>` trùng nên
// gộp lại chỉ còn một rương, kho Đèn Pin chỉ cộng một lần. Cần máy chủ + Mailpit như account.spec.ts: chỉ chạy khi có
// `E2E_API=1` (job `account-e2e` của CI); job `e2e` thường bỏ qua file này.
test.skip(!process.env.E2E_API, 'cần máy chủ: E2E_API=1 với db + mailpit + server (docs/deploy.md mục 2)');

test.use({ serviceWorkers: 'block' });

type Claims = Record<string, { at: string; hints: number }>;
type MissionDoc = {
  profileId: string;
  missions: Record<string, { tasks: { id: string }[]; done: string[] }>;
  claims?: Claims;
};

async function prepare(page: Page): Promise<void> {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
}

test.beforeEach(async ({ page }) => prepare(page));

/** Tài khoản Google (giả) riêng cho mỗi lần chạy, mỗi khổ màn hình; hai máy dùng cùng `credential` là cùng tài khoản. */
const uniqueCredential = (info: TestInfo) => {
  const tag = `${info.project.name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  return `fake:sub-sync-${tag}:e2e-sync-${tag}@example.test`;
};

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

/** Trang chủ → Cài đặt → Tài khoản → Google (giả) → đồng ý nếu được hỏi → đã đồng bộ → về trang chủ. */
async function signIn(page: Page): Promise<void> {
  await page.getByTestId('open-settings').click();
  await openParentSettings(page);
  await page.getByTestId('settings-open-account').click();
  await page.getByTestId('fake-google').click();
  const consent = page.getByTestId('account-consent-box');
  const signedIn = page.getByTestId('account-signed-in');
  await expect(consent.or(signedIn)).toBeVisible();
  if (await consent.isVisible()) {
    await page.getByTestId('account-consent').check();
    await page.getByTestId('account-consent-next').click();
  }
  await expect(signedIn).toBeVisible();
  await expect(page.getByTestId('account-sync-status')).toContainText('Đã đồng bộ lúc');
  await page.getByTestId('account-back').click();
  await page.getByRole('button', { name: '← Xong' }).click();
  await expect(homeHeading(page)).toBeVisible();
}

/** Mở thêm một "máy" (context trình duyệt mới, không chung dữ liệu). */
async function otherDevice(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  await prepare(page);
  return page;
}

/** Gói của hồ sơ `profileId` đã lưu trên máy. */
async function savedDoc(page: Page, profileId: string): Promise<MissionDoc> {
  const doc = (await savedDocs(page)).find((d) => d.profileId === profileId);
  expect(doc, `máy chưa có hồ sơ ${profileId}`).toBeDefined();
  return doc as unknown as MissionDoc;
}

/** Gói của hồ sơ trên máy chủ (`POST /api/sync/progress` không gửi gói nào, bằng cookie phiên của trang). */
async function serverDoc(page: Page, profileId: string): Promise<MissionDoc | undefined> {
  const res = await page.request.post('/api/sync/progress', {
    headers: { Origin: new URL(page.url()).origin },
    data: { schema: 1, deviceId: 'e2e-check', docs: [] },
  });
  expect(res.ok()).toBe(true);
  const body = (await res.json()) as { docs?: MissionDoc[] };
  return body.docs?.find((d) => d.profileId === profileId);
}

/** Các rương ngày trong `claims`. */
const dayClaims = (doc: MissionDoc | undefined): Claims =>
  Object.fromEntries(Object.entries(doc?.claims ?? {}).filter(([key]) => key.startsWith('day:')));

/** Đánh dấu xong `ids` trong nhiệm vụ `day` của hồ sơ `profileId` (hồ sơ khác trên máy giữ nguyên). */
const markDone = (profileId: string, day: string, ids: string[]) => (raw: Record<string, unknown>) => {
  const doc = raw as unknown as MissionDoc;
  if (doc.profileId !== profileId) return;
  const mission = doc.missions[day]!;
  mission.done = [...new Set([...mission.done, ...ids])];
};

/** Đường đồng bộ bị chặn trên máy đang "chưa đồng bộ" (`editWithoutSync`) tới lần `reopen` sau. */
const SYNC_ROUTE = '**/api/sync/**';

/**
 * Sửa gói khi máy không gửi được tới máy chủ (như chơi lúc chưa đồng bộ). Chặn đồng bộ tới lần `reopen` sau: lượt đồng bộ
 * khi mở app (`initAccount`, sau `GET /api/me`) chạy nền sau khi trang chủ hiện, bỏ chặn sớm hơn thì nó vẫn lọt lên máy chủ.
 */
async function editWithoutSync(page: Page, edit: (doc: Record<string, unknown>) => void): Promise<void> {
  await page.route(SYNC_ROUTE, (route) => route.abort('internetdisconnected'));
  await editSavedDocs(page, edit);
  await expect(homeHeading(page)).toBeVisible();
}

/**
 * Mở lại app: đã đăng nhập thì app đồng bộ khi mở (`initAccount`). Lượt đồng bộ chạy nền (cả lượt `keepalive` lúc trang cũ
 * đóng), nên người gọi chờ kết quả cần kiểm (gói trên máy chủ / trên máy) bằng `expect.poll`.
 */
async function reopen(page: Page): Promise<void> {
  await page.unroute(SYNC_ROUTE);
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
}

/** Rương ngày hiện một lần trên trang chủ; đóng thì hết. */
async function openDayChest(page: Page): Promise<void> {
  const chest = page.getByTestId('chest');
  await expect(chest).toHaveAttribute('data-chest', 'day');
  await expect(page.getByTestId('chest-hints')).toHaveText('🔦 +1 Đèn Pin');
  await page.getByTestId('chest-close').click();
  await expect(chest).toHaveCount(0);
}

test('Hai máy cùng hồ sơ, mỗi máy một nửa nhiệm vụ hôm nay: sau đồng bộ chỉ một rương ngày (learning-loop 11.3)', async ({
  page: first,
  browser,
}, info) => {
  test.setTimeout(180_000);
  const credential = uniqueCredential(info);

  // Máy một: hồ sơ Cây có nhiệm vụ hôm nay, đăng nhập → hồ sơ và nhiệm vụ lên máy chủ
  await fakeGoogle(first, credential);
  await startNewProfile(first, { age: 'cay' });
  await waitSaved(first, ([doc]) => Object.keys(doc?.missions ?? {}).length > 0);
  const [created] = (await savedDocs(first)) as unknown as MissionDoc[];
  const profileId = created!.profileId;
  const today = Object.keys(created!.missions)[0]!;
  const tasks = created!.missions[today]!.tasks.map((t) => t.id);
  expect(tasks.length).toBeGreaterThanOrEqual(2);
  const half = Math.ceil(tasks.length / 2);
  const [firstHalf, secondHalf] = [tasks.slice(0, half), tasks.slice(half)];
  await signIn(first);

  // Máy hai: hồ sơ riêng, đăng nhập cùng tài khoản → nhận hồ sơ của máy một (cùng nhiệm vụ hôm nay), chuyển sang hồ sơ đó
  const second = await otherDevice(browser);
  try {
    await fakeGoogle(second, credential);
    await startNewProfile(second, { age: 'cay', avatar: 'fox' });
    await signIn(second);
    await second.getByTestId('switch-profile').click();
    await second.getByTestId(`profile-${profileId}`).click();
    await expect(homeHeading(second)).toBeVisible();
    await expect
      .poll(async () => (await savedDoc(second, profileId)).missions[today]?.tasks.map((t) => t.id))
      .toEqual(tasks);

    // Mỗi máy làm một nửa khi chưa đồng bộ: chưa máy nào đủ việc, chưa có rương
    await editWithoutSync(first, markDone(profileId, today, firstHalf));
    await editWithoutSync(second, markDone(profileId, today, secondHalf));
    for (const device of [first, second]) {
      await expect(device.getByTestId('chest')).toHaveCount(0);
      expect(dayClaims(await savedDoc(device, profileId))).toEqual({});
    }

    // Máy một gửi nửa của mình: máy chủ có nửa đó, chưa đủ việc nên chưa rương
    await reopen(first);
    await expect
      .poll(async () => (await serverDoc(first, profileId))?.missions[today]?.done.sort())
      .toEqual([...firstHalf].sort());
    await expect(first.getByTestId('chest')).toHaveCount(0);
    expect(dayClaims(await savedDoc(first, profileId))).toEqual({});

    // Máy hai gửi nửa còn lại, nhận gói gộp đủ việc → nhận rương ngày ngay trong lần lưu gói gộp, mở được trên máy này
    await reopen(second);
    await openDayChest(second);
    await expect.poll(async () => Object.keys(dayClaims(await savedDoc(second, profileId)))).toEqual([`day:${today}`]);
    const secondClaims = dayClaims(await savedDoc(second, profileId));

    // Máy một nhận gói gộp (đủ việc): cũng có rương ngày của hôm nay (tự nhận, hoặc của máy hai nếu đã lên máy chủ), mở được một
    // lần trên máy này
    await reopen(first);
    await openDayChest(first);
    await expect.poll(async () => Object.keys(dayClaims(await savedDoc(first, profileId)))).toEqual([`day:${today}`]);

    // Đồng bộ thêm một vòng cả hai máy: máy chủ và hai máy đều chỉ có một rương ngày, cùng một bản ghi (gộp giữ lần nhận sớm
    // hơn: của máy hai, nhận trước), 1 Đèn Pin; không rương nào hiện lại
    await reopen(second);
    await expect.poll(async () => Object.keys(dayClaims(await serverDoc(second, profileId)))).toEqual([`day:${today}`]);
    const server = dayClaims(await serverDoc(second, profileId));
    expect(server).toEqual(secondClaims);
    expect(server[`day:${today}`]?.hints).toBe(1);
    await reopen(first);
    for (const device of [first, second]) {
      await expect.poll(async () => dayClaims(await savedDoc(device, profileId))).toEqual(server);
      await expect(device.getByTestId('chest')).toHaveCount(0);
    }
    const final = await serverDoc(first, profileId);
    expect(final?.missions[today]?.done.sort()).toEqual([...tasks].sort());
    expect(dayClaims(final)).toEqual(server);
  } finally {
    await second.context().close();
  }
});
