import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { decks, islandContent, phrases, regions, type Deck, type Level } from '@study/content';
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

const { default: TrueFalseView } = await import('./TrueFalseView.vue');

// Chưa có màn vùng nào dùng trò này (vùng mới xoay trò mới, phase-2 P2-Q23): mượn từ của một màn Nghe Chọn.
const items = regions.en.flatMap((r) => r.levels).find((l) => l.game === 'listen')!.items!;
const level: Level = { id: 'en-r1-l9', game: 'truefalse', items };

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  hints.value = START_HINTS;
  audio.mock!.said.length = 0;
  audio.mock!.speaker.say.mockClear();
  audio.mock!.speaker.stop.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;

/** Câu đang hỏi đúng hay sai, đọc từ lần đọc câu gần nhất (từ đang học + nghĩa được ghép). */
function truthOf(deck: Deck = decks.en): boolean {
  const run = [...said()]
    .reverse()
    .find((r) => r.some((s) => s.lang === deck.termLang) && r.some((s) => s.translation))!;
  const i = run.findIndex((s) => s.lang === deck.termLang);
  const [term, meaning] = [run[i]!.text, run[i + 1]!.text];
  return deck.items.some((x) => (x.reading ?? x.term) === term && x.meaningVi === meaning);
}

const btn = (w: VueWrapper, said: boolean) => w.get(`[data-testid="truefalse-${said}"]`);

function mountView(props: { deck?: Deck; level?: Level } = {}) {
  return mount(TrueFalseView, { props: { deck: props.deck ?? decks.en, level: props.level ?? level } });
}

async function solveRound(w: VueWrapper, deck: Deck = decks.en) {
  await btn(w, truthOf(deck)).trigger('click');
  await w.get('[data-testid="truefalse-next"]').trigger('click');
  await flushPromises();
}

/** Sự kiện con trỏ trên thẻ (jsdom không có PointerEvent: dựng sự kiện chuột mang tên pointer). */
async function pointer(w: VueWrapper, type: string, clientX: number) {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX });
  Object.defineProperty(e, 'isPrimary', { value: true });
  Object.defineProperty(e, 'pointerId', { value: 1 });
  w.get('[data-testid="truefalse-card"]').element.dispatchEvent(e);
  await w.vm.$nextTick();
}

async function swipe(w: VueWrapper, dx: number) {
  await pointer(w, 'pointerdown', 200);
  await pointer(w, 'pointermove', 200 + dx);
  await pointer(w, 'pointerup', 200 + dx);
}

describe('TrueFalseView', () => {
  it('đọc hướng dẫn rồi câu; chọn sai thì nút bị loại và đọc lại câu; chọn đúng thì hiện thẻ và sang câu sau', async () => {
    const w = mountView();
    expect(w.classes()).toContain('truefalse');
    expect(w.get('h2').text()).toBe('Đúng Sai Siêu Tốc');
    const first = said()[0]!;
    expect(first[0]).toEqual({ lang: 'vi', text: phrases.truefalseIntro });
    expect(first[1]).toEqual({ lang: 'en', text: w.get('[data-testid="truefalse-term"]').text() });
    expect(first[2]).toMatchObject({ lang: 'vi', translation: true });
    // Chồi: hình + nghĩa, 8 câu
    expect(w.get('[data-testid="truefalse-claim"]').text()).toContain(first[2]!.text);
    expect(w.find('[data-testid="truefalse-claim"] .emoji').exists()).toBe(true);
    expect(w.text()).toContain('1/8');
    const statement = first.slice(1);

    const truth = truthOf();
    await btn(w, !truth).trigger('click');
    expect(btn(w, !truth).classes()).toEqual(expect.arrayContaining(['out', 'fb-shake']));
    expect(btn(w, !truth).attributes('disabled')).toBeDefined();
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.wrong }, ...statement]);
    // Chỉ còn một nút: Đèn Pin không giúp gì, tắt để không tiêu phí
    expect(w.get('[data-testid="truefalse-hint"]').attributes('disabled')).toBeDefined();
    // Bấm lại nút đã loại (vd. vuốt lại cùng hướng): không có gì
    const before = said().length;
    await swipe(w, truth ? -100 : 100);
    expect(said()).toHaveLength(before);

    await w.get('[data-testid="truefalse-replay"]').trigger('click');
    expect(lastSaid()).toEqual(statement);

    expect(w.find('[data-testid="truefalse-next"]').exists()).toBe(false);
    await btn(w, truth).trigger('click');
    expect(btn(w, truth).classes()).toEqual(expect.arrayContaining(['right', 'fb-bounce']));
    expect(w.find('[data-testid="knowledge-card"]').exists()).toBe(true);
    // Thẻ kiến thức tự đọc từ và nghĩa thật
    expect(lastSaid()[0]).toEqual(statement[0]);
    expect(w.get('[data-testid="truefalse-hint"]').attributes('disabled')).toBeDefined();
    // Câu đã xong: thẻ không vuốt được nữa
    await pointer(w, 'pointerdown', 0);
    await pointer(w, 'pointermove', 300);
    expect(w.get('[data-testid="truefalse-card"]').attributes('style')).toBeUndefined();

    audio.mock!.speaker.stop.mockClear();
    await w.get('[data-testid="truefalse-next"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="knowledge-card"]').exists()).toBe(false);
    expect(w.text()).toContain('2/8');
    expect(w.findAll('.answer.out')).toHaveLength(0);
    // Câu mới được đọc SAU khi thẻ cũ gỡ (thẻ gỡ gọi stop), nên không bị cắt
    const stopOrder = Math.max(...audio.mock!.speaker.stop.mock.invocationCallOrder);
    expect(audio.mock!.speaker.say.mock.invocationCallOrder.at(-1)!).toBeGreaterThan(stopOrder);
    expect(lastSaid()).toHaveLength(2);
  });

  it('vuốt phải là Đúng, vuốt trái là Sai; thẻ đi theo tay và báo hướng; vuốt ngắn thì về chỗ', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const w = mountView();
    const card = () => w.get('[data-testid="truefalse-card"]');
    await pointer(w, 'pointerdown', 200);
    await pointer(w, 'pointermove', 230);
    expect(card().attributes('style')).toContain('translateX(30px)');
    // Chưa đủ xa: chưa báo hướng
    expect(card().attributes('data-lean')).toBeUndefined();
    expect(card().classes()).toContain('dragging');
    await pointer(w, 'pointerup', 230);
    expect(card().attributes('style')).toBeUndefined();
    expect(w.find('.answer.out').exists()).toBe(false);

    const truth = truthOf();
    const dx = truth ? 120 : -120;
    await pointer(w, 'pointerdown', 200);
    await pointer(w, 'pointermove', 200 + dx);
    // Không giảm chuyển động: thẻ nghiêng theo hướng kéo; nút sắp chọn sáng lên
    expect(card().attributes('style')).toContain('rotate(');
    expect(card().attributes('data-lean')).toBe(String(truth));
    expect(btn(w, truth).classes()).toContain('lean');
    await pointer(w, 'pointerup', 200 + dx);
    expect(btn(w, truth).classes()).toContain('right');
    expect(w.find('[data-testid="truefalse-next"]').exists()).toBe(true);

    // Huỷ giữa chừng (trình duyệt cuộn trang): thẻ về chỗ
    await w.get('[data-testid="truefalse-next"]').trigger('click');
    await pointer(w, 'pointerdown', 200);
    await pointer(w, 'pointermove', 400);
    await pointer(w, 'pointercancel', 400);
    expect(card().attributes('style')).toBeUndefined();

    // Ngón 1 đang giữ thẻ, ngón 2 bấm nút đúng rồi "Tiếp": thẻ mới không lệch, vuốt vẫn chạy
    const t2 = truthOf();
    await pointer(w, 'pointerdown', 200);
    await pointer(w, 'pointermove', 260);
    await btn(w, t2).trigger('click');
    await w.get('[data-testid="truefalse-next"]').trigger('click');
    expect(card().attributes('style')).toBeUndefined();
    await swipe(w, truthOf() ? 120 : -120);
    expect(w.find('[data-testid="truefalse-next"]').exists()).toBe(true);
  });

  it('giảm chuyển động: thẻ chỉ trượt, không nghiêng', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const w = mountView();
    await pointer(w, 'pointerdown', 200);
    await pointer(w, 'pointermove', 100);
    expect(w.get('[data-testid="truefalse-card"]').attributes('style')).toContain('translateX(-100px)');
    expect(w.get('[data-testid="truefalse-card"]').attributes('style')).not.toContain('rotate');
    expect(w.get('[data-testid="truefalse-card"]').attributes('data-lean')).toBe('false');
  });

  it('chơi hết thì phát kết quả (từ sai vào thẻ ôn), đọc lời khen sau khi thẻ gỡ, chơi lại được', async () => {
    const w = mountView();
    const firstItem = decks.en.items.find((i) => i.term === w.get('[data-testid="truefalse-term"]').text())!;
    await btn(w, !truthOf()).trigger('click');
    for (let i = 0; i < 7; i++) await solveRound(w);
    await btn(w, truthOf()).trigger('click');
    audio.mock!.speaker.stop.mockClear();
    await w.get('[data-testid="truefalse-next"]').trigger('click');
    await flushPromises();

    expect(w.find('[data-testid="result"]').exists()).toBe(true);
    expect(w.text()).toContain('sai 1 lần');
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toMatchObject({ levelId: level.id, game: 'truefalse', stars: 2, usedHint: false });
    expect(result.wrong).toEqual([firstItem.id]);
    expect(result.firstTry).not.toContain(firstItem.id);
    expect(result.firstTry.length).toBeGreaterThan(0);
    expect(result).not.toHaveProperty('hinted');
    const stopOrder = Math.max(...audio.mock!.speaker.stop.mock.invocationCallOrder);
    expect(audio.mock!.speaker.say.mock.invocationCallOrder.at(-1)!).toBeGreaterThan(stopOrder);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.roundWin }]);

    await w.get('[data-testid="result"] .primary').trigger('click');
    await flushPromises();
    expect(w.find('[data-testid="result"]').exists()).toBe(false);
    expect(w.text()).toContain('1/8');
    expect(lastSaid()[0]).toEqual({ lang: 'vi', text: phrases.truefalseIntro });
  });

  it('Đèn Pin hiện nghĩa thật của từ, không được 3 sao, từ đúng nhờ Đèn Pin ghi riêng; hết Đèn Pin thì Tomo báo', async () => {
    settings.ageGroup = 'mam';
    const w = mountView();
    const term = w.get('[data-testid="truefalse-term"]').text();
    const item = decks.en.items.find((i) => i.term === term)!;
    await w.get('[data-testid="truefalse-hint"]').trigger('click');
    expect(hints.value).toBe(START_HINTS - 1);
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.hint }]);
    // Mầm chỉ nhìn hình: hình nghĩa thật có tên cho trình đọc màn hình
    expect(w.get('[data-testid="truefalse-reveal"] img').attributes('data-emoji')).toBe(item.emoji);
    expect(w.get('[data-testid="truefalse-reveal"] img').attributes('alt')).toBe(item.meaningVi);
    expect(w.get('[data-testid="truefalse-hint"]').attributes('disabled')).toBeDefined();

    await solveRound(w);
    expect(w.find('[data-testid="truefalse-reveal"]').exists()).toBe(false);
    hints.value = 0;
    await flushPromises();
    const before = said().length;
    await w.get('[data-testid="truefalse-hint"]').trigger('click');
    expect(said().slice(before)).toEqual([[{ lang: 'vi', text: phrases.noHints }]]);
    expect(w.find('[data-testid="truefalse-reveal"]').exists()).toBe(false);

    for (let i = 0; i < 5; i++) await solveRound(w);
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result.usedHint).toBe(true);
    expect(result.stars).toBe(2);
    expect(result.hinted).toEqual([item.id]);
    expect(result.firstTry).not.toContain(item.id);
  });

  it('Mầm chỉ hiện hình (có tên cho trình đọc màn hình), 6 câu, nút to', () => {
    settings.ageGroup = 'mam';
    const w = mountView();
    expect(w.classes()).toEqual(expect.arrayContaining(['age-mam', 'little']));
    expect(w.text()).toContain('1/6');
    const claim = w.get('[data-testid="truefalse-claim"]');
    expect(claim.find('.text').exists()).toBe(false);
    const meaning = said()[0]![2]!.text;
    expect(claim.get('img').attributes('alt')).toBe(meaning);
    // Hai nút có chữ cho bàn phím / trình đọc màn hình
    expect(btn(w, true).text()).toContain('Đúng');
    expect(btn(w, false).text()).toContain('Sai');
  });

  it('Cây chỉ hiện nghĩa; ẩn tiếng Việt thì quay về hình', async () => {
    settings.ageGroup = 'cay';
    const w = mountView();
    expect(w.classes()).not.toContain('little');
    expect(w.text()).toContain('1/10');
    const claim = () => w.get('[data-testid="truefalse-claim"]');
    expect(claim().find('.emoji').exists()).toBe(false);
    expect(claim().find('.text').exists()).toBe(true);
    settings.showVietnamese = false;
    await w.vm.$nextTick();
    expect(claim().find('.text').exists()).toBe(false);
    expect(claim().find('.emoji').exists()).toBe(true);
  });

  it('tắt tự đọc thì chọn đúng vẫn được khen một câu (tiếng Nhật)', async () => {
    settings.autoRead = false;
    const jaItems = regions.ja.flatMap((r) => r.levels).find((l) => l.game === 'listen')!.items!;
    const w = mountView({ deck: decks.ja, level: { id: 'ja-r1-l9', game: 'truefalse', items: jaItems } });
    await btn(w, truthOf(decks.ja)).trigger('click');
    expect(lastSaid()).toEqual([{ lang: 'vi', text: phrases.correct }]);
  });

  it('màn gộp cả đảo không gửi levelId; nút Về đảo phát exit', async () => {
    const all = islandContent('it', 'truefalse');
    const w = mountView({ deck: decks.it, level: all });
    for (let i = 0; i < 8; i++) await solveRound(w, decks.it);
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).not.toHaveProperty('levelId');
    expect(result.stars).toBe(3);
    await w.get('[data-testid="result"] .actions button:not(.primary)').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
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

describe('TrueFalseView: đợt của màn trùm (prop wave, phase-2 design §5.2)', () => {
  it('ít câu hơn, Bóng Quên che hình (chỉ chữ); xong đợt không đọc lời khen của màn', async () => {
    settings.ageGroup = 'mam';
    const w = mount(TrueFalseView, { props: { deck: decks.en, level, wave: { rounds: 2, noPictures: true } } });
    expect(w.get('[data-testid="game-progress"]').attributes('aria-valuemax')).toBe('2');
    expect(w.find('[data-testid="truefalse-claim"] .emoji').exists()).toBe(false);
    expect(w.find('[data-testid="truefalse-claim"] .text').exists()).toBe(true);
    await solveRound(w);
    await solveRound(w);
    expect(w.emitted('finish')).toHaveLength(1);
    expect(said().flat()).not.toContainEqual({ lang: 'vi', text: phrases.roundWin });
  });
});
