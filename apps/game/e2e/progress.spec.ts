import { expect, test, type Page } from '@playwright/test';
import { phrases } from '@study/content';
import {
  LEVEL_NEXT,
  editSavedDocs,
  expectNoHorizontalScroll,
  fillProfileForm,
  finishWithWrite,
  hintsUsedOf,
  homeHeading,
  muteSpeech,
  openIsland,
  playMatch,
  shot,
  startNewProfile,
  waitSaved,
} from './helpers';

// Tiến độ theo hồ sơ (spec mvp-progress): hồ sơ, bản đồ màn, sao, Đèn Pin, nhiệm vụ, chuỗi ngày, Chơi tự do.

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await muteSpeech(page);
  await page.route('**/audio/manifest.json', (route) => route.fulfill({ json: { voices: [], clips: {} } }));
});

const LEVEL_1 = 'en-r1-l1';
const LEVEL_2 = 'en-r1-l2';

/** Bản đồ đảo Anh đang mở: chơi màn 1 (Ghép Đôi rồi Viết Lại Từ) được 3 sao, bảng kết quả còn mở. */
async function playLevel1(page: Page): Promise<void> {
  await page.getByTestId(`level-${LEVEL_1}`).click();
  await playMatch(page);
  const result = await finishWithWrite(page, 'en');
  await expect(result.getByLabel('3 trên 3 sao')).toBeVisible();
}

/** Bảng kết quả → về đảo → về trang chủ. */
async function backHome(page: Page): Promise<void> {
  await page.getByTestId('result').getByRole('button', { name: 'Về đảo' }).click();
  await page.getByRole('button', { name: '← Bản đồ' }).click();
  await expect(homeHeading(page)).toBeVisible();
}

const hintButton = (page: Page, left: number) => page.getByRole('button', { name: `Đèn Pin, còn ${left}` });

test('Màn 1 được sao thì màn 2 mở và "Màn tiếp" chạy; tải lại vẫn còn sao, màn đã mở và Đèn Pin', async ({
  page,
}, info) => {
  await page.goto('/');
  await expect(page.getByTestId('profile-question')).toBeVisible();
  await shot(page, info, 'profile-form');
  await fillProfileForm(page, { nickname: 'An' });
  await page.getByTestId('intro-skip').click();
  await expect(homeHeading(page)).toBeVisible();

  await openIsland(page, 'en');
  await expect(page.getByTestId(`level-${LEVEL_1}`)).toHaveClass(/next/);
  await expect(page.getByTestId(`level-${LEVEL_2}`)).toHaveClass(/level-locked/);
  await shot(page, info, 'map');

  await playLevel1(page);
  const next = page.getByTestId('result').getByTestId('result-next');
  await expect(next).toHaveText(LEVEL_NEXT);
  await next.click();
  await expect(page.getByRole('heading', { name: 'Nghe Chọn' })).toBeVisible();

  // Về bản đồ: màn 1 xong 3 sao, màn 2 đã mở.
  await page.getByRole('button', { name: '← Đảo' }).click();
  await expect(page.getByTestId(`level-${LEVEL_1}`)).toHaveClass(/level-done/);
  await expect(page.getByTestId(`level-${LEVEL_1}`).locator('.stars .on')).toHaveCount(3);
  await expect(page.getByTestId(`level-${LEVEL_2}`)).toHaveClass(/level-open/);
  await shot(page, info, 'map-level-done');

  // Dùng một Đèn Pin (Chơi tự do không ghi sao cho màn nào).
  await page.getByTestId('free-play').click();
  await page.getByTestId('play-match').click();
  await expect(hintButton(page, 3)).toBeVisible();
  await playMatch(page, { hint: true }); // kiểm nút Đèn Pin từ 3 xuống 2
  await waitSaved(page, ([doc]) => doc?.levels[LEVEL_1]?.bestStars === 3 && hintsUsedOf(doc) === 1);

  await page.reload();
  // Một hồ sơ, đã xem cảnh mở đầu: vào thẳng trang chủ.
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('island-stars-en')).toContainText('3 /');
  await openIsland(page, 'en');
  await expect(page.getByTestId(`level-${LEVEL_1}`).locator('.stars .on')).toHaveCount(3);
  await expect(page.getByTestId(`level-${LEVEL_2}`)).toHaveClass(/level-open/);
  await page.getByTestId('free-play').click();
  await page.getByTestId('play-match').click();
  await expect(hintButton(page, 2)).toBeVisible();
});

test('Hai hồ sơ có tiến độ riêng', async ({ page }, info) => {
  await startNewProfile(page, { nickname: 'An' });
  await openIsland(page, 'en');
  await playLevel1(page);
  await backHome(page);
  await expect(page.getByTestId('island-stars-en')).toContainText('3 /');

  // Thêm hồ sơ thứ hai từ màn chọn hồ sơ.
  await page.getByTestId('switch-profile').click();
  await page.getByTestId('profile-add').click();
  await fillProfileForm(page, { age: 'cay', avatar: 'dog', nickname: 'Bi' });
  await page.getByTestId('intro-skip').click();
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('switch-profile')).toContainText('Bi');
  await expect(page.getByTestId('island-stars-en')).toContainText('0 /');
  await expect(page.getByTestId('streak-current')).toHaveText('0');
  await openIsland(page, 'en');
  await expect(page.getByTestId(`level-${LEVEL_1}`)).not.toHaveClass(/level-done/);
  await expect(page.getByTestId(`level-${LEVEL_2}`)).toHaveClass(/level-locked/);
  await page.getByRole('button', { name: '← Bản đồ' }).click();

  // Quay lại hồ sơ đầu: tiến độ còn nguyên.
  await page.getByTestId('switch-profile').click();
  await expect(page.locator('[data-testid^="profile-"][aria-label]')).toHaveCount(2);
  await shot(page, info, 'profile-picker');
  await page.getByRole('button', { name: /^An,/ }).click();
  await expect(page.getByTestId('switch-profile')).toContainText('An');
  await expect(page.getByTestId('island-stars-en')).toContainText('3 /');
  await expect(page.getByTestId('streak-current')).toHaveText('1');
});

test('Nhiệm vụ hôm nay: chơi xong một màn thì việc đó xong, chuỗi ngày lên 1', async ({ page }, info) => {
  await startNewProfile(page);
  const mission = page.getByTestId('mission');
  await expect(mission).toBeVisible();
  // 2 màn cần chơi + 1 việc đổi món + 1 lượt ôn tập (CC-13, learning-loop LL-Q7); hồ sơ mới: màn 1 của đảo Anh đứng đầu.
  await expect(mission.locator('[data-testid^="mission-task-"]')).toHaveCount(4);
  const task = page.getByTestId(`mission-task-level:${LEVEL_1}`);
  await expect(task).not.toHaveClass(/done/);
  await expect(page.getByTestId('streak-current')).toHaveText('0');
  await shot(page, info, 'home-mission');

  await page.getByTestId('mission-play').click();
  await expect(page.getByRole('heading', { name: 'Ghép Đôi' })).toBeVisible();
  await playMatch(page);
  await expect((await finishWithWrite(page, 'en')).getByLabel('3 trên 3 sao')).toBeVisible();
  await backHome(page);

  await expect(task).toHaveClass(/done/);
  await expect(mission.locator('[data-testid^="mission-task-"].done')).toHaveCount(1);
  await expect(page.getByTestId('streak-current')).toHaveText('1');
  await shot(page, info, 'home-mission-streak');
});

test('Nhiệm vụ đa dạng (learning-loop §4): việc đổi món xoay theo ngày, Chơi tự do / Luyện gõ có nhãn riêng', async ({
  page,
}, info) => {
  // 2026-03-03: ngày "Ba sao" (hồ sơ mới chưa có màn thiếu sao) → "Chơi tự do"; 2026-03-05: ngày "Luyện gõ"
  await page.clock.setFixedTime(new Date('2026-03-03T12:00:00'));
  await startNewProfile(page);
  const mission = page.getByTestId('mission');
  await page.getByTestId('mission-toggle').click();
  await expect(mission.locator('[data-testid^="mission-task-"]')).toHaveCount(4);
  await expect(page.getByTestId('mission-task-free:en-match')).toContainText('Chơi tự do · Ghép Đôi');
  await shot(page, info, 'home-mission-free');

  // Hồ sơ và nhiệm vụ đã xuống máy rồi mới tải lại (không thì mở lại thành tạo hồ sơ)
  await waitSaved(page, ([doc]) => doc?.missions['2026-03-03'] !== undefined);
  await page.clock.setFixedTime(new Date('2026-03-05T12:00:00'));
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await page.getByTestId('mission-toggle').click();
  await expect(page.getByTestId('mission-task-typing:typing-l1')).toContainText('Luyện gõ · Bài 1');
  await shot(page, info, 'home-mission-typing');
});

/** Đánh dấu xong mọi việc của nhiệm vụ `day`, trừ `keep` (sửa gói đã lưu). */
const finishMissionExcept =
  (day: string, keep: string[] = []) =>
  (doc: Record<string, unknown>) => {
    const mission = (doc.missions as Record<string, { tasks: { id: string }[]; done: string[] }>)[day]!;
    mission.done = mission.tasks.map((t) => t.id).filter((id) => !keep.includes(id));
  };
const claimsOf = (doc: unknown) => (doc as { claims?: Record<string, { hints: number }> }).claims;

test('Rương ngày (learning-loop §5): xong việc cuối thì rương vào kho, trang chủ mở rương một lần', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-03-03T12:00:00'));
  await startNewProfile(page);
  await waitSaved(page, ([doc]) => doc?.missions['2026-03-03'] !== undefined);
  // Còn đúng một việc: màn 1 (các việc khác như đã chơi xong)
  await editSavedDocs(page, finishMissionExcept('2026-03-03', [`level:${LEVEL_1}`]));
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('chest')).toHaveCount(0);
  await openIsland(page, 'en');
  await playLevel1(page);
  // Rương vào gói cùng lần lưu kết quả, trước khi về trang chủ
  await waitSaved(page, ([doc]) => claimsOf(doc)?.['day:2026-03-03']?.hints === 1);
  await backHome(page);

  const chest = page.getByTestId('chest');
  await expect(chest.getByRole('dialog', { name: phrases.chestTitle })).toBeVisible();
  await expect(page.getByTestId('chest-hints')).toHaveText('🔦 +1 Đèn Pin');
  await expect(page.getByTestId('chest-close')).toBeFocused();
  await expect(chest.getByRole('link')).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  // Chờ hiệu ứng hiện hộp thoại xong rồi mới chụp
  await expect(chest.getByRole('dialog')).toHaveCSS('opacity', '1');
  await shot(page, info, 'home-chest');
  await page.getByTestId('chest-close').click();
  await expect(chest).toHaveCount(0);
  await expect(page.getByTestId('mission-finished')).toContainText('Đã xong hôm nay');

  // Tải lại: đã mở trên máy này thì không hiện lại; kho Đèn Pin 3 + 1
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('mission')).toBeVisible();
  await expect(chest).toHaveCount(0);
  await openIsland(page, 'en');
  await page.getByTestId(`level-${LEVEL_2}`).click();
  await expect(hintButton(page, 4)).toBeVisible();
});

test('Rương ngày, Mầm: rương hiện khi mở trang chủ, nút lớn; đóng thì nút Chơi thành hộp quà 🎁', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2026-03-03T12:00:00'));
  await startNewProfile(page, { age: 'mam' });
  await waitSaved(page, ([doc]) => doc?.missions['2026-03-03'] !== undefined);
  // Mỗi máy một nửa rồi gộp cũng ra gói như vầy: mọi việc xong mà chưa có rương → thẻ nhiệm vụ nhận khi gắn
  await editSavedDocs(page, finishMissionExcept('2026-03-03'));
  const close = page.getByTestId('chest-close');
  await expect(close).toBeVisible();
  expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(80);
  await shot(page, info, 'home-chest-mam');
  await close.click();
  await expect(page.getByTestId('chest')).toHaveCount(0);
  const gift = page.getByTestId('mission-finished');
  await expect(gift).toHaveText('🎁');
  await expect(page.getByTestId('mission-play')).toHaveCount(0);
  await shot(page, info, 'home-mam-gift');
});

/** Thêm rương ngày đã nhận cho các ngày `days` (như máy này hoặc máy khác đã nhận). */
const addDayClaims =
  (...days: string[]) =>
  (doc: Record<string, unknown>) => {
    const claims = (doc.claims ?? {}) as Record<string, { at: string; hints: number }>;
    for (const day of days) claims[`day:${day}`] = { at: `${day}T05:00:00.000Z`, hints: 1 };
    doc.claims = claims;
  };

test('Nhiệm vụ tuần (learning-loop §6): Chồi thấy dải 7 ô; ngày thứ tư xong thì rương ngày rồi rương tuần', async ({
  page,
}, info) => {
  // 2026-03-05 là thứ Năm, tuần bắt đầu thứ Hai 2026-03-02
  await page.clock.setFixedTime(new Date('2026-03-05T12:00:00'));
  await startNewProfile(page);
  await waitSaved(page, ([doc]) => doc?.missions['2026-03-05'] !== undefined);
  await editSavedDocs(page, addDayClaims('2026-03-02', '2026-03-03'));
  await expect(homeHeading(page)).toBeVisible();
  const strip = page.getByTestId('week-strip');
  await expect(strip).toHaveAccessibleName('Tuần này đã xong 2 trên 4 ngày');
  await expect(page.getByTestId('week-goal')).toHaveText('🎁 2/4');
  await expect(page.locator('[data-testid^="week-day-"].got')).toHaveCount(2);
  await expect(page.getByTestId('week-day-3')).toHaveClass(/today/);
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'home-week-strip');

  // Thứ Tư đã nhận, hôm nay xong mọi việc: thẻ nhiệm vụ nhận rương ngày và rương tuần (4/4) cùng lần
  await editSavedDocs(page, (doc) => {
    addDayClaims('2026-03-04')(doc);
    finishMissionExcept('2026-03-05')(doc);
  });
  await waitSaved(page, ([doc]) => claimsOf(doc)?.['week:2026-03-02']?.hints === 3);
  const chest = page.getByTestId('chest');
  await expect(chest.getByRole('dialog', { name: phrases.chestTitle })).toBeVisible();
  await page.getByTestId('chest-close').click();
  await expect(chest.getByRole('dialog', { name: phrases.weekChestTitle })).toBeVisible();
  await expect(page.getByTestId('chest-hints')).toHaveText('🔦 +3 Đèn Pin');
  // Rương tuần có đồ của tuần (việc 9.2): tiêu điểm ở "Bày ngay" (nút chính), "Cảm ơn Tomo" sau nó
  await expect(page.getByTestId('chest-place')).toBeFocused();
  await expect(chest.getByRole('link')).toHaveCount(0);
  await expect(chest.getByRole('dialog')).toHaveCSS('opacity', '1');
  await shot(page, info, 'home-week-chest');
  await page.getByTestId('chest-close').click();
  await expect(chest).toHaveCount(0);
  await expect(page.getByTestId('week-goal')).toHaveText('🎁 Đã mở');
  await expect(page.locator('[data-testid^="week-day-"].got')).toHaveCount(4);
  await shot(page, info, 'home-week-done');

  // Tải lại: cả hai rương đã mở trên máy này thì không hiện lại; kho Đèn Pin 3 + 3 rương ngày cài sẵn + 1 + 3
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('week-goal')).toHaveText('🎁 Đã mở');
  await expect(chest).toHaveCount(0);
  await openIsland(page, 'en');
  await page.getByTestId(`level-${LEVEL_1}`).click();
  await expect(hintButton(page, 10)).toBeVisible();
});

test('Nhiệm vụ tuần, Mầm: hộp quà nhỏ có chấm cạnh nút Chơi lớn', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2026-03-04T12:00:00'));
  await startNewProfile(page, { age: 'mam' });
  await waitSaved(page, ([doc]) => doc?.missions['2026-03-04'] !== undefined);
  await editSavedDocs(page, addDayClaims('2026-03-02'));
  const box = page.getByTestId('week-strip');
  await expect(box).toHaveAccessibleName('Tuần này đã xong 1 trên 3 ngày');
  await expect(box.locator('.dot')).toHaveCount(3);
  await expect(box.locator('.dot.got')).toHaveCount(1);
  expect((await box.boundingBox())!.height).toBeGreaterThanOrEqual(80);
  await expect(page.getByTestId('mission-play')).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, info, 'home-week-mam');
});

test('Chuỗi ngày: bỏ một ngày thì vé nghỉ giữ chuỗi và Tomo báo', async ({ page }) => {
  // Giờ cố định giữa ngày: không đổi ngày dù múi giờ máy chạy test là gì.
  await page.clock.setFixedTime(new Date('2026-03-02T12:00:00'));
  await startNewProfile(page);
  await expect(page.getByTestId('streak-tickets')).toContainText('1 vé');
  await openIsland(page, 'en');
  await playLevel1(page);
  await backHome(page);
  await expect(page.getByTestId('streak-current')).toHaveText('1');
  await waitSaved(page, ([doc]) => doc?.activeDays.includes('2026-03-02') === true);

  // Ngày 3: hôm qua (ngày 2) không chơi, vé nghỉ bù ngày đó.
  await page.clock.setFixedTime(new Date('2026-03-04T12:00:00'));
  await page.reload();
  await expect(homeHeading(page)).toBeVisible();
  await expect(page.getByTestId('streak-notice')).toHaveText(phrases.streakTicketSaved);
  await expect(page.getByTestId('streak-current')).toHaveText('1');
  await expect(page.getByTestId('streak-tickets')).toContainText('0 vé');
});

test('Chơi tự do: trò cần nội dung của màn chưa mở hiện khoá', async ({ page }, info) => {
  await startNewProfile(page);
  await openIsland(page, 'en');
  await page.getByTestId('free-play').click();
  await expect(page.getByTestId('free-play')).toHaveAttribute('aria-expanded', 'true');

  // Hồ sơ mới chỉ mở màn 1 (Ghép Đôi): Xếp Câu chưa có câu nào để chơi (CC-24), trò từ vựng chơi được.
  const sentence = page.getByTestId('play-sentence');
  await expect(sentence).toHaveClass(/locked/);
  await expect(sentence).toHaveAccessibleName(new RegExp(`${phrases.mapLocked}$`));
  await expect(page.getByTestId('play-match')).not.toHaveClass(/locked/);
  await shot(page, info, 'free-play');

  await sentence.click();
  await expect(page.getByTestId('tomo-says')).toContainText(phrases.mapGameLocked);
  await expect(page.getByRole('heading', { name: 'Xếp Câu' })).toHaveCount(0);
});
