import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import {
  decks,
  hanVietName,
  kanjiFormulaText,
  levelKanji,
  phrases,
  showDraftRegions,
  type KanjiPart,
  type Level,
} from '@study/content';
import { defaultSettings, settings } from '../../settings';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../../test/audioMock').createAudioMock>,
}));
vi.mock('../../audio', async () => {
  const { createAudioMock } = await import('../../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const sfx = vi.hoisted(() => ({ playSfx: vi.fn() }));
vi.mock('../../audio/sfx', () => sfx);

const { default: KanjiView } = await import('./KanjiView.vue');
const { hints, START_HINTS } = await import('../hints');

// Chưa có màn `kanji` trong dữ liệu vùng và bảng ghép còn draft: dựng màn riêng, bật xem trước để thấy bảng ghép.
const level: Level = { id: 'ja-x-kanji', game: 'kanji', kanjiSet: ['休', '本', '東', '語', '男', '国'] };

beforeEach(() => {
  showDraftRegions(true);
  Object.assign(settings, defaultSettings());
  hints.value = START_HINTS;
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
  sfx.playSfx.mockClear();
});
afterEach(() => showDraftRegions(false));

const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;

type W = VueWrapper<InstanceType<typeof KanjiView>>;

function mountView(l: Level = level): W {
  return mount(KanjiView, { props: { deck: decks.ja, level: l }, attachTo: document.body });
}

const tiles = (w: W) => w.findAll('[data-testid^="kanji-tile-"]');
const partOf = (t: ReturnType<typeof tiles>[number]) => t.get('.part').text();

/** Chữ đang ghép: tìm theo âm Hán Việt đang hiện. */
function current(w: W): KanjiPart {
  const hv = w.get('[data-testid="kanji-hanviet"]').text();
  return levelKanji(level).find((e) => hanVietName(e.hanViet) === hv)!;
}

const goodTiles = (w: W) => {
  const entry = current(w);
  return tiles(w).filter((t) => entry.parts.includes(partOf(t)));
};
const badTiles = (w: W) => {
  const entry = current(w);
  return tiles(w).filter((t) => !entry.parts.includes(partOf(t)));
};

async function solve(w: W) {
  for (const t of goodTiles(w)) await t.trigger('click');
  await flushPromises();
}

describe('KanjiView (J3 Ghép Bộ Kanji)', () => {
  it('mở màn: Tomo giới thiệu rồi đọc đề (Ghép chữ …, nghĩa); Mầm thấy chữ mờ, 1 ô nhiễu', () => {
    settings.ageGroup = 'mam';
    const w = mountView();
    const entry = current(w);
    expect(said()[0]).toEqual([
      { lang: 'vi', text: phrases.kanjiIntro },
      { lang: 'vi', text: `Ghép chữ ${hanVietName(entry.hanViet)}.` },
      { lang: 'vi', text: entry.meaningVi, translation: true },
    ]);
    expect(w.get('[data-testid="kanji-target"] .char').text()).toBe(entry.kanji);
    expect(w.get('.vi').text()).toBe(entry.meaningVi);
    expect(tiles(w)).toHaveLength(entry.parts.length + 1);
    expect(w.get('[data-testid="kanji-slot-0"]').attributes('aria-label')).toBe('Chỗ trống');
    // Ô có tên Hán Việt của bộ phận
    expect(tiles(w)[0]!.get('.sub').text()).not.toBe('');
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('Cây: không thấy chữ (dấu ?) tới khi ghép xong, 3 ô nhiễu; ẩn tiếng Việt thì không hiện nghĩa', async () => {
    settings.ageGroup = 'cay';
    settings.showVietnamese = false;
    const w = mountView();
    const entry = current(w);
    expect(w.find('[data-testid="kanji-target"] .char').exists()).toBe(false);
    expect(w.get('[data-testid="kanji-target"]').attributes('aria-label')).toBe('Chữ cần ghép');
    expect(w.find('.vi').exists()).toBe(false);
    expect(badTiles(w)).toHaveLength(3);
    const good = goodTiles(w);
    for (const t of good.slice(0, -1)) await t.trigger('click');
    // Giữ lượt đọc câu ghép để thấy chữ đã hiện
    let release!: () => void;
    audio.mock!.speaker.say.mockImplementationOnce(() => new Promise<void>((r) => (release = r)));
    await good.at(-1)!.trigger('click');
    // Đang đọc câu ghép: chữ hiện, có âm On / Kun, nút Nghe lại tắt
    expect(w.get('[data-testid="kanji-target"] .char').text()).toBe(entry.kanji);
    expect(w.get('[data-testid="kanji-reading"]').text()).toBe([entry.on, entry.kun].filter(Boolean).join('・'));
    expect(w.get('[data-testid="kanji-replay"]').attributes('disabled')).toBeDefined();
    release();
    await flushPromises();
    w.unmount();
  });

  it('chạm đúng một bộ phận: Tomo đọc tên bộ phận, ô xanh, chỗ được điền; chạm sai: ô mờ, Tomo nhắc và đọc lại đề', async () => {
    const w = mountView();
    const entry = current(w);
    const good = goodTiles(w)[0]!;
    await good.trigger('click');
    const part = partOf(good);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: expect.stringMatching(/^.+, .+\.$/) }]);
    expect(good.classes()).toContain('done');
    expect(good.attributes('disabled')).toBeDefined();
    const slot = w.get(`[data-testid="kanji-slot-${entry.parts.indexOf(part)}"]`);
    expect(slot.classes()).toContain('filled');
    expect(slot.get('.part').text()).toBe(part);

    const bad = badTiles(w)[0]!;
    await bad.trigger('click');
    expect(bad.classes()).toContain('out');
    expect(lastSaid()[0]).toEqual({ lang: 'vi', text: phrases.wrong });
    expect(lastSaid().slice(1)[0]).toEqual({ lang: 'vi', text: `Ghép chữ ${hanVietName(entry.hanViet)}.` });
    // Bấm lại ô đã loại thì không có gì xảy ra
    said().length = 0;
    await bad.trigger('click');
    expect(said()).toHaveLength(0);
    w.unmount();
  });

  it('ghép xong: đọc câu ghép, On / Kun, câu dễ nhớ rồi sang chữ sau', async () => {
    const w = mountView();
    const entry = current(w);
    await solve(w);
    const readBack = said().find((s) => s[0]!.text === kanjiFormulaText(entry))!;
    expect(readBack.map((s) => s.text)).toEqual(
      [kanjiFormulaText(entry), entry.on, entry.kun, entry.explainVi].filter((x) => x !== undefined),
    );
    expect(sfx.playSfx.mock.calls.filter(([k]) => k === 'correct')).toHaveLength(entry.parts.length);
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuenow')).toBe('2');
    expect(w.findAll('.done')).toHaveLength(0);
    w.unmount();
  });

  it('làm đúng hết: phát finish (3 sao, mỗi chữ vào firstTry), Chơi lại bắt đầu màn mới, Về đảo phát exit', async () => {
    settings.ageGroup = 'choi';
    const w = mountView();
    for (let i = 0; i < 4; i++) await solve(w);
    expect(w.emitted('finish')).toEqual([
      [{ levelId: level.id, game: 'kanji', stars: 3, firstTry: expect.any(Array), wrong: [], usedHint: false }],
    ]);
    expect((w.emitted('finish')![0]![0] as { firstTry: string[] }).firstTry).toHaveLength(4);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.roundWin }]);
    expect(w.get('[data-testid="result"]').text()).toContain('Bạn ghép xong 4 chữ, sai 0 lần.');
    expect(w.find('[data-testid="kanji-hint"]').exists()).toBe(false);

    await w.get('[data-testid="result"] .primary').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    expect(lastSaid()[0]).toEqual({ lang: 'vi', text: phrases.kanjiIntro });

    for (let i = 0; i < 4; i++) await solve(w);
    await w.get('[data-testid="result"] button:not(.primary)').trigger('click');
    await flushPromises();
    expect(w.emitted('exit')).toHaveLength(1);
    await w.get('.back').trigger('click');
    expect(w.emitted('exit')).toHaveLength(2);
    w.unmount();
  });

  it('sai thì chữ vào wrong, không vào firstTry, bớt sao', async () => {
    settings.ageGroup = 'cay';
    const w = mountView();
    for (let i = 0; i < 5; i++) {
      for (const t of badTiles(w)) await t.trigger('click');
      await solve(w);
    }
    const result = w.emitted('finish')![0]![0] as { stars: number; wrong: string[]; firstTry: string[] };
    expect(result.wrong).toHaveLength(5);
    expect(result.firstTry).toEqual([]);
    expect(result.stars).toBe(1);
    w.unmount();
  });

  it('Đèn Pin loại một ô nhiễu, tối đa 2 sao; hết ô nhiễu thì nút tắt; hết Đèn Pin thì Tomo báo', async () => {
    settings.ageGroup = 'choi';
    const w = mountView();
    const hint = w.get('[data-testid="kanji-hint"]');
    await hint.trigger('click');
    expect(hints.value).toBe(START_HINTS - 1);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.hint }]);
    expect(w.findAll('.out')).toHaveLength(1);
    await hint.trigger('click');
    expect(w.findAll('.out')).toHaveLength(2);
    expect(hint.attributes('disabled')).toBeDefined();
    while (!w.find('[data-testid="result"]').exists()) await solve(w);
    const result = w.emitted('finish')![0]![0] as { stars: number; usedHint: boolean };
    expect(result.usedHint).toBe(true);
    expect(result.stars).toBe(2);
    w.unmount();

    hints.value = 0;
    const w2 = mountView();
    await w2.get('[data-testid="kanji-hint"]').trigger('click');
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.noHints }]);
    expect(w2.findAll('.out')).toHaveLength(0);
    w2.unmount();
  });

  it('nút Nghe lại đọc lại đề', async () => {
    const w = mountView();
    said().length = 0;
    await w.get('[data-testid="kanji-replay"]').trigger('click');
    expect(lastSaid()[0]).toEqual({ lang: 'vi', text: `Ghép chữ ${hanVietName(current(w).hanViet)}.` });
    w.unmount();
  });

  it('gỡ màn lúc đang đọc câu ghép thì không sang chữ sau', async () => {
    const w = mountView();
    const good = goodTiles(w);
    for (const t of good.slice(0, -1)) await t.trigger('click');
    said().length = 0;
    (good.at(-1)!.element as HTMLButtonElement).click();
    w.unmount();
    await flushPromises();
    // Chỉ còn lượt đọc câu ghép, không đọc đề chữ sau
    expect(said()).toHaveLength(1);
  });

  it('bảng ghép còn draft (bản thường) hoặc màn không có chữ: về lại ngay, không ghi sao', () => {
    showDraftRegions(false);
    const w = mountView();
    expect(w.emitted('exit')).toHaveLength(1);
    expect(w.emitted('finish')).toBeUndefined();
    expect(w.find('[data-testid="kanji-replay"]').exists()).toBe(false);
    w.unmount();
    showDraftRegions(true);
    const w2 = mountView({ id: 'ja-x-kanji', game: 'kanji', kanjiSet: [] });
    expect(w2.emitted('exit')).toHaveLength(1);
    w2.unmount();
  });
});
