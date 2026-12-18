import { expect, test, type Page } from '@playwright/test';
import { decorFile, phrases, weekDecorItems } from '@study/content';
import {
  currentSpeech,
  editSavedDocs,
  expectNoHorizontalScroll,
  finishWithWrite,
  homeHeading,
  muteSpeech,
  openIsland,
  playListen,
  playMatch,
  savedDocs,
  shot,
  startNewProfile,
  waitSaved,
} from './helpers';

// Đồ của tuần (learning-loop việc 9.2, 11.1, LL-W3, LL-W5): rương tuần tự vào kho cùng lần lưu kết quả màn, có Đèn Pin + đồ
// của tuần; hộp mở rương có "Bày ngay" mở Nhà ở ô của đồ; Nhà hiện đồ của tuần chưa có ở dạng khoá; Hạt không có rương. Dải
// tuần, hộp quà Mầm, rương ngày → rương tuần khi sửa gói đã có ở progress.spec.ts (không lặp lại ở đây). Cuối file: nhiệm vụ
// làm thật (Chồi chơi đủ 4 việc → rương ngày; Mầm ba ngày theo đồng hồ giả → rương tuần).

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
});

// 2026-03-05 là thứ Năm; tuần 2026-03-02 → 2026-03-08
const TODAY = '2026-03-05';
const WEEK = 'week:2026-03-02';
const LEVEL_1 = 'en-r1-l1';
const [firstWeekItem, secondWeekItem] = weekDecorItems() as [
  ReturnType<typeof weekDecorItems>[number],
  ReturnType<typeof weekDecorItems>[number],
];
const slotName = (id: string): string => decorFile.slots.find((s) => s.id === id)!.nameVi;

/** Gói đã lưu: rương ngày của `days` (như đã nhận ở những ngày trước), nhiệm vụ hôm nay xong mọi việc trừ `keep`. */
const seed =
  (days: string[], keep: string[] = []) =>
  (doc: Record<string, unknown>) => {
    const claim = { at: '2026-03-02T03:00:00.000Z', hints: 1 };
    doc.claims = Object.fromEntries(days.map((d) => [`day:${d}`, claim]));
    const mission = (doc.missions as Record<string, { tasks: { id: string }[]; done: string[] }>)[TODAY]!;
    mission.done = mission.tasks.map((t) => t.id).filter((id) => !keep.includes(id));
  };
const claimsOf = (doc: unknown) =>
  (doc as { claims?: Record<string, { hints: number; decor?: string[] }> }).claims ?? {};

/** Hồ sơ mới hôm nay, chờ nhiệm vụ hôm nay xuống máy. */
async function newProfileToday(page: Page, age: 'hat' | 'mam' | 'choi' | 'cay' = 'choi'): Promise<void> {
  await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00`));
  await startNewProfile(page, { age });
  await waitSaved(page, ([doc]) => doc?.missions[TODAY] !== undefined);
}

test('Chồi: chơi xong việc cuối của ngày thứ 4 → rương tuần có đồ của tuần; "Bày ngay" mở Nhà ở ô của đồ, bày được (LL-W5)', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await newProfileToday(page);
  await editSavedDocs(page, seed(['2026-03-02', '2026-03-03', '2026-03-04'], [`level:${LEVEL_1}`]));
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('week-goal')).toHaveText('🎁 3/4');
  await expect(page.getByTestId('chest')).toHaveCount(0);

  // Nhà trước khi có: đồ của tuần hiện khoá, chạm thì Tomo nói cách nhận (LL-W3)
  await page.getByTestId('open-house').click();
  await page.getByTestId(`house-slot-${firstWeekItem.slot}`).click();
  const locked = page.getByTestId(`house-item-${firstWeekItem.id}`);
  await expect(locked).toHaveAttribute('data-state', 'locked');
  await expect(locked).toHaveAccessibleName(`${firstWeekItem.nameVi}, chưa có`);
  await locked.click({ force: true });
  await expect.poll(async () => (await currentSpeech(page)).map((s) => s.text)).toEqual([phrases.houseLockedWeek]);
  await shot(page, info, 'house-week-locked');
  await page.getByTestId('house-back').click();
  await expect(homeHeading(page)).toBeVisible();

  await openIsland(page, 'en');
  await page.getByTestId(`level-${LEVEL_1}`).click();
  await playMatch(page);
  await finishWithWrite(page, 'en');
  // Rương ngày và rương tuần (kèm món đầu danh sách) vào gói cùng lần lưu kết quả
  await waitSaved(page, ([doc]) => claimsOf(doc)[WEEK] !== undefined);
  const [saved] = await savedDocs(page);
  expect(claimsOf(saved)[`day:${TODAY}`]?.hints).toBe(1);
  expect(claimsOf(saved)[WEEK]).toMatchObject({ hints: 3, decor: [firstWeekItem.id] });
  // Đồ của tuần không qua màn nhận đồ sau lượt chơi (LL-W4)
  await page.getByTestId('result').getByRole('button', { name: 'Về đảo' }).click();
  await expect(page.locator('[data-testid^="decor-reward-"]')).toHaveCount(0);
  await page.getByRole('button', { name: '← Bản đồ' }).click();
  await expect(homeHeading(page)).toBeVisible();

  const chest = page.getByTestId('chest');
  await expect(chest).toHaveAttribute('data-chest', 'day');
  await expect(page.getByTestId('chest-place')).toHaveCount(0);
  await page.getByTestId('chest-close').click();
  await expect(chest).toHaveAttribute('data-chest', 'week');
  await expect(page.getByTestId('chest-decor-name')).toHaveText(firstWeekItem.nameVi);
  await expect(page.getByTestId('chest-decor').locator('img')).toHaveCount(1);
  const place = page.getByTestId('chest-place');
  await expect(place).toContainText(phrases.decorRewardPlace);
  expect((await place.boundingBox())!.height).toBeGreaterThanOrEqual(64);
  await expect(chest.getByRole('link')).toHaveCount(0);
  await expect(page.locator('[data-testid^="ad-"]')).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await expect(chest.getByRole('dialog')).toHaveCSS('opacity', '1');
  await shot(page, info, 'home-week-chest-decor');

  await place.click();
  await expect(page.getByRole('heading', { name: phrases.houseName, level: 1 })).toBeVisible();
  const slot = page.getByTestId(`house-slot-${firstWeekItem.slot}`);
  await expect(slot).toHaveAttribute('aria-pressed', 'true');
  const item = page.getByTestId(`house-item-${firstWeekItem.id}`);
  await expect(item).toHaveAttribute('data-state', 'owned');
  await item.click();
  await expect(slot).toHaveAccessibleName(`${slotName(firstWeekItem.slot)}: ${firstWeekItem.nameVi}`);
  await waitSaved(page, ([doc]) => doc?.decor?.room[firstWeekItem.slot] === firstWeekItem.id);
  // Món tuần sau vẫn khoá
  await page.getByTestId(`house-slot-${secondWeekItem.slot}`).click();
  await expect(page.getByTestId(`house-item-${secondWeekItem.id}`)).toHaveAttribute('data-state', 'locked');
  await shot(page, info, 'house-week-placed');

  // Về trang chủ, tải lại: rương tuần đã mở trên máy này (bấm "Bày ngay" cũng tính là đã mở) thì không hiện lại
  await page.getByTestId('house-back').click();
  await expect(page.getByTestId('week-goal')).toHaveText('🎁 Đã mở');
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('mission')).toBeVisible();
  await expect(chest).toHaveCount(0);
});

test('Mầm: rương tuần có đồ: chỉ hình (tên cho trình đọc màn hình), "Bày ngay" và "Cảm ơn Tomo" ≥ 80 px; "Bày ngay" mở Nhà', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await newProfileToday(page, 'mam');
  // Mỗi máy một phần rồi gộp cũng ra gói như vầy: nhiệm vụ hôm nay xong, chưa có rương → thẻ nhiệm vụ nhận khi gắn
  await editSavedDocs(page, seed(['2026-03-02', '2026-03-03']));
  const close = page.getByTestId('chest-close');
  const chest = page.getByTestId('chest');
  await expect(chest).toHaveAttribute('data-chest', 'day');
  await close.click();
  await expect(chest).toHaveAttribute('data-chest', 'week');
  await expect(page.getByTestId('chest-decor-name')).toHaveClass(/sr-only/);
  const place = page.getByTestId('chest-place');
  expect((await place.boundingBox())!.height).toBeGreaterThanOrEqual(80);
  expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(80);
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'home-week-chest-decor-mam');
  await place.click();
  await expect(page.getByTestId(`house-slot-${firstWeekItem.slot}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId(`house-item-${firstWeekItem.id}`)).toHaveAttribute('data-state', 'owned');
  await waitSaved(page, ([doc]) => claimsOf(doc)[WEEK]?.decor?.[0] === firstWeekItem.id);
});

test('Hạt (trang chủ thường khi góc chữ cái còn nháp): nhiệm vụ xong nhưng không rương ngày, không rương tuần, không dải tuần (LL-Q15)', async ({
  page,
}) => {
  await newProfileToday(page, 'hat');
  // Gói còn rương của nhóm cũ, đủ ngày trong tuần và nhiệm vụ hôm nay xong: Hạt vẫn không nhận gì
  await editSavedDocs(page, seed(['2026-03-02', '2026-03-03', '2026-03-04']));
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('mission-finished')).toContainText('Đã xong hôm nay');
  await expect(page.getByTestId('chest')).toHaveCount(0);
  await expect(page.getByTestId('week-strip')).toHaveCount(0);
  await page.waitForTimeout(300);
  const [saved] = await savedDocs(page);
  expect(Object.keys(claimsOf(saved)).sort()).toEqual(['day:2026-03-02', 'day:2026-03-03', 'day:2026-03-04']);
});

// ---------- Nhiệm vụ làm thật (learning-loop việc 11.1) ----------

/** Bảng kết quả → về đảo → về trang chủ. */
async function backHome(page: Page): Promise<void> {
  await page.getByTestId('result').getByRole('button', { name: 'Về đảo' }).click();
  await page.getByRole('button', { name: '← Bản đồ' }).click();
  await expect(homeHeading(page)).toBeVisible();
}

/** Trang chủ: bấm "Chơi" của thẻ nhiệm vụ, chờ đúng trò `game` mở. */
async function playNext(page: Page, game: 'Ghép Đôi' | 'Nghe Chọn'): Promise<void> {
  await page.getByTestId('mission-play').click();
  await expect(page.getByRole('heading', { name: game })).toBeVisible();
}

test('Chồi: làm thật đủ 4 việc (2 màn, Chơi tự do, ôn) → rương ngày vào kho +1, tải lại không hiện lại, dải tuần 1/4', async ({
  page,
}, info) => {
  // Bốn trò chơi trọn (hai màn có Viết Lại Từ, Ghép Đôi, Nghe Chọn 8 đề): dài hơn 30 giây mặc định
  test.setTimeout(150_000);
  // 2026-03-03 (thứ Ba), hồ sơ mới của Chồi: 2 màn đầu đảo Anh / Nhật, Chơi tự do Ghép Đôi đảo Anh, ôn từ của màn 1
  const day = '2026-03-03';
  const ids = ['level:en-r1-l1', 'level:ja-r1-l1', 'free:en-match', `review:${day}`];
  await page.clock.setFixedTime(new Date(`${day}T12:00:00`));
  await startNewProfile(page);
  await waitSaved(page, ([doc]) => doc?.missions[day] !== undefined);
  await page.getByTestId('mission-toggle').click();
  await expect(page.getByTestId('mission').locator('[data-testid^="mission-task-"]')).toHaveCount(4);
  for (const id of ids) await expect(page.getByTestId(`mission-task-${id}`)).toBeVisible();
  await expect(page.getByTestId('week-goal')).toHaveText('🎁 0/4');

  // "Chơi" mở lần lượt việc chưa xong đầu tiên
  await playNext(page, 'Ghép Đôi');
  await playMatch(page);
  await finishWithWrite(page, 'en');
  await backHome(page);
  await playNext(page, 'Ghép Đôi');
  await playMatch(page);
  await finishWithWrite(page, 'ja');
  await backHome(page);
  await playNext(page, 'Ghép Đôi');
  await playMatch(page);
  await expect(page.getByTestId('result')).toBeVisible();
  await backHome(page);
  await expect(page.getByTestId('mission-progress')).toHaveText('3/4');
  // Chưa đủ việc thì chưa có rương
  await expect(page.getByTestId('chest')).toHaveCount(0);
  expect(claimsOf((await savedDocs(page))[0])).toEqual({});

  // Việc cuối: lượt ôn (phần 1 là Nghe Chọn); rương vào gói cùng lần lưu kết quả
  await playNext(page, 'Nghe Chọn');
  await playListen(page, 'en');
  await waitSaved(page, ([doc]) => claimsOf(doc)[`day:${day}`]?.hints === 1);
  await backHome(page);

  const chest = page.getByTestId('chest');
  await expect(chest).toHaveAttribute('data-chest', 'day');
  await expect(page.getByTestId('chest-hints')).toHaveText('🔦 +1 Đèn Pin');
  await expect(chest.getByRole('dialog')).toHaveCSS('opacity', '1');
  await shot(page, info, 'mission-real-chest');
  await page.getByTestId('chest-close').click();
  await expect(chest).toHaveCount(0);
  await expect(page.getByTestId('mission-finished')).toContainText('Đã xong hôm nay');
  await expect(page.getByTestId('week-goal')).toHaveText('🎁 1/4');
  const [saved] = await savedDocs(page);
  expect(saved!.missions[day]!.done.sort()).toEqual([...ids].sort());
  expect(Object.keys(claimsOf(saved))).toEqual([`day:${day}`]);

  // Tải lại: rương đã mở trên máy này không hiện lại; kho Đèn Pin 3 + 1 (không dùng Đèn Pin nào)
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('mission')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(chest).toHaveCount(0);
  await openIsland(page, 'en');
  await page.getByTestId('level-en-r1-l2').click();
  await expect(page.getByRole('button', { name: 'Đèn Pin, còn 4' })).toBeVisible();
});

test('Mầm: ba ngày liền xong nhiệm vụ (đồng hồ sang ngày) → ngày thứ ba có rương ngày rồi rương tuần; nút lớn thành 🎁', async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const days = ['2026-03-02', '2026-03-03', '2026-03-04'] as const;
  const chest = page.getByTestId('chest');
  const strip = page.getByTestId('week-strip');
  /** Nhiệm vụ hôm nay `day` xong mọi việc trừ `keep` (như đã chơi ở ngày đó). */
  const finish =
    (day: string, keep: string[] = []) =>
    (doc: Record<string, unknown>) => {
      const mission = (doc.missions as Record<string, { tasks: { id: string }[]; done: string[] }>)[day]!;
      mission.done = mission.tasks.map((t) => t.id).filter((id) => !keep.includes(id));
    };

  await page.clock.setFixedTime(new Date(`${days[0]}T12:00:00`));
  await startNewProfile(page, { age: 'mam' });
  for (const [i, day] of days.entries()) {
    if (i > 0) {
      // Sang ngày mới: mở lại app, thẻ nhiệm vụ tạo nhiệm vụ của ngày đó
      await page.clock.setFixedTime(new Date(`${day}T12:00:00`));
      await page.reload();
      await expect(homeHeading(page)).toBeVisible();
    }
    await waitSaved(page, ([doc]) => doc?.missions[day] !== undefined);
    await expect(strip).toHaveAccessibleName(`Tuần này đã xong ${i} trên 3 ngày`);
    if (i === days.length - 1) break;
    // Hai ngày đầu: xong nhiệm vụ → thẻ nhiệm vụ nhận rương ngày khi gắn, mở rương, chưa có rương tuần
    await editSavedDocs(page, finish(day));
    await expect(chest).toHaveAttribute('data-chest', 'day');
    await page.getByTestId('chest-close').click();
    await expect(chest).toBeHidden();
    await waitSaved(page, ([doc]) => claimsOf(doc)[`day:${day}`]?.hints === 1);
    expect(claimsOf((await savedDocs(page))[0])[WEEK]).toBeUndefined();
  }

  // Ngày thứ ba: còn việc Chơi tự do (Ghép Đôi đảo Anh); Mầm bấm nút "Chơi" lớn, chơi thật
  const last = days[2];
  await editSavedDocs(page, finish(last, ['free:en-match']));
  await expect(homeHeading(page)).toBeVisible();
  await expect(chest).toHaveCount(0);
  await playNext(page, 'Ghép Đôi');
  await playMatch(page, { pairs: 3 });
  await expect(page.getByTestId('result')).toBeVisible();
  await waitSaved(page, ([doc]) => claimsOf(doc)[`day:${last}`]?.hints === 1 && claimsOf(doc)[WEEK]?.hints === 3);
  await backHome(page);

  await expect(chest).toHaveAttribute('data-chest', 'day');
  await page.getByTestId('chest-close').click();
  await expect(chest).toHaveAttribute('data-chest', 'week');
  await expect(page.getByTestId('chest-hints')).toHaveText('🔦 +3 Đèn Pin');
  await shot(page, info, 'mission-mam-week-chest');
  await page.getByTestId('chest-close').click();
  await expect(chest).toBeHidden();
  await expect(page.getByTestId('mission-finished')).toHaveText('🎁');
  await expect(page.getByTestId('mission-play')).toHaveCount(0);
  await expect(strip.locator('.dot.got')).toHaveCount(3);
  await shot(page, info, 'mission-mam-gift');
  const claims = claimsOf((await savedDocs(page))[0]);
  expect(Object.keys(claims).sort()).toEqual([...days.map((d) => `day:${d}`), WEEK].sort());
});
