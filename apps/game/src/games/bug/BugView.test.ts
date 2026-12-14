import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { bugFile, decks, phrases, type BugSnippet, type Level } from '@study/content';
import { defaultSettings, settings } from '../../settings';
import { hints, START_HINTS } from '../hints';
import type { LevelResult } from '../result';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../../test/audioMock').createAudioMock>,
}));
vi.mock('../../audio', async () => {
  const { createAudioMock } = await import('../../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: BugView } = await import('./BugView.vue');

// Chưa vùng nào có màn Săn Bọ (nội dung chờ tầng IT sau, P2-Q17): test dùng màn dựng từ đoạn mẫu
const all = bugFile.snippets.map((s) => s.id);
const levelOf = (snippets: string[], id = 'it-r9-l1'): Level => ({ id, game: 'bug', snippets });

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  hints.value = START_HINTS;
  audio.mock!.said.length = 0;
  audio.mock!.speaker.say.mockClear();
  audio.mock!.speaker.stop.mockClear();
});

const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;
const vi_ = (text: string) => ({ lang: 'vi', text });
const line = (w: VueWrapper, n: number) => w.get(`[data-testid="bug-line-${n}"]`);

function mountView(level: Level = levelOf(all)) {
  return mount(BugView, { props: { deck: decks.it, level } });
}

/** Đoạn đang hiện: nhận theo dòng 1 (dòng đầu của các đoạn mẫu khác nhau). */
function current(w: VueWrapper): BugSnippet {
  const first = line(w, 1).attributes('aria-label')!;
  return bugFile.snippets.find((s) => first === `Dòng 1: ${s.lines[0]!.trim()}`)!;
}

async function solveRound(w: VueWrapper) {
  await line(w, current(w).bugLine).trigger('click');
  await w.get('[data-testid="bug-next"]').trigger('click');
  await flushPromises();
}

describe('BugView', () => {
  it('hiện code thành chữ có số dòng, dòng trống không chạm được; Tomo đọc lời dặn', () => {
    const sample = bugFile.snippets[0]!;
    const w = mountView(levelOf([sample.id]));
    expect(w.get('h2').text()).toBe('Săn Bọ');
    expect(said()[0]).toEqual([vi_(phrases.bugIntro)]);
    expect(w.get('[data-testid="bug-ask"] .say').text()).toBe(phrases.bugIntro);
    const code = w.get('[data-testid="bug-code"]');
    expect(code.element.tagName).toBe('OL');
    expect(code.attributes('translate')).toBe('no');
    expect(code.findAll('li')).toHaveLength(sample.lines.length);
    // Thụt lề giữ nguyên trong chữ của dòng
    expect(line(w, 2).get('code').element.textContent).toBe(sample.lines[1]);
    expect(line(w, 2).get('.num').text()).toBe('2');
    expect(line(w, 2).attributes('aria-label')).toBe(`Dòng 2: ${sample.lines[1]!.trim()}`);
    // Dòng 3 của đoạn mẫu 1 là dòng trống
    expect(w.find('[data-testid="bug-line-3"]').exists()).toBe(false);
    expect(code.findAll('li')[2]!.find('.blank').exists()).toBe(true);
    expect(w.text()).toContain('1/1');
  });

  it('code có thẻ HTML vẫn hiện thành chữ, không thành thẻ', () => {
    const html = '<b id="x">hi</b>';
    const kept = bugFile.snippets[0]!.lines[0]!;
    bugFile.snippets[0]!.lines[0] = html;
    try {
      const w = mountView(levelOf([bugFile.snippets[0]!.id]));
      expect(line(w, 1).get('code').text()).toBe(html);
      expect(w.find('#x').exists()).toBe(false);
    } finally {
      bugFile.snippets[0]!.lines[0] = kept;
    }
  });

  it('chạm sai: dòng mờ, khoá, Tomo nhắc; chạm đúng: Tomo khen và đọc giải thích, có nút Tiếp', async () => {
    const sample = bugFile.snippets[0]!;
    const w = mountView(levelOf([sample.id]));
    await line(w, 1).trigger('click');
    expect(line(w, 1).classes()).toEqual(expect.arrayContaining(['out', 'fb-shake']));
    expect(line(w, 1).attributes('disabled')).toBeDefined();
    expect(lastSaid()).toEqual([vi_(phrases.bugWrong)]);
    expect(w.find('[data-testid="bug-next"]').exists()).toBe(false);

    await w.get('[data-testid="bug-replay"]').trigger('click');
    expect(lastSaid()).toEqual([vi_(phrases.bugIntro)]);

    const focused = vi.spyOn(HTMLElement.prototype, 'focus');
    await line(w, sample.bugLine).trigger('click');
    expect(line(w, sample.bugLine).classes()).toEqual(expect.arrayContaining(['right', 'fb-bounce']));
    expect(lastSaid()).toEqual([vi_(phrases.correct), vi_(sample.explainVi)]);
    expect(w.get('[data-testid="bug-explain"] .say').text()).toBe(sample.explainVi);
    // Dòng vừa chạm bị khoá: focus sang nút Tiếp
    await flushPromises();
    expect(focused.mock.contexts.at(-1)).toBe(w.get('[data-testid="bug-next"]').element);
    focused.mockRestore();
    expect(w.find('[data-testid="bug-ask"]').exists()).toBe(false);
    // Đã giải: mọi dòng khoá, Đèn Pin tắt
    expect(line(w, 4).attributes('disabled')).toBeDefined();
    expect(w.get('[data-testid="bug-hint"]').attributes('disabled')).toBeDefined();
    // Nghe lại đọc lời giải thích
    await w.get('[data-testid="bug-replay"]').trigger('click');
    expect(lastSaid()).toEqual([vi_(sample.explainVi)]);
  });

  it('chơi hết thì phát kết quả, đọc lời khen sau khi màn gỡ, chơi lại được', async () => {
    const w = mountView();
    // Chồi: 4 đoạn mỗi lượt
    expect(w.text()).toContain('1/4');
    const first = current(w);
    await line(w, first.bugLine === 1 ? 2 : 1).trigger('click');
    await solveRound(w);
    expect(w.text()).toContain('2/4');
    expect(lastSaid()).toEqual([vi_(phrases.bugIntro)]);
    for (let i = 0; i < 2; i++) await solveRound(w);
    await line(w, current(w).bugLine).trigger('click');
    audio.mock!.speaker.stop.mockClear();
    await w.get('[data-testid="bug-next"]').trigger('click');
    await flushPromises();

    expect(w.find('[data-testid="result"]').exists()).toBe(true);
    expect(w.text()).toContain('Bạn bắt được 4 con bọ, chạm nhầm 1 lần.');
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toMatchObject({ levelId: 'it-r9-l1', game: 'bug', stars: 2, usedHint: false, wrong: [first.id] });
    expect(result.firstTry).toHaveLength(3);
    expect(result.firstTry).not.toContain(first.id);
    expect(lastSaid()).toEqual([vi_(phrases.roundWin)]);
    expect(w.find('[data-testid="bug-replay"]').exists()).toBe(false);
    expect(w.find('[data-testid="bug-hint"]').exists()).toBe(false);

    await w.get('[data-testid="result"] .primary').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    expect(w.text()).toContain('1/4');
    expect(lastSaid()).toEqual([vi_(phrases.bugIntro)]);
    expect(w.findAll('.line.out')).toHaveLength(0);
  });

  it('Đèn Pin loại bớt dòng không lỗi, tối đa 2 sao; hết Đèn Pin thì Tomo báo hết', async () => {
    const sample = bugFile.snippets[0]!;
    const w = mountView(levelOf([sample.id]));
    // Đoạn mẫu 1: dòng có code không lỗi là 1, 4 → Đèn Pin loại 1 dòng, chừa dòng sai còn lại (không lộ đáp án)
    await w.get('[data-testid="bug-hint"]').trigger('click');
    expect(hints.value).toBe(START_HINTS - 1);
    expect(lastSaid()).toEqual([vi_(phrases.hint)]);
    expect(w.findAll('.line.out')).toHaveLength(1);
    expect(line(w, sample.bugLine).classes()).not.toContain('out');
    expect(w.get('[data-testid="bug-hint"]').attributes('disabled')).toBeDefined();

    await line(w, sample.bugLine).trigger('click');
    await w.get('[data-testid="bug-next"]').trigger('click');
    await flushPromises();
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toMatchObject({ usedHint: true, stars: 2, firstTry: [sample.id], wrong: [] });
  });

  it('hết Đèn Pin: Tomo báo hết, không loại dòng nào', async () => {
    hints.value = 0;
    const w = mountView(levelOf([bugFile.snippets[0]!.id]));
    await w.get('[data-testid="bug-hint"]').trigger('click');
    expect(lastSaid()).toEqual([vi_(phrases.noHints)]);
    expect(w.findAll('.line.out')).toHaveLength(0);
  });

  it('Cây 5 đoạn, Mầm 3 đoạn (class little)', () => {
    settings.ageGroup = 'cay';
    expect(mountView().text()).toContain('1/5');
    settings.ageGroup = 'mam';
    const w = mountView();
    expect(w.text()).toContain('1/3');
    expect(w.classes()).toEqual(expect.arrayContaining(['age-mam', 'little']));
  });

  it('màn không có đoạn code: báo chưa có, không đọc, không Đèn Pin; về đảo được', async () => {
    const w = mountView(levelOf(['khong-co']));
    expect(w.get('[data-testid="bug-empty"] .say').text()).toBe('Màn này chưa có đoạn code.');
    expect(said()).toEqual([]);
    expect(w.find('[data-testid="bug-hint"]').exists()).toBe(false);
    expect(w.find('[data-testid="bug-replay"]').exists()).toBe(false);
    await w.get('[data-testid="game-back"]').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
  });

  it('gỡ màn thì ngừng đọc', () => {
    const w = mountView();
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });
});
