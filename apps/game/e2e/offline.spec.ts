import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { SRS_CREDIT, credits, decorFile, playableDeck, subjects, visibleCredits } from '@study/content';
import {
  LEVEL_NEXT,
  STATIC_PAGE,
  editSavedDocs,
  fillProfileForm,
  finishWithWrite,
  goOffline,
  homeHeading,
  type NewProfile,
  openIsland,
  openParentSettings,
  playListen,
  playMatch,
  shot,
  typeLesson,
  waitSaved,
} from './helpers';

/** Tạo hồ sơ khi mất mạng: kho tiến độ (sql.js + .wasm) phải mở được từ bộ nhớ đệm, nếu không app vào thẳng trang chủ. */
async function createProfileOffline(page: Page, profile?: NewProfile): Promise<void> {
  await expect(page.getByTestId('profile-question')).toBeVisible();
  await fillProfileForm(page, profile);
  await page.getByTestId('intro-skip').click();
  await expect(homeHeading(page)).toBeVisible();
}

test.afterEach(async ({ context }) => {
  await context.setOffline(false);
});

test('Chơi được khi mất mạng sau lần mở đầu tiên', async ({ page, context }) => {
  await goOffline(page, context);
  await createProfileOffline(page);

  // Mưa Chữ tải cảnh Phaser theo kiểu lazy: phải có sẵn trong bộ nhớ đệm.
  await openIsland(page, 'ja');
  await page.getByTestId('free-play').click();
  await page.getByTestId('play-rain').click();
  await page.getByTestId('rain-start').click();
  await expect(page.getByTestId('rain-sky').locator('canvas')).toBeVisible();
  await expect(page.getByTestId('rain-drops').locator('li').first()).toBeAttached();

  // Phông (UI-5) nạp được khi mất mạng, kể cả phần chữ có dấu tiếng Việt (bộ `vietnamese`) và kana: `load` trả các
  // phông đã nạp cho đoạn chữ đó, rỗng là không có phông nào khớp.
  const loaded = await page.evaluate(async () => {
    const faces = async (font: string, text: string) =>
      (await document.fonts.load(font, text)).filter((f) => f.status === 'loaded').length;
    return {
      body: await faces('600 16px "Nunito"', 'Tiếng Việt: ắ ằ ẳ ẵ ặ ỗ ữ đ'),
      title: await faces('800 24px "Baloo 2"', 'Quần đảo Tri Thức'),
      ja: await faces('500 16px "M PLUS Rounded 1c"', 'ねこ 水'),
      littleEn: await faces('400 16px "Andika"', 'apple'),
    };
  });
  expect(loaded.body).toBeGreaterThanOrEqual(2);
  expect(loaded.title).toBeGreaterThanOrEqual(2);
  expect(loaded.ja).toBeGreaterThan(0);
  expect(loaded.littleEn).toBeGreaterThan(0);

  // Vẽ Kana mở sau màn 1: chunk của trò và dữ liệu nét (kana-strokes.json) đều tải lazy, phải có sẵn khi mất mạng.
  await page.locator('.back').click();
  await page.getByTestId('level-ja-r1-l1').click();
  await playMatch(page);
  const result = await finishWithWrite(page, 'ja');
  await result.getByTestId('result-next').click();
  await expect(page.getByTestId('kana-board')).toBeVisible();
  await expect(page.getByTestId('kana-char')).not.toBeEmpty();
});

test('Mất mạng: tạo hồ sơ, chơi một màn, tải lại vẫn còn sao và chuỗi ngày', async ({ page, context }) => {
  await goOffline(page, context);
  await createProfileOffline(page);
  await expect(page.getByTestId('streak-current')).toHaveText('0');

  await openIsland(page, 'en');
  await page.getByTestId('level-en-r1-l1').click();
  await playMatch(page);
  const result = await finishWithWrite(page, 'en');
  await expect(result.getByLabel('3 trên 3 sao')).toBeVisible();
  await expect(result.getByTestId('result-next')).toHaveText(LEVEL_NEXT);
  await waitSaved(page, ([doc]) => doc?.levels['en-r1-l1']?.bestStars === 3 && doc.activeDays.length === 1);

  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('streak-current')).toHaveText('1');
  await expect(page.getByTestId('island-stars-en')).toContainText('3 /');
  await openIsland(page, 'en');
  await expect(page.getByTestId('level-en-r1-l1')).toHaveClass(/level-done/);
  await expect(page.getByTestId('level-en-r1-l1').locator('.stars .on')).toHaveCount(3);
  await expect(page.getByTestId('level-en-r1-l2')).not.toHaveClass(/level-locked/);
});

test('Mất mạng: Mầm chơi một bài Luyện Gõ, tải lại vẫn còn sao và bài kế mở (phase-2 việc 7)', async ({
  page,
  context,
}) => {
  await goOffline(page, context);
  await createProfileOffline(page, { age: 'mam' });
  // Màn bài gõ (TypingView) tải theo kiểu lazy: phải có sẵn trong bộ nhớ đệm
  await page.getByTestId('open-typing').click();
  await page.getByTestId('typing-play').click();
  await expect(page.getByTestId('qwerty-keyboard')).toBeVisible();
  await typeLesson(page);
  await expect(page.getByTestId('result').getByLabel('3 trên 3 sao')).toBeVisible();
  await waitSaved(page, ([doc]) => doc?.levels['typing-l1']?.bestStars === 3);

  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await page.getByTestId('open-typing').click();
  await expect(page.getByTestId('typing-lesson-typing-l1')).toHaveAttribute('data-state', 'done');
  await expect(page.getByTestId('typing-lesson-typing-l2')).toHaveAttribute('data-state', 'open');
});

test('Mất mạng: Nhà của Tomo mở được, hình mọi món đồ của vùng đang chơi có sẵn (phase-2 việc 19.5)', async ({
  page,
  context,
}, info) => {
  await goOffline(page, context);
  await createProfileOffline(page);
  await page.getByTestId('open-house').click();
  await expect(page.getByRole('heading', { name: 'Nhà của Tomo', level: 1 })).toBeVisible();
  // Hình đồ là SVG Twemoji trong precache: thiếu file thì EmojiIcon hiện emoji của máy (span), không phải <img>
  for (const slot of decorFile.slots) {
    await page.getByTestId(`house-slot-${slot.id}`).click();
    const items = page.getByTestId('house-tray').locator('[data-testid^="house-item-"]');
    const count = await items.count();
    expect(count).toBeGreaterThan(0);
    // Đếm món có hình đã tải xong: hình lỗi bị thay bằng span nên chỉ đếm <img> còn lại là không đủ
    await expect
      .poll(() =>
        items.evaluateAll(
          (els) =>
            els.filter((e) => {
              const img = e.querySelector<HTMLImageElement>('img.emoji-svg');
              return !!img && img.complete && img.naturalWidth > 0;
            }).length,
        ),
      )
      .toBe(count);
  }
  await shot(page, info, 'house-offline');
});

test('Mất mạng: màn Nguồn dữ liệu vẫn đọc được, tìm được người viết câu Tatoeba đang dùng (CS-Q17)', async ({
  page,
  context,
}, info) => {
  await goOffline(page, context);
  await createProfileOffline(page);
  await page.getByTestId('open-settings').click();
  await openParentSettings(page);
  await page.getByTestId('open-credits').click();
  const shown = visibleCredits(
    credits,
    subjects.flatMap((s) => playableDeck(s).items),
  );
  for (const s of shown.sources) await expect(page.getByTestId(`credit-${s.name}`)).toContainText(s.title);
  // Ghi chú bản quyền SM-2 của lịch ôn (learning-loop LL-Q1, SR-Q1)
  await expect(page.getByTestId(`credit-${SRS_CREDIT.name}`)).toContainText('SuperMemo World');
  const first = shown.tatoeba[0];
  if (first) {
    await page.getByTestId('credits-search').fill(first.author);
    await expect(page.getByTestId(`tatoeba-${first.id}`)).toContainText(first.author);
  } else {
    // Câu Tatoeba hiện chỉ thuộc thẻ của vùng draft: chưa ghi công trên màn (hiện khi vùng được duyệt).
    await expect(page.getByTestId('credits-tatoeba')).toHaveCount(0);
  }
  await shot(page, info, 'credits-offline');
});

test('Mất mạng: âm thanh hiệu ứng (UI-10) có sẵn và giải mã được, có ghi công, công tắc trong Cài đặt giữ sau tải lại', async ({
  page,
  context,
}, info) => {
  await goOffline(page, context);
  await createProfileOffline(page);
  // Mọi file trong public/sfx phải trả lời được từ precache; .ogg (định dạng phát trước trên Chromium) giải mã được
  const files = readdirSync(join(process.cwd(), 'public', 'sfx'));
  expect(files.length).toBeGreaterThan(0);
  const results = await page.evaluate(async (names) => {
    const ctx = new OfflineAudioContext(1, 44100, 44100);
    return Promise.all(
      names.map(async (name) => {
        const res = await fetch(`/sfx/${name}`);
        if (!res.ok) return `${name}: ${res.status}`;
        if (!name.endsWith('.ogg')) return 'ok';
        const buf = await ctx.decodeAudioData(await res.arrayBuffer());
        return buf.duration > 0 ? 'ok' : `${name}: rỗng`;
      }),
    );
  }, files);
  expect(results).toEqual(files.map(() => 'ok'));

  await page.getByTestId('open-settings').click();
  const toggle = page.getByTestId('settings-sfx');
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await shot(page, info, 'settings-sfx');
  await openParentSettings(page);
  await page.getByTestId('open-credits').click();
  await expect(page.getByTestId('credit-kenney-interface-sounds')).toContainText('Kenney');
  await expect(page.getByTestId('license-kenney-interface-sounds')).toHaveText('CC0 1.0');
  await waitSaved(page, ([doc]) => doc?.settings.soundEffects === false);
  await page.reload();
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('settings-sfx')).not.toBeChecked();
});

test('Mất mạng: thẻ ôn đến hạn hôm sau ôn được, tải lại vẫn giữ lịch ôn (review-srs)', async ({ page, context }) => {
  // Chơi trọn hai trò (Ghép Đôi, Nghe Chọn 8 đề) và tải lại ba lần: dài hơn mức 30 giây mặc định khi chạy cả bộ
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date('2026-03-02T12:00:00'));
  await goOffline(page, context);
  await createProfileOffline(page);
  await openIsland(page, 'en');
  await page.getByTestId('free-play').click();
  await page.getByTestId('play-match').click();
  await playMatch(page);
  await expect(page.getByTestId('result')).toBeVisible();
  await waitSaved(page, ([doc]) => Object.keys(doc?.srs ?? {}).length === 4);

  await page.clock.setFixedTime(new Date('2026-03-03T12:00:00'));
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await openIsland(page, 'en');
  await page.getByTestId('island-review').click();
  await playListen(page, 'en');
  await expect(page.getByTestId('result').getByTestId('result-next')).toHaveText('Tiếp: Mưa Chữ');
  // Lịch thích ứng (learning-loop §2.1): đúng đúng hạn thẻ 1 ngày → 2 ngày
  await waitSaved(page, ([doc]) =>
    Object.values(doc?.srs ?? {}).every((c) => c.ivl === 2 && c.ease === 255 && c.due === '2026-03-05'),
  );

  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await openIsland(page, 'en');
  await expect(page.getByTestId('island-review')).toHaveAttribute('data-state', 'none');
});

test('Mất mạng: rương ngày và rương tuần nhận được, mở được, đồ của tuần có hình (learning-loop 11.2)', async ({
  page,
  context,
}) => {
  // 2026-03-05 là thứ Năm: đã có rương ngày thứ Hai, thứ Ba, thứ Tư; nhiệm vụ hôm nay xong (vd. nhờ gộp lúc còn mạng)
  await page.clock.setFixedTime(new Date('2026-03-05T12:00:00'));
  await goOffline(page, context);
  await createProfileOffline(page);
  await waitSaved(page, ([doc]) => doc?.missions['2026-03-05'] !== undefined);
  await editSavedDocs(
    page,
    (doc) => {
      const claim = { at: '2026-03-02T03:00:00.000Z', hints: 1 };
      doc.claims = { 'day:2026-03-02': claim, 'day:2026-03-03': claim, 'day:2026-03-04': claim };
      const mission = (doc.missions as Record<string, { tasks: { id: string }[]; done: string[] }>)['2026-03-05']!;
      mission.done = mission.tasks.map((t) => t.id);
    },
    'tomo',
    STATIC_PAGE,
  );
  const chest = page.getByTestId('chest');
  await expect(chest).toHaveAttribute('data-chest', 'day');
  await page.getByTestId('chest-close').click();
  await expect(chest).toHaveAttribute('data-chest', 'week');
  // Hình đồ của tuần là SVG đóng gói, có trong precache
  const img = page.getByTestId('chest-decor').locator('img');
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  await page.getByTestId('chest-close').click();
  await expect(chest).toHaveCount(0);
  await waitSaved(page, ([doc]) => {
    const claims = (doc as unknown as { claims?: Record<string, { hints: number }> }).claims ?? {};
    return claims['day:2026-03-05']?.hints === 1 && claims['week:2026-03-02']?.hints === 3;
  });
  await expect(page.getByTestId('week-goal')).toHaveText('🎁 Đã mở');
});

test('Mất mạng: chơi xong việc cuối thì rương ngày vào kho cùng lần lưu kết quả, tải lại không hiện lại, kho +1 (learning-loop 11.2)', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date('2026-03-03T12:00:00'));
  await goOffline(page, context);
  await createProfileOffline(page);
  await waitSaved(page, ([doc]) => doc?.missions['2026-03-03'] !== undefined);
  // Còn đúng một việc: màn 1 đảo Anh
  await editSavedDocs(
    page,
    (doc) => {
      const mission = (doc.missions as Record<string, { tasks: { id: string }[]; done: string[] }>)['2026-03-03']!;
      mission.done = mission.tasks.map((t) => t.id).filter((id) => id !== 'level:en-r1-l1');
    },
    'tomo',
    STATIC_PAGE,
  );
  await expect(homeHeading(page)).toBeVisible();
  const chest = page.getByTestId('chest');
  await expect(chest).toHaveCount(0);
  await openIsland(page, 'en');
  await page.getByTestId('level-en-r1-l1').click();
  await playMatch(page);
  const result = await finishWithWrite(page, 'en');
  await waitSaved(page, ([doc]) => {
    const claims = (doc as unknown as { claims?: Record<string, { hints: number }> } | undefined)?.claims ?? {};
    return claims['day:2026-03-03']?.hints === 1;
  });
  await result.getByRole('button', { name: 'Về đảo' }).click();
  await page.getByRole('button', { name: '← Bản đồ' }).click();
  await expect(chest).toHaveAttribute('data-chest', 'day');
  await expect(page.getByTestId('chest-hints')).toHaveText('🔦 +1 Đèn Pin');
  await page.getByTestId('chest-close').click();
  await expect(chest).toHaveCount(0);

  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('mission')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(chest).toHaveCount(0);
  await openIsland(page, 'en');
  await page.getByTestId('level-en-r1-l2').click();
  await expect(page.getByRole('button', { name: 'Đèn Pin, còn 4' })).toBeVisible();
});
