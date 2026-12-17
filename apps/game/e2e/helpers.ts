import { expect, type BrowserContext, type Locator, type Page, type TestInfo } from '@playwright/test';
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { toRomaji } from 'wanakana';
import { decks, phrases, regions, type AgeGroup, type GameKind, type LearnItem, type Subject } from '@study/content';

export function findItem(subject: Subject, id: string): LearnItem {
  const item = decks[subject].items.find((i) => i.id === id);
  if (!item) throw new Error(`Không có từ ${id}`);
  return item;
}

/** Cách gõ đáp án: tiếng Nhật gõ romaji (kiểm cả đường đổi romaji → かな), môn khác gõ đúng từ. */
export function typedAnswer(subject: Subject, item: LearnItem): string {
  return subject === 'ja' ? toRomaji(item.reading ?? item.term) : item.term;
}

export async function shot(page: Page, info: TestInfo, name: string): Promise<void> {
  await page.screenshot({ path: info.outputPath(`${name}-${info.project.name}.png`), fullPage: true });
}

/** Khổ điện thoại hẹp nhất app phải vừa (audit 2026-12-10, F-01). */
export const PHONE_SIZE = { width: 390, height: 844 };

/**
 * Ở khổ điện thoại 390 px, màn đang mở không trượt ngang (độ tràn `scrollWidth - clientWidth` như audit đo). Đổi khổ màn tạm
 * thời rồi trả lại khổ cũ, nên gọi được giữa bất kỳ test nào (máy tính hay điện thoại).
 */
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const before = page.viewportSize()!;
  await page.setViewportSize(PHONE_SIZE);
  try {
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), {
        message: 'trang tràn ngang ở khổ 390 px',
      })
      .toBe(0);
  } finally {
    await page.setViewportSize(before);
  }
}

/** Một câu giọng đọc đã "đọc":`lang` là hai chữ đầu mã ngôn ngữ (`vi`, `en`, `ja`). */
export interface Spoken {
  lang: string;
  text: string;
}

/**
 * Tắt giọng đọc của trình duyệt để test không phụ thuộc máy chạy test. Giọng giả đọc xong ngay và ghi lại từng câu,
 * chia theo lượt đọc (mỗi lần app huỷ giọng cũ là một lượt mới), để test biết Tomo đang đọc gì ở những trò chỉ cho
 * nghe mà không hiện chữ (Nghe Chọn, Viết Lại Từ).
 */
export async function muteSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const runs: { lang: string; text: string }[][] = [[]];
    const voices = ['vi-VN', 'en-US', 'en-GB', 'ja-JP'].map((lang) => ({
      lang,
      name: lang,
      voiceURI: lang,
      localService: true,
      default: false,
    }));
    class Utterance {
      voice: unknown = null;
      lang = '';
      rate = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(readonly text: string) {}
    }
    Object.defineProperty(window, '__speechRuns', { value: runs });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true });
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => voices,
        speak: (u: Utterance) => {
          runs.at(-1)!.push({ lang: u.lang.slice(0, 2), text: u.text });
          (window as unknown as { __lastVoice: string }).__lastVoice = u.lang;
          setTimeout(() => u.onend?.());
        },
        cancel: () => runs.push([]),
      },
    });
  });
}

/** Các câu của lượt đọc hiện tại (xem `muteSpeech`). */
export async function currentSpeech(page: Page): Promise<Spoken[]> {
  return page.evaluate(() => (window as unknown as { __speechRuns: Spoken[][] }).__speechRuns.at(-1)!);
}

// ---------- Luồng mở app: hồ sơ → cảnh mở đầu → trang chủ → đảo (bản đồ / Chơi tự do) ----------

export interface NewProfile {
  /** Nhóm tuổi, mặc định Chồi. */
  age?: AgeGroup;
  avatar?: string;
  nickname?: string;
}

/** Điền màn tạo hồ sơ đang mở: nhóm tuổi → hình → biệt danh → Xong. */
export async function fillProfileForm(page: Page, profile: NewProfile = {}): Promise<void> {
  const next = page.getByTestId('profile-next');
  await page.getByTestId(`profile-age-${profile.age ?? 'choi'}`).click();
  // Chọn Cây khi tạo hồ sơ phải qua cổng phụ huynh (spec mvp-ads CK-4)
  if (profile.age === 'cay') await passParentGate(page);
  await next.click();
  await page.getByTestId(`profile-avatar-${profile.avatar ?? 'cat'}`).click();
  await next.click();
  await expect(page.getByTestId('profile-nickname')).toBeVisible();
  if (profile.nickname) await page.getByTestId('profile-nickname').fill(profile.nickname);
  await next.click();
}

export const homeHeading = (page: Page): Locator =>
  page.getByRole('heading', { name: 'Tomo và Quần đảo Tri Thức', level: 1 });

/** Mở app lần đầu: tạo hồ sơ, bỏ qua cảnh mở đầu, tới trang chủ. */
export async function startNewProfile(page: Page, profile: NewProfile = {}): Promise<void> {
  await page.goto('/');
  await fillProfileForm(page, profile);
  await page.getByTestId('intro-skip').click();
  await expect(homeHeading(page)).toBeVisible();
}

export const abcHeading = (page: Page): Locator => page.getByRole('heading', { name: 'Góc chữ cái', level: 1 });

/**
 * Mở app lần đầu với hồ sơ Hạt (`profile-age-hat`, không qua cổng phụ huynh), bỏ qua cảnh mở đầu, tới góc chữ cái. Góc chữ
 * cái chỉ có khi màn chữ cái đã hiện (file đã duyệt, hoặc bản xem trước bản nháp); trước đó Hạt vào trang chủ thường.
 */
export async function startHatProfile(page: Page, profile: Omit<NewProfile, 'age'> = {}): Promise<void> {
  await page.goto('/');
  await fillProfileForm(page, { ...profile, age: 'hat' });
  await page.getByTestId('intro-skip').click();
  await expect(abcHeading(page)).toBeVisible();
}

/** Mở app lần đầu khi có mạng, chờ service worker cài xong và nắm quyền trang, rồi tắt mạng và tải lại. */
export async function goOffline(page: Page, context: BrowserContext): Promise<void> {
  await muteSpeech(page);
  await page.goto('/');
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
}

/** Từ trang chủ mở bản đồ một đảo. */
export async function openIsland(page: Page, subject: Subject): Promise<void> {
  await page.getByTestId(`island-${subject}`).click();
  await expect(page.getByTestId('free-play')).toBeVisible();
}

/** Từ trang chủ mở một trò trong Chơi tự do của đảo (trò phải đang mở). */
export async function openFreeGame(page: Page, subject: Subject, game: GameKind): Promise<void> {
  await openIsland(page, subject);
  await page.getByTestId('free-play').click();
  await page.getByTestId(`play-${game}`).click();
}

/** Hồ sơ mới (Chồi) rồi vào thẳng một trò Chơi tự do (chỉ màn 1 mở: trò dùng từ của màn 1). */
export async function newProfileFreeGame(page: Page, subject: Subject, game: GameKind): Promise<void> {
  await startNewProfile(page);
  await openFreeGame(page, subject, game);
}

/** Câu đọc của một từ (giống `termSegment`): tiếng Nhật đọc cách đọc かな. */
export const spokenOf = (item: LearnItem): string => item.reading ?? item.term;

/** Từ Tomo đang đọc làm đề, trong số `candidates` (đề chỉ cho nghe, không hiện chữ). */
export async function heardItem(page: Page, subject: Subject, candidates: readonly LearnItem[]): Promise<LearnItem> {
  const lang = decks[subject].termLang;
  let found: LearnItem | undefined;
  await expect
    .poll(async () => {
      const said = (await currentSpeech(page)).filter((s) => s.lang === lang).map((s) => s.text);
      found = candidates.find((item) => said.includes(spokenOf(item)));
      return found?.id;
    })
    .toBeTruthy();
  return found!;
}

/** Phần sau `prefix` của `data-testid` các phần tử có mã bắt đầu bằng `prefix`. */
export async function testIds(page: Page, prefix: string): Promise<string[]> {
  return page
    .locator(`[data-testid^="${prefix}"]`)
    .evaluateAll((els, p) => els.map((e) => e.getAttribute('data-testid')!.slice(p.length)), prefix);
}

export interface MatchPlay {
  /** Số cặp phải thấy (nhóm Chồi: 4). */
  pairs?: number;
  /** Ghép sai cặp đầu một lần trước. */
  mistake?: boolean;
  /** Dùng một Đèn Pin ở cặp đầu. */
  hint?: boolean;
  /** Chạy sau khi ghép xong cặp đầu (vd. kiểm thẻ kiến thức). */
  afterFirst?: (id: string) => Promise<void>;
}

/** Ghép Đôi: ghép hết các cặp, trả về mã các từ của trò. */
export async function playMatch(page: Page, opts: MatchPlay = {}): Promise<string[]> {
  const left = page.locator('[data-testid^="left-"]');
  await expect(left).toHaveCount(opts.pairs ?? 4);
  const ids = await testIds(page, 'left-');
  await page.getByTestId(`left-${ids[0]}`).click();
  if (opts.mistake) {
    await page.getByTestId(`right-${ids[1]}`).click();
    await expect(page.getByTestId(`right-${ids[1]}`)).toBeEnabled();
    // Ghép sai không bỏ chọn bên trái: chạm tiếp nghĩa đúng là được.
    await expect(page.getByTestId(`left-${ids[0]}`)).toHaveClass(/selected/);
  }
  if (opts.hint) {
    const hint = page.getByTestId('match-hint');
    const before = Number(await hint.locator('b').textContent());
    await hint.click();
    await expect(hint.locator('b')).toHaveText(String(before - 1));
  }
  await page.getByTestId(`right-${ids[0]}`).click();
  await opts.afterFirst?.(ids[0]!);
  for (const id of ids.slice(1)) {
    await page.getByTestId(`left-${id}`).click();
    await page.getByTestId(`right-${id}`).click();
  }
  return ids;
}

/** Viết Lại Từ: gõ đúng hết các từ; `mistakeAt`: gõ một từ khác trước ở lượt đó. */
export async function playWrite(page: Page, subject: Subject, mistakeAt?: number): Promise<void> {
  // Số lượt: tối đa WRITE_ROUNDS của nhóm, ít hơn khi lượt chính chỉ gặp ít từ mới (App chỉ hỏi từ vừa gặp).
  const progress = page.getByText(/^1\/\d+$/);
  await expect(progress).toBeVisible();
  const rounds = Number((await progress.textContent())!.split('/')[1]);
  expect(rounds).toBeGreaterThan(0);
  const input = page.getByTestId('write-input');
  for (let round = 1; round <= rounds; round++) {
    await expect(page.getByText(`${round}/${rounds}`, { exact: true })).toBeVisible();
    const item = await heardItem(page, subject, decks[subject].items);
    if (round === mistakeAt) {
      const first = [...spokenOf(item)][0];
      const other = decks[subject].items.find((i) => [...spokenOf(i)][0] !== first)!;
      await input.pressSequentially(typedAnswer(subject, other), { delay: 10 });
      await page.getByTestId('write-check').click();
      // Gõ sai: ô chữ đầu báo đỏ, chưa được sang từ sau.
      await expect(page.getByTestId('write-box').first()).toHaveClass(/bad/);
      await expect(page.getByTestId('write-done')).toBeHidden();
      await input.fill('');
    }
    await input.pressSequentially(typedAnswer(subject, item), { delay: 10 });
    await page.getByTestId('write-check').click();
    await expect(page.getByTestId('write-done')).toContainText(item.term);
    await page.getByTestId('write-next').click();
  }
}

/** Nhãn nút của bảng kết quả khi màn còn bước Viết Lại Từ / khi màn sau đã mở. */
export const WRITE_NEXT = 'Tiếp: Viết Lại Từ';
export const LEVEL_NEXT = 'Màn tiếp';

/** Bảng kết quả trò chính đang hiện: màn có từ mới thì làm nốt Viết Lại Từ. Trả về bảng kết quả cuối của màn. */
export async function finishWithWrite(page: Page, subject: Subject): Promise<Locator> {
  const result = page.getByTestId('result');
  await expect(result).toBeVisible();
  const next = result.getByTestId('result-next');
  if ((await next.count()) > 0 && (await next.textContent())?.trim() === WRITE_NEXT) {
    await next.click();
    await expect(page.getByRole('heading', { name: 'Viết Lại Từ' })).toBeVisible();
    await playWrite(page, subject);
    await expect(result).toBeVisible();
  }
  return result;
}

// ---------- Bảng tô nét (Vẽ Kana, Tô Chữ) ----------

/** Điểm trong khung toạ độ nét (0…109). */
export type Point = [number, number];
const BOX = 109; // khung toạ độ nét của KanjiVG và của bảng vẽ

/** Lấy thưa các điểm của nét mẫu (giữ điểm đầu, điểm cuối). */
function sparse(points: readonly Point[], step = 8): Point[] {
  const out: Point[] = [points[0]!];
  for (const p of points.slice(1, -1)) {
    const last = out.at(-1)!;
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= step) out.push(p);
  }
  out.push(points.at(-1)!);
  return out;
}

const nextFrame = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => r())));

/** Vẽ một nét lên bảng tô (`kana-board`, `trace-board`): chuột trên máy tính, chạm thật (touch) trên điện thoại. */
export async function drawStroke(
  page: Page,
  points: readonly Point[],
  touch: boolean,
  boardId = 'kana-board',
): Promise<void> {
  const board = page.getByTestId(boardId);
  const box = (await board.boundingBox())!;
  const screen = sparse(points).map(([x, y]) => ({
    x: box.x + (x / BOX) * box.width,
    y: box.y + (y / BOX) * box.height,
  }));
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [screen[0]!] });
    for (const p of screen.slice(1)) {
      await nextFrame(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
    }
    await nextFrame(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    return;
  }
  await page.mouse.move(screen[0]!.x, screen[0]!.y);
  await page.mouse.down();
  for (const p of screen.slice(1)) {
    await nextFrame(page);
    await page.mouse.move(p.x, p.y);
  }
  await nextFrame(page);
  await page.mouse.up();
}

// ---------- Đọc tiến độ app đã lưu xuống máy (file SQLite trong IndexedDB, chỉ đọc) ----------

/** Phần gói tiến độ (`ProgressDoc`) test cần đọc. */
export interface SavedDoc {
  profileId: string;
  levels: Record<string, { bestStars: number }>;
  activeDays: string[];
  byDevice: Record<
    string,
    { hintsUsed: number; review: { runs: number }; xp?: Record<string, number>; skipTries?: Record<string, string[]> }
  >;
  /** Vùng đã vượt (engagement gói 6). */
  skips?: Record<string, { at: string; score: number }>;
  /** Đèn Năng Lượng của Cây (engagement gói 6). */
  energy?: { lamps: number; at: string };
  missions: Record<string, { done: string[] }>;
  settings: { englishAccent?: string; soundEffects?: boolean; littleQwerty?: boolean; playLimit?: number | null };
  /** Lịch ôn (review-srs, learning-loop gói 5): itemId → khoảng ngày, hệ số dễ, số lần quên, ngày đến hạn. */
  srs: Record<string, { ivl: number; ease: number; lapses: number; due: string }>;
  /** Nhà của Tomo (phase-2 §7): đồ thưởng đã nhận, đồ đang bày ở mỗi ô (gói cũ chưa có). */
  decor?: { bonus: Record<string, string>; room: Record<string, string> };
  /** `false` khi hồ sơ chưa xem / bỏ qua cảnh mở đầu. */
  introSeen?: boolean;
}

/** Tổng số lượt ôn đã bắt đầu của một gói (mọi máy). */
export const reviewRunsOf = (doc: SavedDoc): number =>
  Object.values(doc.byDevice).reduce((sum, c) => sum + c.review.runs, 0);

/**
 * Nghe Chọn: chọn đúng từ vừa nghe ở mọi đề. Số đề đọc từ màn hình ("1/N"), số lựa chọn theo nhóm tuổi; `subject` để biết
 * giọng đọc của đề.
 */
export async function playListen(page: Page, subject: Subject): Promise<void> {
  const progress = page.getByText(/^1\/\d+$/);
  await expect(progress).toBeVisible();
  const rounds = Number((await progress.textContent())!.split('/')[1]);
  for (let round = 1; round <= rounds; round++) {
    await expect(page.getByText(`${round}/${rounds}`, { exact: true })).toBeVisible();
    const options = (await testIds(page, 'listen-option-')).map((id) => findItem(subject, id));
    const answer = await heardItem(page, subject, options);
    await page.getByTestId(`listen-option-${answer.id}`).click();
    await page.getByTestId('listen-next').click();
  }
}

let sqlJs: Promise<SqlJsStatic> | null = null;

/**
 * Các gói tiến độ trong file DB app đã lưu vào IndexedDB, theo thứ tự tạo hồ sơ (chưa có file thì `[]`). App ghi file sau
 * mỗi thay đổi nhưng không chờ ghi xong, nên trước khi tải lại trang test chờ file có thay đổi cần kiểm (`waitSaved`).
 * `dbName`: tên DB IndexedDB (bản xem trước bản nháp dùng `tomo-draft-preview`).
 */
export async function savedDocs(page: Page, dbName = 'tomo'): Promise<SavedDoc[]> {
  const bytes = await page.evaluate(async (name) => {
    // Chỉ mở khi app đã tạo DB: mở `tomo` khi chưa có sẽ tạo DB rỗng và làm hỏng lần mở của app.
    if (!(await indexedDB.databases()).some((d) => d.name === name)) return null;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(name);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      if (!db.objectStoreNames.contains('files')) return null;
      const req = db.transaction('files', 'readonly').objectStore('files').get('progress.sqlite');
      const data = await new Promise<Uint8Array | undefined>((resolve, reject) => {
        req.onsuccess = () => resolve(req.result as Uint8Array | undefined);
        req.onerror = () => reject(req.error);
      });
      return data ? Array.from(data) : null;
    } finally {
      db.close();
    }
  }, dbName);
  if (!bytes) return [];
  const SQL = await (sqlJs ??= initSqlJs());
  const db = new SQL.Database(Uint8Array.from(bytes));
  try {
    const rows = db.exec('SELECT doc FROM progress ORDER BY rowid')[0]?.values ?? [];
    return rows.map(([doc]) => JSON.parse(String(doc)) as SavedDoc);
  } finally {
    db.close();
  }
}

/** Trang tĩnh cùng origin, không script, có trong precache của service worker: dùng cho `editSavedDocs` khi mất mạng. */
export const STATIC_PAGE = '/privacy.html';

/**
 * Sửa gói tiến độ đã lưu như dữ liệu có sẵn trên máy (vd. hồ sơ đã xong một bài chưa có màn để chơi tới). Rời app sang một
 * trang trống cùng origin trước để app không ghi đè file, sửa mọi gói (mọi hồ sơ) bằng `edit`, rồi mở lại app ở `/`. Có
 * service worker (test mất mạng) thì `via = STATIC_PAGE`: trang trống giả bị service worker trả `index.html` (app chạy lên).
 */
export async function editSavedDocs(
  page: Page,
  edit: (doc: Record<string, unknown>) => void,
  dbName = 'tomo',
  via?: string,
): Promise<void> {
  const blank = via ?? '/e2e-blank.html';
  if (!via)
    await page.route(`**${blank}`, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>blank</title>' }),
    );
  await page.goto(blank);
  const bytes = await page.evaluate(async (name) => {
    // Chưa có DB thì không mở: mở sẽ tạo DB rỗng và làm hỏng lần mở của app (như `savedDocs`)
    if (!(await indexedDB.databases()).some((d) => d.name === name)) return null;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(name);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const req = db.transaction('files', 'readonly').objectStore('files').get('progress.sqlite');
    const data = await new Promise<Uint8Array | undefined>((resolve, reject) => {
      req.onsuccess = () => resolve(req.result as Uint8Array | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return data ? Array.from(data) : null;
  }, dbName);
  if (!bytes) throw new Error('Chưa có file tiến độ để sửa: chờ app lưu (`waitSaved`) trước');
  const SQL = await (sqlJs ??= initSqlJs());
  const db = new SQL.Database(Uint8Array.from(bytes));
  const rows = db.exec('SELECT rowid, doc FROM progress')[0]?.values ?? [];
  for (const [rowid, raw] of rows) {
    const doc = JSON.parse(String(raw)) as Record<string, unknown>;
    edit(doc);
    db.run('UPDATE progress SET doc = ? WHERE rowid = ?', [JSON.stringify(doc), Number(rowid)]);
  }
  const out = Array.from(db.export());
  db.close();
  await page.evaluate(
    async ({ name, data }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(name);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').put(Uint8Array.from(data), 'progress.sqlite');
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    { name: dbName, data: out },
  );
  if (!via) await page.unroute(`**${blank}`);
  await page.goto('/');
}

/** Chờ tới khi file đã lưu thoả `check` (vd. đã có sao của màn vừa chơi). */
export async function waitSaved(page: Page, check: (docs: SavedDoc[]) => boolean, dbName = 'tomo'): Promise<void> {
  await expect
    .poll(async () => check(await savedDocs(page, dbName)), { message: 'tiến độ chưa được lưu xuống máy' })
    .toBe(true);
}

/** Tổng Đèn Pin đã dùng của một gói (mọi máy). */
export const hintsUsedOf = (doc: SavedDoc): number =>
  Object.values(doc.byDevice).reduce((sum, c) => sum + c.hintsUsed, 0);

/**
 * Mở phần của bố mẹ trong Cài đặt đang hiện (UI-8): giữ yên nút "Dành cho bố mẹ" tới khi cổng phụ huynh hiện (2 giây) rồi
 * trả lời phép tính.
 */
export async function openParentSettings(page: Page): Promise<void> {
  const hold = page.getByTestId('parent-hold');
  await hold.scrollIntoViewIfNeeded();
  const box = (await hold.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.getByTestId('parent-gate')).toBeVisible();
  await page.mouse.up();
  await passParentGate(page);
  await expect(page.getByTestId('settings-parent')).toBeVisible();
}

/** Trả lời cổng phụ huynh đang mở: đọc phép tính trên màn hình và gõ kết quả (CC-19, CC-27). */
export async function passParentGate(page: Page): Promise<void> {
  const text = (await page.getByTestId('gate-question').textContent()) ?? '';
  const m = /(\d+)\s*([+×])\s*(\d+)/.exec(text);
  if (!m) throw new Error(`Không đọc được phép tính của cổng phụ huynh: ${text}`);
  const [a, b] = [Number(m[1]), Number(m[3])];
  await page.getByTestId('gate-answer').fill(String(m[2] === '+' ? a + b : a * b));
  await page.getByTestId('gate-submit').click();
  await page.getByTestId('parent-gate').waitFor({ state: 'detached' });
}

// ---------- Luyện Gõ (phase-2 design §2.4) ----------

export interface TypingPlay {
  /** Ở lượt này (đếm từ 0) bấm một phím đã học nhưng sai trước, rồi mới gõ đúng. */
  mistakeAt?: number;
}

/**
 * Gõ hết bài phím đang mở (chỉ bài phím: bài từ không có `typing-letter`): lượt chẵn bằng phím thật (`page.keyboard`, theo vị
 * trí phím), lượt lẻ chạm phím trên màn. Mỗi lượt kiểm phím cần gõ đang sáng; lượt `mistakeAt` gõ sai một lần trước: không
 * sang chữ khác, phím đúng vẫn sáng, Tomo đọc lại "Tìm phím" và tên chữ (P2-Q8). Phím nhấp nháy chỉ kéo dài `FEEDBACK_MS` nên
 * kiểm ở `TypingView.test.ts`, không kiểm ở đây (máy chạy chậm dễ lỡ).
 */
export async function typeLesson(page: Page, opts: TypingPlay = {}): Promise<void> {
  const result = page.getByTestId('result');
  const progress = page.getByTestId('game-progress');
  for (let i = 0; i < 40 && !(await result.isVisible()); i++) {
    const letter = (await page.getByTestId('typing-letter').textContent())!.trim().toLowerCase();
    const key = page.getByTestId(`qkey-${letter}`);
    await expect(key).toHaveAttribute('aria-current', 'true');
    const done = await progress.getAttribute('aria-valuenow');
    if (i === opts.mistakeAt) {
      // Phím đã học (bấm được) khác phím cần gõ
      const learned = await page
        .locator('[data-testid^="qkey-"]:enabled')
        .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice('qkey-'.length)));
      const wrong = learned.find((k) => k !== letter)!;
      await page.keyboard.press(`Key${wrong.toUpperCase()}`);
      await expect
        .poll(async () => (await currentSpeech(page)).map((s) => s.text))
        .toEqual([phrases.typingFindKey, letter.toUpperCase()]);
      await expect(key).toHaveAttribute('aria-current', 'true');
      await expect(page.getByTestId('typing-letter')).toHaveText(letter.toUpperCase());
      await expect(progress).toHaveAttribute('aria-valuenow', done!);
    }
    if (i % 2 === 0) await page.keyboard.press(`Key${letter.toUpperCase()}`);
    else await key.click();
    // Chờ sang lượt sau (hoặc hiện kết quả) rồi mới đọc chữ tiếp, không đọc chữ cũ
    await expect(async () => {
      const now = await progress.getAttribute('aria-valuenow').catch(() => null);
      expect((await result.isVisible()) || now !== done).toBe(true);
    }).toPass();
  }
}

/**
 * Hồ sơ mới (Chồi) đã thuộc mọi từ của `en-r1` (thẻ ôn `ivl` = 30, ngưỡng `MASTERED_IVL`), rồi mở màn Ghép Đôi `en-r1-l1`
 * (câu ví dụ thứ hai, engagement Yêu cầu 2.4). `dbName`: kho tiến độ (bản xem trước dùng `tomo-draft-preview`).
 */
export async function openMasteredMatch(page: Page, dbName = 'tomo'): Promise<void> {
  await startNewProfile(page);
  await waitSaved(page, (docs) => docs.length === 1, dbName);
  const r1 = regions.en.find((r) => r.id === 'en-r1')!;
  const ids = [...new Set(r1.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])]))];
  const card = {
    due: '2099-01-01',
    ivl: 30,
    ease: 250,
    lapses: 0,
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedBy: 'e2e',
  };
  await editSavedDocs(
    page,
    (doc) => {
      doc.srs = Object.fromEntries(ids.map((id) => [id, card]));
    },
    dbName,
  );
  await expect(homeHeading(page)).toBeVisible();
  await openIsland(page, 'en');
  await page.getByTestId('level-en-r1-l1').click();
}
