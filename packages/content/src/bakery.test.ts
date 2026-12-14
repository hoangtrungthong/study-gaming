import { afterEach, describe, expect, it } from 'vitest';
import {
  BAKERY_GREETING,
  BAKERY_MENU_MAX,
  BAKERY_THANKS,
  COUNTER_READINGS,
  bakeryFile,
  bakeryLineSegments,
  bakeryLineText,
  bakeryLineVi,
  bakeryShop,
  bakeryShown,
  bakerySpeech,
  validateBakeryFile,
  validateBakeryLevels,
} from './bakery';
import { decks } from './decks';
import { phrases } from './phrases';
import {
  freePlayContent,
  gameAllowed,
  islandContent,
  mazes,
  regions,
  sentenceDecks,
  showDraftRegions,
} from './regions';
import { collectSpeech, gameNamesVi, speechKey } from './speech';
import { levelHasContent, validateRegions } from './validate';
import type { BakeryFile, Region } from './types';

afterEach(() => showDraftRegions(false));

const ja = decks.ja;
const item = (id: string) => ja.items.find((i) => i.id === id)!;
const MENU = ['ja-pan', 'ja-keeki', 'ja-ringo', 'ja-ichigo', 'ja-mikan'];
const COUNTERS = ['ja-hitotsu', 'ja-futatsu', 'ja-mittsu'];
const file = (status?: BakeryFile['status'], over: Partial<BakeryFile> = {}): BakeryFile => ({
  ...(status ? { status } : {}),
  menu: MENU,
  counters: COUNTERS,
  ...over,
});
const region = (status: Region['status'], words = ['ja-hitotsu']): Region => ({
  id: 'ja-r9',
  subject: 'ja',
  order: 9,
  titleVi: 'Tiệm bánh',
  titleTarget: 'パンや',
  ...(status ? { status } : {}),
  levels: [
    { id: 'ja-r9-l1', game: 'match', items: words },
    { id: 'ja-r9-l2', game: 'bakery' },
  ],
});

describe('thực đơn Tiệm Bánh (phase-2 J2)', () => {
  it('file thật hợp lệ, còn draft (AI soạn, chờ duyệt), món có trong vùng đã duyệt; chưa vùng nào có màn Tiệm Bánh', () => {
    expect(validateBakeryFile(bakeryFile, ja)).toEqual([]);
    expect(bakeryFile.status).toBe('draft');
    expect(bakeryFile.menu.length).toBeGreaterThanOrEqual(5);
    const reviewedWords = new Set(
      regions.ja
        .filter((r) => (r.status ?? 'reviewed') === 'reviewed')
        .flatMap((r) => r.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])])),
    );
    for (const id of bakeryFile.menu) expect(reviewedWords.has(id)).toBe(true);
    for (const s of ['en', 'ja', 'it'] as const) {
      expect(validateBakeryLevels(s, regions[s])).toEqual([]);
      expect(regions[s].flatMap((r) => r.levels).some((l) => l.game === 'bakery')).toBe(false);
    }
  });

  it('thực đơn của file draft chỉ có ở bản xem trước; file đã duyệt thì có; id lạ bị bỏ', () => {
    expect(bakeryShown()).toBe(false);
    expect(bakeryShop(ja)).toBeUndefined();
    showDraftRegions(true);
    expect(bakeryShown()).toBe(true);
    expect(bakeryShop(ja)!.menu.map((i) => i.id)).toEqual(bakeryFile.menu);
    showDraftRegions(false);
    const shop = bakeryShop(ja, file('reviewed', { menu: [...MENU, 'ja-khong-co'] }))!;
    expect(shop.menu.map((i) => i.id)).toEqual(MENU);
    expect(shop.counters.map((i) => i.reading ?? i.term)).toEqual(['ひとつ', 'ふたつ', 'みっつ']);
    expect(bakeryShop(ja, file())).toBeDefined();
  });

  it('câu khách viết bằng かな theo mẫu "〜を 〜つ ください", dòng dịch đọc số bằng chữ', () => {
    expect(bakeryLineText(item('ja-pan'), item('ja-mittsu'))).toBe('パンを みっつ ください。');
    expect(bakeryLineText(item('ja-ringo'), item('ja-hitotsu'))).toBe('りんごを ひとつ ください。');
    expect(bakeryLineVi(item('ja-pan'), 3)).toBe('Cho tôi ba bánh mì.');
    expect(bakeryLineVi(item('ja-ringo'), 10)).toBe('Cho tôi mười quả táo.');
    expect(bakeryLineSegments(item('ja-keeki'), item('ja-futatsu'), 2)).toEqual([
      { lang: 'ja', text: 'ケーキを ふたつ ください。' },
      { lang: 'vi', text: 'Cho tôi hai bánh kem.', translation: true },
    ]);
  });

  it('báo lỗi status, số món, thẻ lạ, trùng món, thiếu / trùng emoji', () => {
    const deck = {
      ...ja,
      items: [...ja.items, { ...item('ja-pan'), id: 'ja-pan2' }, { ...item('ja-mikan'), id: 'ja-noemoji', emoji: '' }],
    };
    expect(
      validateBakeryFile(
        {
          status: 'xong' as 'draft',
          menu: ['ja-pan', 'ja-pan', 'ja-pan2', 'ja-khong-co', 'ja-noemoji'],
          counters: COUNTERS,
        },
        deck,
      ),
    ).toEqual([
      'bakery: status phải là draft hoặc reviewed',
      'bakery/ja-pan: trùng món',
      'bakery/ja-pan: trùng emoji 🍞 với món khác',
      'bakery/ja-pan2: trùng emoji 🍞 với món khác',
      'bakery/ja-khong-co: thẻ không tồn tại',
      'bakery/ja-noemoji: món cần emoji',
    ]);
    expect(validateBakeryFile(file(undefined, { menu: MENU.slice(0, 4) }), ja)).toEqual([
      `bakery: thực đơn cần 5–${BAKERY_MENU_MAX} món`,
    ]);
    expect(validateBakeryFile(file('reviewed'), ja)).toEqual([]);
  });

  it('số đếm theo thứ tự 1…10, đọc đúng; thiếu / quá số đếm thì lỗi', () => {
    expect(validateBakeryFile(file(undefined, { counters: ['ja-futatsu', 'ja-khong-co'] }), ja)).toEqual([
      'bakery/ja-futatsu: số đếm thứ 1 phải đọc là ひとつ',
      'bakery/ja-khong-co: thẻ không tồn tại',
    ]);
    expect(validateBakeryFile(file(undefined, { counters: [] }), ja)).toEqual(['bakery: cần 1–10 số đếm']);
    const eleven = [...bakeryFile.counters, 'ja-juu', 'ja-hitotsu'];
    expect(validateBakeryFile(file(undefined, { counters: eleven }), ja)).toEqual([
      'bakery: cần 1–10 số đếm',
      `bakery/ja-juu: số đếm thứ 10 phải đọc là ${COUNTER_READINGS[9]}`,
      'bakery/ja-hitotsu: số đếm thứ 11 phải đọc là (quá 10)',
    ]);
  });

  it('màn Tiệm Bánh chỉ ở vùng có số đếm; vùng đã duyệt không dùng thực đơn draft, vùng draft thì được', () => {
    expect(validateBakeryLevels('ja', [region('draft')], file('draft'))).toEqual([]);
    expect(validateBakeryLevels('ja', [region(undefined)], file())).toEqual([]);
    expect(validateBakeryLevels('ja', [region('reviewed')], file('reviewed'))).toEqual([]);
    expect(validateBakeryLevels('ja', [region('draft', ['ja-pan'])], file())).toEqual([
      'ja/ja-r9-l2: màn bakery chỉ đặt ở vùng có số đếm',
    ]);
    // Số đếm ở từ mới của màn cũng tính
    const viaNewWords: Region = {
      ...region('draft', []),
      levels: [{ id: 'ja-r9-l1', game: 'bakery', newWords: ['ja-futatsu'] }],
    };
    expect(validateBakeryLevels('ja', [viaNewWords], file())).toEqual([]);
    expect(validateBakeryLevels('ja', [region('reviewed')], file('draft'))).toEqual([
      'ja/ja-r9-l2: vùng đã duyệt không được dùng thực đơn tiệm bánh còn draft',
    ]);
    expect(validateBakeryLevels('ja', [region(undefined)], file('draft'))).toHaveLength(1);
  });

  it('trò bakery: chỉ đảo tiếng Nhật, màn không cần nội dung riêng, có tên tiếng Việt', () => {
    expect([gameAllowed('bakery', 'en'), gameAllowed('bakery', 'ja'), gameAllowed('bakery', 'it')]).toEqual([
      false,
      true,
      false,
    ]);
    expect(levelHasContent({ id: 'l', game: 'bakery' })).toBe(true);
    expect(gameNamesVi.bakery).toBe('Tiệm Bánh Ông Haru');
    expect(validateRegions('ja', [region('draft')], { decks, sentenceDecks, mazes })).toEqual([]);
    expect(
      validateRegions(
        'en',
        [{ ...region('draft'), id: 'en-r9', subject: 'en', levels: [{ id: 'en-r9-l1', game: 'bakery' }] }],
        {
          decks,
          sentenceDecks,
          mazes,
        },
      ),
    ).toEqual(['en/en-r9-l1: trò bakery không dùng cho môn en']);
  });

  it('Chơi tự do / cả đảo: có màn Tiệm Bánh đã mở thì có, chưa thì khoá', () => {
    const list = [region('draft')];
    expect(islandContent('ja', 'bakery', list)).toEqual({ id: 'ja-bakery-all', game: 'bakery' });
    expect(freePlayContent('ja', 'bakery', ['ja-r9-l2'], list)).toEqual({ id: 'ja-bakery-free', game: 'bakery' });
    expect(freePlayContent('ja', 'bakery', [], list)).toBeNull();
  });

  it('âm thanh: lời Ông Haru, câu khách món × số đếm (cả file draft), lời Tomo, tên trò', () => {
    const segments = bakerySpeech(ja);
    expect(segments.slice(0, 2)).toEqual([BAKERY_GREETING, BAKERY_THANKS]);
    expect(segments).toHaveLength(2 + bakeryFile.menu.length * bakeryFile.counters.length * 2);
    expect(bakerySpeech(ja, file('reviewed'))).toHaveLength(2 + MENU.length * COUNTERS.length * 2);
    const keys = collectSpeech([ja], { bakery: segments }).map(speechKey);
    expect(keys).toContain('ja|パンを ここのつ ください。');
    expect(keys).toContain('vi|Cho tôi chín bánh mì.');
    expect(keys).toContain(`ja|${BAKERY_GREETING.text}`);
    for (const text of [
      phrases.bakeryIntro,
      phrases.bakeryHowTo,
      phrases.bakeryWrongFood,
      phrases.bakeryWrongCount,
      phrases.bakeryEmptyTray,
      phrases.bakeryThanks,
      gameNamesVi.bakery,
    ])
      expect(keys).toContain(`vi|${text}`);
    expect(collectSpeech([ja]).map(speechKey)).not.toContain('ja|パンを ここのつ ください。');
  });
});
