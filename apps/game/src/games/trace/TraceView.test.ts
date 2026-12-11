import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import {
  alphabet,
  decks,
  findLetterStrokes,
  letterById,
  letterSegments,
  loadLetterStrokes,
  phrases,
  type Level,
} from '@study/content';
import { defaultSettings, settings } from '../../settings';
import type { LevelResult } from '../result';
import type { Point } from '../kana/strokeMatch';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../../test/audioMock').createAudioMock>,
}));
vi.mock('../../audio', async () => {
  const { createAudioMock } = await import('../../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { default: TraceView } = await import('./TraceView.vue');

const level = alphabet.levels.find((l) => l.id === 'en-r1-abc1')!; // A, B
const letters = await loadLetterStrokes();
const strokesOf = (c: string) => findLetterStrokes(letters, c)!.strokes;
const vi_ = (text: string) => ({ lang: 'vi', text });
const en = (text: string) => ({ lang: 'en', text });
const said = () => audio.mock!.said;
const lastSaid = () => said().at(-1)!;
const far: Point[] = [
  [0, 109],
  [5, 100],
];

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  settings.ageGroup = 'hat';
  audio.mock!.said.length = 0;
  audio.mock!.speaker.stop.mockClear();
});
afterEach(() => vi.useRealTimers());

async function play(lvl: Level = level) {
  const w = mount(TraceView, { props: { deck: decks.en, level: lvl } });
  await vi.waitFor(() => expect(w.find('.trace').attributes('data-ready')).toBe('true'));
  return w;
}

const auto = (w: VueWrapper) => w.get('[data-testid="trace-auto-stroke"]').trigger('click');

async function draw(w: VueWrapper, pts: Point[]) {
  const board = w.get('[data-testid="trace-board"]');
  vi.spyOn(board.element, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 109,
    height: 109,
  } as DOMRect);
  await board.trigger('pointerdown', { clientX: pts[0]![0], clientY: pts[0]![1], pointerId: 1 });
  for (const p of pts.slice(1)) await board.trigger('pointermove', { clientX: p[0], clientY: p[1], pointerId: 1 });
  await board.trigger('pointerup', { pointerId: 1 });
}

async function finishShape(w: VueWrapper, c: string) {
  for (let n = 0; n < strokesOf(c).length; n++) await auto(w);
}

describe('TraceView (Tô Chữ)', () => {
  it('đọc hướng dẫn rồi "A … apple"; hiện chữ hoa A, 4 hình (A a B b), bảng 109', async () => {
    const w = await play();
    expect(said()[0]).toEqual([vi_(phrases.traceIntro), ...letterSegments(letterById('A')!)]);
    expect(w.get('h2').text()).toBe('Tô Chữ');
    expect(w.get('[data-testid="trace-char"]').text()).toBe('A');
    expect(w.get('[data-testid="trace-char"]').attributes('lang')).toBe('en');
    expect(w.text()).toContain('1/4');
    expect(w.findAll('.guide')).toHaveLength(strokesOf('A').length);
    expect(w.get('[data-testid="trace-board"]').attributes('viewBox')).toBe('0 0 109 109');
    // Hạt: luôn có mũi tên
    expect(w.find('.next').exists()).toBe(true);
  });

  it('gỡ màn trước khi nạp xong thì không đọc gì', async () => {
    const w = mount(TraceView, { props: { deck: decks.en, level } });
    w.unmount();
    await flushPromises();
    expect(said()).toEqual([]);
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('xong chữ hoa: đọc tên chữ + nhắc tô chữ thường; xong chữ thường: hiện 🍎 apple, đọc "A … apple", sang B', async () => {
    const w = await play();
    vi.useFakeTimers();
    await finishShape(w, 'A');
    expect(lastSaid()).toEqual([en('A'), vi_(phrases.traceLower)]);
    expect(w.find('.cheer').exists()).toBe(true);
    expect(w.find('[data-testid="trace-word"]').exists()).toBe(false);
    expect(w.get('[data-testid="trace-auto-stroke"]').attributes('disabled')).toBeDefined();
    vi.advanceTimersByTime(1600);
    await flushPromises();
    expect(w.get('[data-testid="trace-char"]').text()).toBe('a');

    await finishShape(w, 'a');
    expect(lastSaid()).toEqual(letterSegments(letterById('A')!));
    expect(w.get('[data-testid="trace-word"] [data-emoji]').attributes('data-emoji')).toBe('🍎');
    expect(w.get('[data-testid="trace-word"]').text()).toContain('apple');
    vi.advanceTimersByTime(1600);
    await flushPromises();
    expect(w.get('[data-testid="trace-char"]').text()).toBe('B');
    expect(lastSaid()).toEqual(letterSegments(letterById('B')!));
    expect(w.text()).toContain('3/4');
  });

  it('vẽ sai: Tomo nhắc, nét đỏ mờ; sai 2 lần một nét thì nét mẫu tự nháy rồi tắt', async () => {
    const w = await play();
    vi.useFakeTimers();
    await draw(w, far);
    expect(lastSaid()).toEqual([vi_(phrases.traceWrong)]);
    expect(w.find('.fading').exists()).toBe(true);
    expect(w.find('[data-testid="trace-hint-stroke"]').exists()).toBe(false);
    vi.advanceTimersByTime(500);
    await flushPromises();
    expect(w.find('.fading').exists()).toBe(false);
    await draw(w, far);
    expect(w.find('[data-testid="trace-hint-stroke"]').exists()).toBe(true);
    vi.advanceTimersByTime(1400);
    await flushPromises();
    expect(w.find('[data-testid="trace-hint-stroke"]').exists()).toBe(false);
    // Vẽ đúng sau đó: sang nét 2
    await draw(w, strokesOf('A')[0]!);
    expect(w.get('.start-num').text()).toBe('2');
  });

  it('ngón thứ hai chạm bảng khi đang vẽ không chen vào nét; thả ngón đó không nộp nét', async () => {
    const w = await play();
    const board = w.get('[data-testid="trace-board"]');
    vi.spyOn(board.element, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 109,
      height: 109,
    } as DOMRect);
    const s1 = strokesOf('A')[0]!;
    await board.trigger('pointerdown', { clientX: s1[0]![0], clientY: s1[0]![1], pointerId: 1 });
    await board.trigger('pointerdown', { clientX: 100, clientY: 5, pointerId: 2 });
    await board.trigger('pointermove', { clientX: 100, clientY: 5, pointerId: 2 });
    await board.trigger('pointerup', { pointerId: 2 });
    await board.trigger('pointercancel', { pointerId: 2 });
    expect(w.find('.drawing').exists()).toBe(true);
    for (const p of s1.slice(1)) await board.trigger('pointermove', { clientX: p[0], clientY: p[1], pointerId: 1 });
    await board.trigger('pointerup', { pointerId: 1 });
    expect(w.get('.start-num').text()).toBe('2');
    expect(said().some((s) => s[0]?.text === phrases.traceWrong)).toBe(false);
  });

  it('đang khen thì nút xem thứ tự nét khoá; rời màn giữa lúc khen thì lời khen cũ không chuyển hình', async () => {
    const w = await play();
    vi.useFakeTimers();
    await finishShape(w, 'A');
    expect(w.get('[data-testid="trace-replay"]').attributes('disabled')).toBeDefined();
    w.unmount();
    vi.advanceTimersByTime(1600);
    await flushPromises();
    expect(lastSaid()).toEqual([en('A'), vi_(phrases.traceLower)]);
  });

  it('nhóm Cây: mũi tên chỉ hiện sau khi vẽ sai', async () => {
    settings.ageGroup = 'cay';
    const w = await play();
    expect(w.find('.next').exists()).toBe(false);
    await draw(w, far);
    expect(w.find('.next').exists()).toBe(true);
  });

  it('chấm của i: một lần chạm vào chấm (không kéo) là xong', async () => {
    const w = await play({ id: 'en-r1-abcx', game: 'trace', letters: ['I'] });
    await finishShape(w, 'I');
    await vi.waitFor(() => expect(w.get('[data-testid="trace-char"]').text()).toBe('i'), { timeout: 3000 });
    await auto(w);
    await draw(w, [[54.5, 30]]);
    await vi.waitFor(() => expect(w.find('[data-testid="result"]').exists()).toBe(true), { timeout: 3000 });
  });

  it('xem thứ tự nét chạy hoạt ảnh rồi tắt', async () => {
    const w = await play();
    vi.useFakeTimers();
    await w.get('[data-testid="trace-replay"]').trigger('click');
    expect(w.findAll('.replay-stroke')).toHaveLength(strokesOf('A').length);
    vi.advanceTimersByTime(700 * (strokesOf('A').length + 1));
    await flushPromises();
    expect(w.findAll('.replay-stroke')).toHaveLength(0);
  });

  it('tô hết: đọc chữ cuối + lời khen, phát kết quả theo id en-letter-*; chữ có nét sai không vào firstTry; chơi lại', async () => {
    const w = await play();
    vi.useFakeTimers();
    await draw(w, far);
    for (const c of ['A', 'a', 'B']) {
      await finishShape(w, c);
      vi.advanceTimersByTime(1600);
      await flushPromises();
    }
    await finishShape(w, 'b');
    // Chữ cuối cũng được khen với hình từ ví dụ trước khi hiện bảng kết quả
    expect(lastSaid()).toEqual(letterSegments(letterById('B')!));
    expect(w.get('[data-testid="trace-word"] [data-emoji]').attributes('data-emoji')).toBe(letterById('B')!.word.emoji);
    expect(w.emitted('finish')).toBeUndefined();
    vi.advanceTimersByTime(1600);
    await flushPromises();
    expect(lastSaid()).toEqual([vi_(phrases.roundWin)]);
    const result = w.emitted('finish')![0]![0] as LevelResult;
    expect(result).toEqual({
      levelId: 'en-r1-abc1',
      game: 'trace',
      stars: 2,
      firstTry: ['en-letter-b'],
      wrong: ['en-letter-a'],
      usedHint: false,
    });
    await w.get('[data-testid="result"] button').trigger('click');
    expect(w.get('[data-testid="trace-char"]').text()).toBe('A');
    expect(lastSaid()[0]).toEqual(vi_(phrases.traceIntro));
  });

  it('màn không có chữ: báo chưa có chữ; nút thoát phát exit', async () => {
    const w = await play({ id: 'en-r1-abcx', game: 'trace', letters: ['?'] });
    expect(w.text()).toContain('Màn này chưa có chữ để tô.');
    expect(said()[0]).toEqual([vi_(phrases.traceIntro)]);
    await w.get('.back').trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
  });
});
