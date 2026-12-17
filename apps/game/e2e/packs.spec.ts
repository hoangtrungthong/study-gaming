import { createHash, createPrivateKey, sign } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { decks, phrases, regions, type PackContent, type PackIndex, type Region } from '@study/content';
import {
  editSavedDocs,
  homeHeading,
  muteSpeech,
  openParentSettings,
  savedDocs,
  shot,
  startNewProfile,
} from './helpers';

// Gói nội dung tải về (engagement design §8.6–§8.9): máy phát gói giả bằng `page.route` (cùng origin, `/packs/`), gói ký bằng
// cặp khoá thử của lượt chạy (`playwright.config.ts`, bản build `PACKS_E2E=1`). Không có khoá thật nào trong repo.

const { keyId } = JSON.parse(process.env.E2E_PACKS_PUBLIC!) as { keyId: string };
const privateKey = createPrivateKey(process.env.E2E_PACKS_PRIVATE!);
const enc = (text: string) => Buffer.from(text, 'utf8');
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const signed = (bytes: Buffer) =>
  enc(sign('sha256', bytes, { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64'));
const AUDIO = 'audio/en-kokoro-emma/0123456789abcdef.m4a';

/** Vùng `draft` đầu tiên của đảo tiếng Anh trong bản app: gói mang bản đã duyệt của nó. */
const region: Region = {
  ...regions.en.find((r) => r.status === 'draft')!,
  status: 'reviewed',
  titleVi: 'Vùng mới của gói',
};
const PACK_ID = '2027-01-en-1';

/** Tệp của một gói (đường dưới `/packs/`). `badSignature`: chữ ký của byte khác. */
function packFiles(id: string, seq: number, opts: { badSignature?: boolean } = {}): Record<string, Buffer> {
  const content: PackContent = {
    regions: [region],
    items: [],
    levelIds: region.levels.map((l) => l.id),
    voices: [{ id: 'en-kokoro-emma', lang: 'en', engine: 'kokoro', label: 'English UK (Kokoro, Emma)', accent: 'uk' }],
    clips: { 'en-kokoro-emma': { [`en|${region.titleTarget}`]: `packs/${id}/${AUDIO}` } },
  };
  const contentBytes = enc(JSON.stringify(content));
  const audio = enc('âm thanh thử của gói');
  const index: PackIndex = {
    format: 1,
    id,
    seq,
    keyId,
    createdAt: '2027-01-01T00:00:00.000Z',
    subject: 'en',
    requires: [],
    minContent: '0',
    games: [...new Set(region.levels.map((l) => l.game))],
    size: contentBytes.length + audio.length,
    files: {
      'content.json': { sha256: sha(contentBytes), size: contentBytes.length },
      [AUDIO]: { sha256: sha(audio), size: audio.length, voice: 'en-kokoro-emma' },
    },
  };
  const indexBytes = enc(JSON.stringify(index));
  return {
    [`${id}/pack.json`]: indexBytes,
    [`${id}/pack.json.sig`]: signed(opts.badSignature ? enc('byte khác') : indexBytes),
    [`${id}/content.json`]: contentBytes,
    [`${id}/${AUDIO}`]: audio,
  };
}

function catalogFiles(sizes: Record<string, number>, opts: { revoked?: string[]; issuedAt?: string } = {}) {
  const catalog = {
    format: 1,
    issuedAt: opts.issuedAt ?? '2026-01-02T00:00:00.000Z',
    keyId,
    packs: Object.entries(sizes).map(([id, size], i) => ({ id, seq: i + 1, subject: 'en', size, requires: [] })),
    revoked: opts.revoked ?? [],
    retiredKeys: [],
  };
  const bytes = enc(JSON.stringify(catalog));
  return { 'catalog.json': bytes, 'catalog.json.sig': signed(bytes) };
}

const packSize = (files: Record<string, Buffer>, id: string) =>
  (JSON.parse(files[`${id}/pack.json`]!.toString()) as PackIndex).size;

/** Máy phát gói giả; ghi lại các yêu cầu (để kiểm không có cookie / định danh). */
async function servePacks(page: Page, files: Record<string, Buffer>) {
  const requests: { url: string; headers: Record<string, string> }[] = [];
  await page.route('**/packs/**', async (route) => {
    const url = new URL(route.request().url());
    requests.push({ url: url.pathname, headers: await route.request().allHeaders() });
    const body = files[url.pathname.replace(/^\/packs\//, '')];
    await (body ? route.fulfill({ status: 200, body }) : route.fulfill({ status: 404, body: '' }));
  });
  return requests;
}

/** Ghi lại URL các file âm thanh app phát; giả là phát xong (trình duyệt thử không giải mã được byte giả). */
async function recordPlayback(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const played: string[] = [];
    Object.defineProperty(window, '__played', { value: played });
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      played.push(this.src);
      setTimeout(() => this.onended?.(new Event('ended')));
      return Promise.resolve();
    };
  });
}

async function openCorner(page: Page): Promise<void> {
  await page.getByTestId('open-settings').click();
  await openParentSettings(page);
  await page.getByTestId('open-parent-corner').click();
  await expect(page.getByTestId('parent-corner')).toBeVisible();
}

async function backHome(page: Page): Promise<void> {
  await page.getByTestId('parent-corner-back').click();
  await page.getByRole('button', { name: '← Xong' }).click();
  await expect(homeHeading(page)).toBeVisible();
}

async function downloadInCorner(page: Page, result: string): Promise<void> {
  await openCorner(page);
  const button = page.getByTestId('parent-packs-download');
  await expect(button).toHaveText(/^Tải \(\d+ MB\)$/);
  await button.click();
  await expect(page.getByTestId('parent-packs-result')).toHaveText(result);
}

const spoke = (page: Page, text: string) =>
  page.evaluate(
    (t) =>
      (window as unknown as { __speechRuns: { text: string }[][] }).__speechRuns.flat().filter((s) => s.text === t)
        .length,
    text,
  );

async function regionShown(page: Page, shown: boolean): Promise<void> {
  await page.getByTestId('island-en').click();
  await expect(page.getByTestId('map-path')).toBeVisible();
  await expect(page.getByTestId(`region-${region.id}`)).toHaveCount(shown ? 1 : 0);
  await page.getByTestId('island-back').click();
}

const packsState = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem('tomo.packs.v1') ?? 'null') as { packs: { id: string; status: string }[] },
  );

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
  await recordPlayback(page);
});

test('Bố mẹ tải gói ở Góc phụ huynh: vùng mới hiện, Tomo báo một lần, Góc phụ huynh liệt kê, chơi offline có tiếng', async ({
  page,
  context,
}, info) => {
  const files = packFiles(PACK_ID, 1);
  const requests = await servePacks(page, { ...files, ...catalogFiles({ [PACK_ID]: packSize(files, PACK_ID) }) });
  // Trang có cookie cùng origin: yêu cầu tải gói vẫn không mang theo (credentials: 'omit')
  await context.addCookies([{ name: 'tomo-e2e', value: '1', url: info.project.use.baseURL! }]);
  await startNewProfile(page);
  // Không biết loại mạng (trình duyệt thử không có `navigator.connection.type`): chỉ kiểm danh mục, chưa tải
  await expect.poll(() => requests.map((r) => r.url)).toEqual(['/packs/catalog.json', '/packs/catalog.json.sig']);
  await regionShown(page, false);

  await downloadInCorner(page, 'Đã cài xong nội dung mới.');
  await expect(page.getByTestId(`parent-pack-${PACK_ID}`)).toContainText(decks.en.titleVi);
  await expect(page.getByTestId(`parent-pack-${PACK_ID}`)).toContainText(region.titleVi);
  await expect(page.getByTestId('parent-packs-download')).toHaveCount(0);
  await shot(page, info, 'parent-packs');
  // Yêu cầu tải không kèm cookie hay mã máy / mã hồ sơ (CP-Q9)
  for (const r of requests) {
    expect(r.headers.cookie).toBeUndefined();
    expect(r.headers.authorization).toBeUndefined();
    expect(r.url).not.toContain('?');
  }

  await backHome(page);
  await expect.poll(() => spoke(page, phrases.newContent)).toBe(1);
  await regionShown(page, true);
  await shot(page, info, 'packs-map');

  // Mở lại: Tomo không báo lại; bản đồ vẫn có vùng (gộp lúc khởi động)
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await page.waitForTimeout(500);
  expect(await spoke(page, phrases.newContent)).toBe(0);

  // Mất mạng: vùng của gói còn, tên vùng đọc bằng âm thanh của gói từ Cache Storage (URL blob)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await page.getByTestId('island-en').click();
  await page.getByTestId(`listen-${region.id}`).click();
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __played: string[] }).__played.some((u) => u.startsWith('blob:'))),
    )
    .toBe(true);
  await context.setOffline(false);
});

test('Wi-Fi: mở trang chủ là tự tải gói nền', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: { type: 'wifi' }, configurable: true });
  });
  const files = packFiles(PACK_ID, 1);
  await servePacks(page, { ...files, ...catalogFiles({ [PACK_ID]: packSize(files, PACK_ID) }) });
  await startNewProfile(page);
  await expect.poll(async () => (await packsState(page))?.packs.map((p) => p.status)).toEqual(['active']);
  await regionShown(page, true);
});

test('Gói ký sai bị bỏ: không có vùng mới', async ({ page }) => {
  const files = packFiles(PACK_ID, 1, { badSignature: true });
  await servePacks(page, { ...files, ...catalogFiles({ [PACK_ID]: packSize(files, PACK_ID) }) });
  await startNewProfile(page);
  await downloadInCorner(page, 'Chưa tải được, thử lại sau nhé.');
  await expect(page.getByTestId('parent-packs-none')).toBeVisible();
  await backHome(page);
  await regionShown(page, false);
});

test('Gói bị thu hồi: vùng biến mất, sao của màn trong gói vẫn còn trong tiến độ', async ({ page }) => {
  const files = packFiles(PACK_ID, 1);
  const served = { ...files, ...catalogFiles({ [PACK_ID]: packSize(files, PACK_ID) }) };
  await servePacks(page, served);
  await startNewProfile(page);
  await downloadInCorner(page, 'Đã cài xong nội dung mới.');
  const levelId = region.levels[0]!.id;
  await editSavedDocs(page, (doc) => {
    (doc.levels as Record<string, unknown>)[levelId] = { bestStars: 3, firstDoneAt: '2027-01-03T00:00:00.000Z' };
  });
  await expect(homeHeading(page)).toBeVisible();
  // Danh mục hôm sau thu hồi gói; lần kiểm tự động của ngày mới (giả bằng cách xoá ngày kiểm) nhận lệnh thu hồi
  Object.assign(
    served,
    catalogFiles({ [PACK_ID]: packSize(files, PACK_ID) }, { revoked: [PACK_ID], issuedAt: '2026-01-04T00:00:00.000Z' }),
  );
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('tomo.packs.v1')!) as Record<string, unknown>;
    delete state.lastCheck;
    localStorage.setItem('tomo.packs.v1', JSON.stringify(state));
  });
  await page.reload();
  await expect.poll(async () => (await packsState(page))?.packs).toEqual([]);
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await regionShown(page, false);
  expect((await savedDocs(page))[0]!.levels[levelId]?.bestStars).toBe(3);
});

test('Gói làm app lỗi lúc khởi động: lần mở sau tắt gói, mở bằng dữ liệu đóng gói', async ({ page }) => {
  const files = packFiles(PACK_ID, 1);
  await servePacks(page, { ...files, ...catalogFiles({ [PACK_ID]: packSize(files, PACK_ID) }) });
  await startNewProfile(page);
  await downloadInCorner(page, 'Đã cài xong nội dung mới.');
  await backHome(page);
  // Giả lần khởi động trước dừng trước khi trang chủ hiện: cờ quay lui còn
  await page.evaluate(() => localStorage.setItem('tomo.packs.booting', '1'));
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  expect((await packsState(page))?.packs.map((p) => p.status)).toEqual(['disabled']);
  await regionShown(page, false);
});
