import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { alphabet, decks, findLetterStrokes, loadLetterStrokes, type AlphabetLetter } from '@study/content';
import {
  LEVEL_NEXT,
  abcHeading,
  currentSpeech,
  drawStroke,
  expectNoHorizontalScroll,
  fillProfileForm,
  goOffline,
  heardItem,
  homeHeading,
  muteSpeech,
  openIsland,
  openParentSettings,
  passParentGate,
  playMatch,
  savedDocs,
  shot,
  startHatProfile,
  startNewProfile,
  waitSaved,
  type Point,
} from './helpers';

// Góc chữ cái của nhóm Hạt và ba trò chữ cái (spec alphabet, việc 7). File chữ cái còn `draft` tới khi chủ sản phẩm duyệt
// (việc 9), nên spec này chạy trên bản xem trước bản nháp (playwright.config.ts, cổng 4176, kho `tomo-draft-preview`). Duyệt
// xong (status `reviewed`) thì chuyển spec về bản thường.

const PREVIEW_DB = 'tomo-draft-preview';
const [ABC1, ABC2, ABC3, ABC4] = alphabet.levels;

const noAds = (page: Page) => expect(page.locator('[data-testid^="ad-"]')).toHaveCount(0);
const result = (page: Page) => page.getByTestId('result');

/** Chữ hoa → chữ cái trong file. */
const letterOf = (upper: string): AlphabetLetter => alphabet.letters.find((l) => l.upper === upper)!;

/**
 * Tô Chữ: tô mọi hình của màn (mỗi chữ hoa rồi thường). Nét đầu của hình đầu vẽ thật (chuột trên máy tính, chạm trên điện
 * thoại) khi `drawFirst`; các nét khác dùng nút ẩn "Tô giúp nét" (bàn phím), không phụ thuộc toạ độ.
 */
async function playTrace(page: Page, letters: readonly string[], opts: { touch: boolean; drawFirst: boolean }) {
  const all = await loadLetterStrokes();
  const board = page.getByTestId('trace-board');
  await expect(page.locator('.trace')).toHaveAttribute('data-ready', 'true');
  let first = opts.drawFirst;
  for (const upper of letters) {
    const l = letterOf(upper);
    for (const char of [l.upper, l.lower]) {
      const strokes = findLetterStrokes(all, char)!.strokes as Point[][];
      for (const [s, stroke] of strokes.entries()) {
        await expect(board).toHaveAttribute('aria-label', `Bảng tô chữ ${char}, nét ${s + 1} trên ${strokes.length}`);
        if (first) {
          await board.scrollIntoViewIfNeeded();
          await drawStroke(page, stroke, opts.touch, 'trace-board');
          first = false;
        } else {
          await page.getByTestId('trace-auto-stroke').press('Enter');
        }
      }
    }
    // Xong chữ thường: hiện hình từ ví dụ
    await expect(page.getByTestId('trace-word')).toContainText(l.word.term);
  }
}

/** Số lượt của trò đang chơi, đọc từ thanh tiến độ ("1/4"). */
async function roundsOf(page: Page): Promise<number> {
  const bar = page.getByRole('progressbar');
  await expect(bar).toHaveAttribute('aria-valuenow', '1');
  return Number(await bar.getAttribute('aria-valuemax'));
}

const optionIds = async (page: Page, mode: 'find' | 'picture') =>
  page
    .locator(`[data-testid^="${mode}-option-"]:enabled`)
    .evaluateAll((els, p) => els.map((e) => e.getAttribute('data-testid')!.slice(p.length)), `${mode}-option-`);

/** Chữ Tomo vừa đọc trong lời mời "Find B!" (đoạn tiếng Anh chỉ một chữ hoa), trong số các lựa chọn. */
async function heardLetter(page: Page, options: readonly string[]): Promise<string> {
  let found: string | undefined;
  await expect
    .poll(async () => {
      const said = (await currentSpeech(page)).filter((s) => s.lang === 'en').map((s) => s.text);
      found = said.includes('Find') ? options.find((o) => said.includes(o)) : undefined;
      return found;
    })
    .toBeTruthy();
  return found!;
}

/**
 * Tìm Chữ / Chữ và Hình: chơi hết lượt. Đáp án lấy từ lời Tomo (Tìm Chữ) hoặc chữ to trên màn (Chữ và Hình); `mistake`:
 * chạm một chữ sai trước ở lượt đầu (chữ đó bị khoá, chưa sang lượt sau).
 */
async function playChoice(page: Page, mode: 'find' | 'picture', mistake = false): Promise<void> {
  const rounds = await roundsOf(page);
  for (let round = 1; round <= rounds; round++) {
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(round));
    const options = await optionIds(page, mode);
    const answer =
      mode === 'find'
        ? await heardLetter(page, options)
        : ((await page.getByTestId('picture-letter').textContent()) ?? '').trim()[0]!;
    if (mistake && round === 1) {
      const wrong = options.find((o) => o !== answer)!;
      await page.getByTestId(`${mode}-option-${wrong}`).click();
      await expect(page.getByTestId(`${mode}-option-${wrong}`)).toBeDisabled();
      await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    }
    await page.getByTestId(`${mode}-option-${answer}`).click();
  }
  await expect(result(page)).toBeVisible();
}

/** Như `playChoice` nhưng không cần nghe hay nhìn đáp án: chạm lần lượt các chữ còn mở tới khi sang lượt (khi mất mạng). */
async function playChoiceBlind(page: Page, mode: 'find' | 'picture'): Promise<void> {
  const rounds = await roundsOf(page);
  for (let round = 1; round <= rounds; round++) {
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(round));
    for (const id of await optionIds(page, mode)) {
      const option = page.getByTestId(`${mode}-option-${id}`);
      await option.click();
      // Đúng thì mọi ô khoá tới khi sang lượt; sai thì chỉ ô đó khoá
      if (await page.locator(`[data-testid^="${mode}-option-"].right`).count()) break;
    }
    if (round < rounds) await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(round + 1));
  }
  await expect(result(page)).toBeVisible();
}

const hasTouch = (info: TestInfo) => !!info.project.use.hasTouch;

/** Viết Lại Từ của trẻ nhỏ: ô gõ chỉ nhận bàn phím ảo của trò, chạm từng chữ của từ Tomo vừa đọc. */
async function playWriteKeyboard(page: Page): Promise<void> {
  const progress = page.getByText(/^1\/\d+$/);
  await expect(progress).toBeVisible();
  const rounds = Number((await progress.textContent())!.split('/')[1]);
  const keys = page.getByRole('group', { name: 'Bàn phím' });
  for (let round = 1; round <= rounds; round++) {
    await expect(page.getByText(`${round}/${rounds}`, { exact: true })).toBeVisible();
    const item = await heardItem(page, 'en', decks.en.items);
    for (const c of item.term) await keys.getByRole('button', { name: c, exact: true }).click();
    await page.getByTestId('write-check').click();
    await expect(page.getByTestId('write-done')).toContainText(item.term);
    await page.getByTestId('write-next').click();
  }
}

test.describe('có mạng', () => {
  test.use({ serviceWorkers: 'block' });

  test.beforeEach(async ({ page }) => {
    await muteSpeech(page);
    // Bản kê âm thanh trống: mọi câu đọc đi qua giọng giả, test biết Tomo đọc chữ nào
    await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
  });

  test('Hạt: góc chữ cái → Tô Chữ → Tìm Chữ → Chữ và Hình → Màn tiếp; không quảng cáo; đổi nhóm qua cổng', async ({
    page,
  }, info) => {
    test.setTimeout(120_000);
    await startHatProfile(page, { nickname: 'Bin' });
    await expect(homeHeading(page)).toHaveCount(0);
    await expect(page.getByTestId('island-en')).toHaveCount(0);
    await expect(page.locator('[data-testid^="abc-letter-"]')).toHaveCount(26);
    await expect(page.getByTestId('abc-letter-A')).toHaveAttribute('data-learned', 'false');
    await noAds(page);
    await expectNoHorizontalScroll(page);
    await shot(page, info, 'abc-home');

    // Chạm một chữ: Tomo đọc "B … ball" kèm nghĩa
    await page.getByTestId('abc-letter-B').click();
    await expect
      .poll(async () => (await currentSpeech(page)).map((s) => s.text))
      .toEqual(['B', letterOf('B').word.term, letterOf('B').word.meaningVi]);

    // Tô Chữ (màn 1): nét đầu vẽ thật, còn lại tô giúp
    await page.getByTestId('abc-play').click();
    await expect(page.getByRole('heading', { name: 'Tô Chữ' })).toBeVisible();
    await noAds(page);
    await expectNoHorizontalScroll(page);
    await shot(page, info, 'abc-trace');
    await playTrace(page, ABC1!.letters!, { touch: hasTouch(info), drawFirst: true });
    await expect(result(page).getByLabel('3 trên 3 sao')).toBeVisible();
    await expect(result(page).getByTestId('result-next')).toHaveText(LEVEL_NEXT);
    await noAds(page);
    await shot(page, info, 'abc-trace-result');

    // Tìm Chữ (màn 2): sai một lần rồi đúng
    await result(page).getByTestId('result-next').click();
    await expect(page.getByRole('heading', { name: 'Tìm Chữ' })).toBeVisible();
    await shot(page, info, 'abc-find');
    await playChoice(page, 'find', true);
    await expect(result(page).getByLabel(/[1-2] trên 3 sao/)).toBeVisible();
    await noAds(page);

    // Chữ và Hình (màn 3)
    await result(page).getByTestId('result-next').click();
    await expect(page.getByRole('heading', { name: 'Chữ và Hình' })).toBeVisible();
    await expect(page.getByTestId('picture-letter')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await shot(page, info, 'abc-picture');
    await playChoice(page, 'picture');
    await expect(result(page).getByLabel('3 trên 3 sao')).toBeVisible();
    await noAds(page);
    await waitSaved(
      page,
      ([doc]) => [ABC1, ABC2, ABC3].every((l) => (doc?.levels[l!.id]?.bestStars ?? 0) > 0),
      PREVIEW_DB,
    );

    // "Màn tiếp" mở màn chữ cái kế tiếp (Tô Chữ chữ C)
    await result(page).getByTestId('result-next').click();
    await expect(page.getByRole('heading', { name: 'Tô Chữ' })).toBeVisible();
    await expect(page.getByTestId('trace-char')).toHaveText(ABC4!.letters![0]!);

    // Về góc chữ cái: A, B đã học sáng màu
    await page.getByTestId('game-back').click();
    await expect(abcHeading(page)).toBeVisible();
    await expect(page.getByTestId('abc-letter-A')).toHaveAttribute('data-learned', 'true');
    await expect(page.getByTestId('abc-letter-B')).toHaveAttribute('data-learned', 'true');
    await expect(page.getByTestId('abc-letter-C')).toHaveAttribute('data-learned', 'false');
    await shot(page, info, 'abc-home-learned');

    // Cài đặt của Hạt mở thẳng lớp bé (UI-8, thay AB-Q13 (a)); nhóm tuổi ở phần của bố mẹ (giữ nút + cổng), đổi sang Mầm
    // cũng qua cổng, xong thì về trang chủ thường
    await page.getByTestId('open-settings').click();
    await expect(page.getByRole('heading', { name: /Cài đặt/ })).toBeVisible();
    await noAds(page);
    await openParentSettings(page);
    await expect(page.getByTestId('age-hat')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('age-mam').click();
    await passParentGate(page);
    await expect(page.getByTestId('age-mam')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: '← Xong' }).click();
    await expect(homeHeading(page)).toBeVisible();
    await expect(abcHeading(page)).toHaveCount(0);
  });

  test('Mầm có tiến độ vùng 1: bản có màn chữ cái không làm mất sao, màn từ vẫn mở như cũ', async ({ page }) => {
    await startNewProfile(page, { age: 'mam' });
    await openIsland(page, 'en');
    await page.getByTestId('level-en-r1-l1').click();
    await playMatch(page, { pairs: 3 });
    await result(page).getByTestId('result-next').click();
    await playWriteKeyboard(page);
    await expect(result(page).getByLabel('3 trên 3 sao')).toBeVisible();
    await waitSaved(page, ([doc]) => doc?.levels['en-r1-l1']?.bestStars === 3, PREVIEW_DB);

    await page.reload();
    await expect(homeHeading(page)).toBeVisible();
    // Trang chủ Mầm (UI-7) chỉ hiện số sao đã lấy, tổng nằm trong tên đảo cho trình đọc màn hình
    await expect(page.getByTestId('island-stars-en')).toHaveText('★ 3');
    await openIsland(page, 'en');
    await expect(page.getByTestId('level-en-r1-l1')).toHaveClass(/level-done/);
    await expect(page.getByTestId('level-en-r1-l1').locator('.stars .on')).toHaveCount(3);
    await expect(page.getByTestId('level-en-r1-l2')).toHaveClass(/next/);
    const [doc] = await savedDocs(page, PREVIEW_DB);
    expect(Object.keys(doc!.levels)).toEqual(['en-r1-l1']);
  });

  test('Mầm: nhóm "ABC" trước Bến Cảng ABC (AB-Q9 (a)); chưa chơi màn từ thì "bạn ở đây" là màn chữ cái, sao tính vào đảo', async ({
    page,
  }, info) => {
    test.setTimeout(120_000);
    await startNewProfile(page, { age: 'mam' });
    await openIsland(page, 'en');
    const regions = page.locator('.region');
    await expect(regions.nth(0)).toHaveAttribute('data-testid', 'region-abc');
    await expect(regions.nth(1)).toHaveAttribute('data-testid', 'region-en-r1');
    await expect(page.getByTestId(`level-${ABC1!.id}`)).toHaveClass(/next/);
    // Không bắt buộc: màn từ đầu vẫn mở
    await expect(page.getByTestId('level-en-r1-l1')).toHaveClass(/level-open/);
    await expectNoHorizontalScroll(page);
    await shot(page, info, 'mam-abc-map');

    await page.getByTestId(`level-${ABC1!.id}`).click();
    await expect(page.getByRole('heading', { name: 'Tô Chữ' })).toBeVisible();
    await playTrace(page, ABC1!.letters!, { touch: hasTouch(info), drawFirst: false });
    await expect(result(page).getByLabel('3 trên 3 sao')).toBeVisible();
    await noAds(page);
    await waitSaved(page, ([doc]) => doc?.levels[ABC1!.id]?.bestStars === 3, PREVIEW_DB);

    await page.reload();
    await expect(homeHeading(page)).toBeVisible();
    await expect(page.getByTestId('island-stars-en')).toHaveText('★ 3');
    await openIsland(page, 'en');
    await expect(page.getByTestId(`level-${ABC1!.id}`)).toHaveClass(/level-done/);
    await expect(page.getByTestId(`level-${ABC2!.id}`)).toHaveClass(/next/);
  });
});

test.describe('mất mạng', () => {
  test.afterEach(async ({ context }) => {
    await context.setOffline(false);
  });

  // Nằm ở đây thay vì offline.spec.ts: góc chữ cái chỉ có ở bản xem trước tới khi file chữ cái được duyệt (việc 9).
  test('Hạt mất mạng: chơi đủ ba trò chữ cái, tải lại vẫn giữ sao và chữ đã học', async ({ page, context }, info) => {
    test.setTimeout(150_000);
    await goOffline(page, context);
    await expect(page.getByTestId('profile-question')).toBeVisible();
    await fillProfileForm(page, { age: 'hat' });
    await page.getByTestId('intro-skip').click();
    await expect(abcHeading(page)).toBeVisible();

    // Tô Chữ tải dữ liệu nét (letter-strokes.json) theo kiểu lazy: phải có sẵn trong bộ nhớ đệm
    await page.getByTestId('abc-play').click();
    await playTrace(page, ABC1!.letters!, { touch: hasTouch(info), drawFirst: false });
    await result(page).getByTestId('result-next').click();
    await expect(page.getByRole('heading', { name: 'Tìm Chữ' })).toBeVisible();
    await playChoiceBlind(page, 'find');
    await result(page).getByTestId('result-next').click();
    await expect(page.getByRole('heading', { name: 'Chữ và Hình' })).toBeVisible();
    await playChoiceBlind(page, 'picture');
    await waitSaved(
      page,
      ([doc]) => [ABC1, ABC2, ABC3].every((l) => (doc?.levels[l!.id]?.bestStars ?? 0) > 0),
      PREVIEW_DB,
    );

    await page.reload();
    await expect(abcHeading(page)).toBeVisible();
    await expect(page.getByTestId('abc-letter-A')).toHaveAttribute('data-learned', 'true');
    await expect(page.getByTestId('abc-letter-B')).toHaveAttribute('data-learned', 'true');
    // "Chơi" mở màn chữ cái tiếp theo (Tô Chữ chữ C)
    await page.getByTestId('abc-play').click();
    await expect(page.getByTestId('trace-char')).toHaveText(ABC4!.letters![0]!);
  });
});
