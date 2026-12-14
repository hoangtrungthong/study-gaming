import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { decks, findLevel, levelSentences, phrases, type Level, type Sentence } from '@study/content';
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

const { default: BlankView } = await import('./BlankView.vue');
const { hints, START_HINTS } = await import('../hints');

// Chưa có màn `blank` trong dữ liệu vùng: dựng màn từ câu của màn Xếp Câu có sẵn.
const asBlank = (id: string): Level => ({ ...findLevel(id)!.level, id: `${id}-blank`, game: 'blank' });
const enLevel = asBlank('en-r1-l5');
const jaLevel = asBlank('ja-r1-l4');

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  hints.value = START_HINTS;
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
  sfx.playSfx.mockClear();
});

const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;

type W = VueWrapper<InstanceType<typeof BlankView>>;

function mountView(level: Level = enLevel, subject: 'en' | 'ja' = 'en'): W {
  return mount(BlankView, { props: { deck: decks[subject], level }, attachTo: document.body });
}

const options = (w: W) => w.findAll('[data-testid^="blank-option-"]');

/** Câu đang chơi và khối đúng: tìm câu của màn khớp các khối đang hiện, khối bị che có trong lựa chọn. */
function current(w: W, level: Level, subject: 'en' | 'ja'): { sentence: Sentence; answer: string } {
  const cells = w.findAll('.sentence-line > .chunk');
  const gap = cells.findIndex((c) => c.classes('gap'));
  const texts = cells.map((c) => c.find('.main').exists() && c.get('.main').text());
  const shown = options(w).map((o) => o.get('.main').text());
  const sentence = levelSentences(subject, level).find(
    (s) =>
      s.chunks.length === cells.length && s.chunks.every((c, i) => (i === gap ? shown.includes(c) : texts[i] === c)),
  )!;
  return { sentence, answer: sentence.chunks[gap]! };
}

const optionOf = (w: W, text: string) => options(w).find((o) => o.get('.main').text() === text)!;

async function solve(w: W, level: Level = enLevel, subject: 'en' | 'ja' = 'en') {
  await optionOf(w, current(w, level, subject).answer).trigger('click');
  await flushPromises();
}

describe('BlankView (G8 Điền Chỗ Trống)', () => {
  it('mở màn: Tomo giới thiệu, đọc các khối đang hiện (không đọc khối bị che) rồi nghĩa', () => {
    const w = mountView();
    const { sentence, answer } = current(w, enLevel, 'en');
    expect(said()[0]![0]).toEqual({ lang: 'vi', text: phrases.blankIntro });
    const spoken = said()[0]!.slice(1);
    expect(spoken.at(-1)).toEqual({ lang: 'vi', text: sentence.textVi, translation: true });
    expect(spoken.slice(0, -1).map((s) => s.text)).toEqual(sentence.chunks.filter((c) => c !== answer));
    expect(w.find('[data-testid="blank-gap"]').attributes('aria-label')).toBe('Chỗ trống');
    expect(w.get('.vi').text()).toBe(sentence.textVi);
    expect(options(w)).toHaveLength(3);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('chọn sai: ô rung đỏ rồi mờ, Tomo nhắc và đọc lại đề; chọn đúng: đọc cả câu rồi sang câu sau', async () => {
    const w = mountView();
    const { sentence, answer } = current(w, enLevel, 'en');
    const bad = options(w).find((o) => o.get('.main').text() !== answer)!;
    await bad.trigger('click');
    await flushPromises();
    expect(bad.attributes('disabled')).toBeDefined();
    expect(bad.classes()).toContain('out');
    expect(lastSaid()[0]).toEqual({ lang: 'vi', text: phrases.wrong });
    // Bấm lại ô đã loại thì không có gì xảy ra
    said().length = 0;
    await bad.trigger('click');
    expect(said()).toHaveLength(0);

    await optionOf(w, answer).trigger('click');
    await flushPromises();
    expect(sfx.playSfx.mock.calls.filter(([k]) => k === 'correct')).toHaveLength(1);
    const readBack = said().find((s) => s[0]!.text === sentence.chunks.join(' '));
    expect(readBack).toBeDefined();
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuenow')).toBe('2');
    expect(w.find('[data-testid="blank-option-0"].out').exists()).toBe(false);
    w.unmount();
  });

  it('làm đúng hết: phát finish (3 sao, mỗi câu vào firstTry), Chơi lại bắt đầu màn mới, Về đảo phát exit', async () => {
    settings.ageGroup = 'choi';
    const w = mountView();
    for (let i = 0; i < 5; i++) await solve(w);
    expect(w.emitted('finish')).toEqual([
      [{ levelId: enLevel.id, game: 'blank', stars: 3, firstTry: expect.any(Array), wrong: [], usedHint: false }],
    ]);
    expect((w.emitted('finish')![0]![0] as { firstTry: string[] }).firstTry).toHaveLength(5);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.roundWin }]);
    expect(w.get('[data-testid="result"]').text()).toContain('Bạn điền xong 5 câu, sai 0 lần.');
    expect(w.find('[data-testid="blank-hint"]').exists()).toBe(false);

    await w.get('[data-testid="result"] .primary').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    expect(lastSaid()[0]).toEqual({ lang: 'vi', text: phrases.blankIntro });

    for (let i = 0; i < 5; i++) await solve(w);
    await w.get('[data-testid="result"] button:not(.primary)').trigger('click');
    await flushPromises();
    expect(w.emitted('exit')).toHaveLength(1);
    await w.get('.back').trigger('click');
    expect(w.emitted('exit')).toHaveLength(2);
    w.unmount();
  });

  it('sai thì câu vào wrong, không vào firstTry, bớt sao', async () => {
    settings.ageGroup = 'mam';
    const w = mountView();
    for (let i = 0; i < 4; i++) {
      const { answer } = current(w, enLevel, 'en');
      for (const o of options(w).filter((x) => x.get('.main').text() !== answer)) await o.trigger('click');
      await solve(w);
    }
    const result = w.emitted('finish')![0]![0] as { stars: number; wrong: string[]; firstTry: string[] };
    expect(result.wrong).toHaveLength(4);
    expect(result.firstTry).toEqual([]);
    expect(result.stars).toBe(1);
    w.unmount();
  });

  it('Đèn Pin loại một lựa chọn sai, tối đa 2 sao; hết lựa chọn sai thì nút tắt; hết Đèn Pin thì Tomo báo', async () => {
    const w = mountView();
    const hint = w.get('[data-testid="blank-hint"]');
    await hint.trigger('click');
    expect(hints.value).toBe(START_HINTS - 1);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.hint }]);
    expect(w.findAll('.out')).toHaveLength(1);
    await hint.trigger('click');
    expect(w.findAll('.out')).toHaveLength(2);
    expect(hint.attributes('disabled')).toBeDefined();
    while (!w.find('[data-testid="result"]').exists()) await solve(w);
    expect((w.emitted('finish')![0]![0] as { stars: number; usedHint: boolean }).usedHint).toBe(true);
    expect((w.emitted('finish')![0]![0] as { stars: number }).stars).toBe(2);
    w.unmount();

    hints.value = 0;
    const w2 = mountView();
    await w2.get('[data-testid="blank-hint"]').trigger('click');
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.noHints }]);
    expect(w2.findAll('.out')).toHaveLength(0);
    w2.unmount();
  });

  it('nút Nghe lại đọc lại đề', async () => {
    const w = mountView();
    said().length = 0;
    await w.get('[data-testid="blank-replay"]').trigger('click');
    const { sentence } = current(w, enLevel, 'en');
    expect(lastSaid().at(-1)).toEqual({ lang: 'vi', text: sentence.textVi, translation: true });
    w.unmount();
  });

  it('gỡ màn lúc đang đọc lại câu đúng thì không sang câu sau', async () => {
    const w = mountView();
    const { answer } = current(w, enLevel, 'en');
    said().length = 0;
    (optionOf(w, answer).element as HTMLButtonElement).click();
    w.unmount();
    await flushPromises();
    // Chỉ còn lượt đọc lại câu, không đọc đề câu sau
    expect(said()).toHaveLength(1);
  });

  it('tiếng Nhật: khối có kanji hiện cách đọc かな; ẩn tiếng Việt thì không hiện nghĩa', async () => {
    settings.showVietnamese = false;
    const w = mountView(jaLevel, 'ja');
    expect(w.find('.vi').exists()).toBe(false);
    for (let i = 0; i < 4; i++) {
      const { sentence } = current(w, jaLevel, 'ja');
      for (const [k, reading] of (sentence.readings ?? []).entries()) {
        if (!reading) continue;
        const cell = w.findAll('.sentence-line > .chunk')[k]!;
        const inOption = options(w).find((o) => o.get('.main').text() === sentence.chunks[k]);
        const sub = cell.find('.sub').exists() ? cell.get('.sub') : inOption?.get('.sub');
        expect(sub?.text()).toBe(reading);
      }
      await solve(w, jaLevel, 'ja');
      if (w.find('[data-testid="result"]').exists()) break;
    }
    w.unmount();
  });

  it('khối bị che lộ ra (có かな) khi làm đúng', async () => {
    // Math.random = 0: câu 水をのみます lên đầu (xáo đảo hai câu), che khối đầu (水を, đọc みずを)
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const level: Level = { id: 'ja-x-blank', game: 'blank', sentences: ['ja-s-neko-imasu', 'ja-s-mizu-nomimasu'] };
    const w = mountView(level, 'ja');
    random.mockRestore();
    const { sentence, answer } = current(w, level, 'ja');
    expect(answer).toBe('水を');
    // Giữ lượt đọc lại để thấy chỗ trống đã điền
    let release!: () => void;
    audio.mock!.speaker.say.mockImplementationOnce(() => new Promise<void>((r) => (release = r)));
    await optionOf(w, answer).trigger('click');
    const gap = w.get('[data-testid="blank-gap"]');
    expect(gap.classes()).toContain('filled');
    expect(gap.get('.main').text()).toBe(answer);
    expect(gap.get('.sub').text()).toBe(sentence.readings![0]);
    expect(w.get('[data-testid="blank-replay"]').attributes('disabled')).toBeDefined();
    release();
    await flushPromises();
    w.unmount();
  });

  it('màn không có câu thì về lại ngay, không ghi sao', () => {
    const w = mountView({ id: 'en-x-blank', game: 'blank', sentences: [] });
    expect(w.emitted('exit')).toHaveLength(1);
    expect(w.emitted('finish')).toBeUndefined();
    expect(w.find('[data-testid="blank-replay"]').exists()).toBe(false);
    w.unmount();
  });
});

describe('BlankView: đợt của màn trùm (prop wave, phase-2 design §5.2)', () => {
  it('ít câu hơn, Bóng Quên che hình minh hoạ; xong đợt không đọc lời khen của màn', async () => {
    settings.ageGroup = 'choi';
    const w = mount(BlankView, {
      props: { deck: decks.en, level: enLevel, wave: { rounds: 2, noPictures: true } },
      attachTo: document.body,
    });
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuemax')).toBe('2');
    expect(w.find('.prompt .emoji').exists()).toBe(false);
    for (let i = 0; i < 2; i++) await solve(w);
    expect(w.emitted('finish')).toHaveLength(1);
    expect(said().flat()).not.toContainEqual({ lang: 'vi', text: phrases.roundWin });
    w.unmount();
  });
});
