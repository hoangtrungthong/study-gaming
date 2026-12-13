import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import {
  decks,
  dialogueFiles,
  phrases,
  showDraftRegions,
  type Deck,
  type Dialogue,
  type Level,
  type Subject,
} from '@study/content';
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

const { default: DialogView } = await import('./DialogView.vue');

const fileOf = (subject: Subject) => dialogueFiles[subject]!;
const levelOf = (subject: Subject): Level => ({
  id: `${subject}-r9-l1`,
  game: 'dialog',
  dialogues: fileOf(subject).dialogues.map((d) => d.id),
});

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  hints.value = START_HINTS;
  audio.mock!.said.length = 0;
  audio.mock!.speaker.say.mockClear();
  audio.mock!.speaker.stop.mockClear();
  // File lời thoại còn `draft`: chỉ chơi được ở bản xem trước
  showDraftRegions(true);
});
afterEach(() => showDraftRegions(false));

const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;

function mountView(props: { deck?: Deck; level?: Level } = {}) {
  return mount(DialogView, { props: { deck: props.deck ?? decks.en, level: props.level ?? levelOf('en') } });
}

/** Lời thoại đang hiện (theo chữ của lời nhân vật). */
function current(w: VueWrapper, subject: Subject = 'en'): Dialogue {
  const line = w.get('[data-testid="dialog-line"] .line').text();
  return fileOf(subject).dialogues.find((d) => d.line === line)!;
}

/** Vị trí câu đáp đúng / một câu sai trên màn, nhận ra theo tên đọc (hình) hoặc chữ. */
function choiceIndex(w: VueWrapper, subject: Subject, correct: boolean): number {
  const d = current(w, subject);
  const tiles = w.findAll('[data-testid^="dialog-choice-"]');
  return tiles.findIndex((t, i) => {
    const label = t.attributes('aria-label');
    const c = d.choices.find((x) =>
      label ? label === `Hình ${i + 1}: ${x.textVi}` : t.get('.text').text() === x.text,
    )!;
    return c.correct === correct;
  });
}

async function solveRound(w: VueWrapper, subject: Subject = 'en') {
  await w.get(`[data-testid="dialog-choice-${choiceIndex(w, subject, true)}"]`).trigger('click');
  await w.get('[data-testid="dialog-next"]').trigger('click');
  await flushPromises();
}

describe('DialogView', () => {
  it('đọc hướng dẫn rồi lời nhân vật; sai thì mờ và nghe lại; đúng thì đọc lại câu đáp, sang lượt sau', async () => {
    const w = mountView();
    expect(w.get('h2').text()).toBe('Ai Nói Gì');
    const d = current(w);
    expect(w.get('[data-testid="dialog-speaker"]').text()).toBe('Cô Lily');
    expect(w.get('[data-testid="dialog-line"] .line').attributes('lang')).toBe('en');
    expect(w.get('[data-testid="dialog-line-vi"]').text()).toBe(d.lineVi);
    expect(said()[0]).toEqual([
      { lang: 'vi', text: phrases.dialogIntro },
      { lang: 'en', text: d.line },
      { lang: 'vi', text: d.lineVi, translation: true },
    ]);
    // Chồi: 3 câu đáp, hình + chữ
    expect(w.findAll('.choice')).toHaveLength(3);
    expect(w.findAll('.choice .emoji')).toHaveLength(3);
    expect(w.findAll('.choice .text')).toHaveLength(3);
    expect(w.get('.choice').attributes('aria-label')).toBeUndefined();
    expect(w.text()).toContain('1/5');

    const wrong = choiceIndex(w, 'en', false);
    await w.get(`[data-testid="dialog-choice-${wrong}"]`).trigger('click');
    const wrongTile = w.get(`[data-testid="dialog-choice-${wrong}"]`);
    expect(wrongTile.classes()).toEqual(expect.arrayContaining(['out', 'fb-shake']));
    expect(wrongTile.attributes('disabled')).toBeDefined();
    expect(lastSaid()).toEqual([
      { lang: 'vi', text: phrases.wrong },
      { lang: 'en', text: d.line },
      { lang: 'vi', text: d.lineVi, translation: true },
    ]);

    await w.get('[data-testid="dialog-replay"]').trigger('click');
    expect(lastSaid()[0]).toEqual({ lang: 'en', text: d.line });

    expect(w.find('[data-testid="dialog-next"]').exists()).toBe(false);
    const right = choiceIndex(w, 'en', true);
    await w.get(`[data-testid="dialog-choice-${right}"]`).trigger('click');
    const answer = d.choices.find((c) => c.correct)!;
    expect(w.get(`[data-testid="dialog-choice-${right}"]`).classes()).toEqual(
      expect.arrayContaining(['right', 'fb-bounce']),
    );
    expect(w.get('[data-testid="dialog-reply"]').text()).toContain(answer.text);
    expect(w.get('[data-testid="dialog-reply"]').text()).toContain(answer.textVi);
    expect(lastSaid()).toEqual([
      { lang: 'vi', text: phrases.correct },
      { lang: 'en', text: answer.text },
      { lang: 'vi', text: answer.textVi, translation: true },
    ]);
    expect(w.get('[data-testid="dialog-hint"]').attributes('disabled')).toBeDefined();

    audio.mock!.speaker.stop.mockClear();
    await w.get('[data-testid="dialog-next"]').trigger('click');
    await flushPromises();
    expect(w.text()).toContain('2/5');
    expect(current(w).id).not.toBe(d.id);
    expect(w.findAll('.choice.out')).toHaveLength(0);
    expect(lastSaid()[0]).toEqual({ lang: 'en', text: current(w).line });
  });

  it('chơi hết thì phát kết quả với id lời thoại, đọc lời khen; chơi lại được', async () => {
    const w = mountView();
    const first = current(w).id;
    await w.get(`[data-testid="dialog-choice-${choiceIndex(w, 'en', false)}"]`).trigger('click');
    for (let i = 0; i < 5; i++) await solveRound(w);

    expect(w.find('[data-testid="result"]').exists()).toBe(true);
    expect(w.text()).toContain('chọn nhầm 1 lần');
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toMatchObject({ levelId: 'en-r9-l1', game: 'dialog', stars: 2, usedHint: false, wrong: [first] });
    expect(result.firstTry).toHaveLength(4);
    expect(result.firstTry).not.toContain(first);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.roundWin }]);

    await w.get('[data-testid="result"] .primary').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    expect(w.text()).toContain('1/5');
    expect(lastSaid()[0]).toEqual({ lang: 'vi', text: phrases.dialogIntro });
  });

  it('Đèn Pin loại một câu sai, tối đa 2 sao; Mầm chỉ hiện hình, 2 câu đáp, nhãn đọc bằng tiếng Việt', async () => {
    settings.ageGroup = 'mam';
    const w = mountView();
    expect(w.classes()).toEqual(expect.arrayContaining(['age-mam', 'little']));
    expect(w.findAll('.choice')).toHaveLength(2);
    expect(w.find('.choice .text').exists()).toBe(false);
    expect(w.findAll('.choice .emoji')).toHaveLength(2);
    expect(w.get('.choice').attributes('aria-label')).toMatch(/^Hình 1: /);
    expect(w.text()).toContain('1/4');

    await w.get('[data-testid="dialog-hint"]').trigger('click');
    expect(hints.value).toBe(START_HINTS - 1);
    expect(w.findAll('.choice.out')).toHaveLength(1);
    expect(w.get('[data-testid="dialog-hint"]').attributes('disabled')).toBeDefined();
    for (let i = 0; i < 4; i++) await solveRound(w);
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toMatchObject({ usedHint: true, stars: 2 });
  });

  it('Cây chỉ hiện chữ, tối đa 4 câu đáp; ẩn tiếng Việt thì không hiện dòng dịch', async () => {
    settings.ageGroup = 'cay';
    settings.showVietnamese = false;
    const w = mountView();
    expect(w.find('.choice .emoji').exists()).toBe(false);
    expect(w.findAll('.choice .text')).toHaveLength(3);
    expect(w.find('[data-testid="dialog-line-vi"]').exists()).toBe(false);
    expect(w.text()).toContain('1/6');
    await w.get(`[data-testid="dialog-choice-${choiceIndex(w, 'en', true)}"]`).trigger('click');
    expect(w.find('[data-testid="dialog-reply"] .vi').exists()).toBe(false);
  });

  it('tiếng Nhật: hiện cách đọc của câu có kanji, giọng đọc theo かな', async () => {
    const level: Level = { id: 'ja-r9-l1', game: 'dialog', dialogues: ['ja-dlg-tabemasu'] };
    const w = mountView({ deck: decks.ja, level });
    const d = current(w, 'ja');
    expect(w.get('[data-testid="dialog-speaker"]').text()).toBe('Ông Haru');
    expect(w.get('[data-testid="dialog-line"] .reading').text()).toBe(d.reading);
    expect(said()[0]![1]).toEqual({ lang: 'ja', text: d.reading });
    expect(w.findAll('.choice .reading').length).toBeGreaterThan(0);
    const right = choiceIndex(w, 'ja', true);
    await w.get(`[data-testid="dialog-choice-${right}"]`).trigger('click');
    const answer = d.choices.find((c) => c.correct)!;
    expect(lastSaid()[1]).toEqual({ lang: 'ja', text: answer.reading });
  });

  it('file lời thoại còn draft ở bản thường, hoặc màn không có lời thoại: báo chưa có, không đọc, không Đèn Pin', () => {
    showDraftRegions(false);
    const w = mountView();
    expect(w.find('[data-testid="dialog-empty"]').exists()).toBe(true);
    expect(w.find('[data-testid="dialog-hint"]').exists()).toBe(false);
    expect(w.find('[data-testid="dialog-replay"]').exists()).toBe(false);
    expect(said()).toEqual([]);

    showDraftRegions(true);
    const it = mountView({ deck: decks.it, level: { id: 'it-r9-l1', game: 'dialog', dialogues: ['it-dlg-x'] } });
    expect(it.find('[data-testid="dialog-empty"]').exists()).toBe(true);
  });

  it('nút quay về phát exit, gỡ màn thì dừng đọc', async () => {
    const w = mountView();
    await w.get('.back').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
    audio.mock!.speaker.stop.mockClear();
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });
});
