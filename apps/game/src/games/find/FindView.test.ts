import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { alphabet, decks, letterById, letterSegments, phrases, type Level } from '@study/content';
import { defaultSettings, settings } from '../../settings';
import { FEEDBACK_MS } from '../feedback';
import type { LevelResult } from '../result';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../../test/audioMock').createAudioMock>,
}));
vi.mock('../../audio', async () => {
  const { createAudioMock } = await import('../../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: FindView } = await import('./FindView.vue');
const { default: PictureView } = await import('../picture/PictureView.vue');

const lvl = (id: string) => alphabet.levels.find((l) => l.id === id)!;
const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;
const en = (text: string) => ({ lang: 'en', text });
const vi_ = (text: string) => ({ lang: 'vi', text });
const tr = (text: string) => ({ lang: 'vi', text, translation: true });

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  settings.ageGroup = 'hat';
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

const options = (w: VueWrapper, mode = 'find') => w.findAll(`[data-testid^="${mode}-option-"]`);
const letterOf = (o: { attributes: (k: string) => string | undefined }, mode = 'find') =>
  o.attributes('data-testid')!.slice(`${mode}-option-`.length);
/** Chữ đang hỏi: Tìm Chữ đọc "Find X" ở đoạn 2 của lời mời gần nhất có "Find". */
const asked = () => [...said()].reverse().find((s) => s[0]?.text === 'Find')![1]!.text;

async function chooseRight(w: VueWrapper, mode = 'find') {
  const answer = mode === 'find' ? asked() : w.get('[data-testid="picture-letter"]').text()[0]!;
  await w.get(`[data-testid="${mode}-option-${answer}"]`).trigger('click');
  vi.advanceTimersByTime(FEEDBACK_MS);
  await flushPromises();
  return answer;
}

describe('Tìm Chữ', () => {
  it('mời "Find X" + dòng dịch; nhóm đầu 2 ô chữ hoa; HUD có Nghe lại', async () => {
    const w = mount(FindView, { props: { deck: decks.en, level: lvl('en-r1-abc2') } });
    expect(w.get('h2').text()).toBe('Tìm Chữ');
    expect(said()[0]).toEqual([en('Find'), en(asked()), tr(phrases.findIntro)]);
    expect(
      options(w)
        .map((o) => o.text())
        .sort(),
    ).toEqual(['A', 'B']);
    expect(w.get('.glyph').attributes('lang')).toBe('en');
    await w.get('[data-testid="find-replay"]').trigger('click');
    expect(lastSaid()).toEqual(said()[0]);
  });

  it('sai: ✗, Tomo nhắc + đọc lại lời mời; sai lần 2 thì chữ đúng sáng lên; đúng: đọc "X … word" rồi sang lượt sau', async () => {
    const w = mount(FindView, { props: { deck: decks.en, level: lvl('en-r1-abc5') } }); // C, D; đã học A–D
    expect(options(w)).toHaveLength(3);
    const answer = asked();
    const wrongs = options(w).filter((o) => letterOf(o) !== answer);
    await wrongs[0]!.trigger('click');
    expect(lastSaid()).toEqual([vi_(phrases.wrong), en('Find'), en(answer), tr(phrases.findIntro)]);
    expect(wrongs[0]!.find('[data-feedback="wrong"]').exists()).toBe(true);
    expect(w.find('.option.reveal').exists()).toBe(false);
    await wrongs[1]!.trigger('click');
    expect(w.get('.option.reveal').attributes('data-testid')).toBe(`find-option-${answer}`);
    await w.get(`[data-testid="find-option-${answer}"]`).trigger('click');
    expect(lastSaid()).toEqual(letterSegments(letterById(answer)!));
    // Đang khen: "Nghe lại" khoá để không cắt lời khen
    expect(w.get('[data-testid="find-replay"]').attributes('disabled')).toBeDefined();
    expect(w.text()).toContain('1/4');
    vi.advanceTimersByTime(FEEDBACK_MS);
    await flushPromises();
    expect(w.text()).toContain('2/4');
    expect(w.find('.option.reveal').exists()).toBe(false);
    expect(lastSaid()[0]).toEqual(en('Find'));
  });

  it('chơi hết: kết quả theo id en-letter-*, lời khen; chơi lại từ đầu', async () => {
    const w = mount(FindView, { props: { deck: decks.en, level: lvl('en-r1-abc2') } });
    for (let k = 0; k < 4; k++) await chooseRight(w);
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toMatchObject({ levelId: 'en-r1-abc2', game: 'find', stars: 3, wrong: [], usedHint: false });
    expect(result.firstTry.sort()).toEqual(['en-letter-a', 'en-letter-b']);
    expect(lastSaid()).toEqual([vi_(phrases.roundWin)]);
    await w.get('[data-testid="result"] button').trigger('click');
    expect(w.text()).toContain('1/4');
    expect(options(w)).toHaveLength(2);
  });

  it('lượt chữ thường (AB-Q4): ô hiện chữ thường', async () => {
    const w = mount(FindView, { props: { deck: decks.en, level: lvl('en-r1-abc40') } });
    for (const o of options(w)) expect(o.text()).toBe(letterOf(o).toLowerCase());
  });

  it('chạm lại ô đã sai / sau khi đúng thì bỏ qua; rời màn giữa lúc khen thì không sang lượt', async () => {
    const w = mount(FindView, { props: { deck: decks.en, level: lvl('en-r1-abc2') } });
    const answer = asked();
    await w.get(`[data-testid="find-option-${answer}"]`).trigger('click');
    const count = said().length;
    await w.get(`[data-testid="find-option-${answer}"]`).trigger('click');
    expect(said()).toHaveLength(count);
    w.unmount();
    vi.advanceTimersByTime(FEEDBACK_MS);
    await flushPromises();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
    expect(said()).toHaveLength(count);
  });

  it('màn không có chữ: báo chưa có chữ, không đọc; thoát phát exit', async () => {
    const level: Level = { id: 'en-r1-abcx', game: 'find', letters: ['?'] };
    const w = mount(FindView, { props: { deck: decks.en, level } });
    expect(w.text()).toContain('Màn này chưa có chữ.');
    expect(said()).toEqual([]);
    expect(w.find('[data-testid="find-replay"]').exists()).toBe(false);
    await w.get('.back').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
  });
});

describe('Chữ và Hình', () => {
  it('chữ to "Aa", mời "A is for apple" + dòng dịch; ô là hình, nhãn nghĩa tiếng Việt; đúng thì kết quả game picture', async () => {
    const w = mount(PictureView, { props: { deck: decks.en, level: lvl('en-r1-abc3') } });
    expect(w.get('h2').text()).toBe('Chữ và Hình');
    const big = w.get('[data-testid="picture-letter"]').text();
    const letter = letterById(big[0]!)!;
    expect(big).toBe(`${letter.upper}${letter.lower}`);
    expect(said()[0]).toEqual([en(letter.upper), en('is for'), en(letter.word.term), tr(phrases.pictureIntro)]);
    const opt = w.get(`[data-testid="picture-option-${letter.upper}"]`);
    expect(opt.get('[data-emoji]').attributes('data-emoji')).toBe(letter.word.emoji);
    expect(opt.attributes('aria-label')).toBe(letter.word.meaningVi);
    for (let k = 0; k < 4; k++) await chooseRight(w, 'picture');
    expect((w.emitted('finish')![0]![0] as LevelResult).game).toBe('picture');
    await w.get('.back').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
  });
});
