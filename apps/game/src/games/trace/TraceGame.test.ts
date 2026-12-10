import { describe, expect, it } from 'vitest';
import { findLetterStrokes, loadLetterStrokes, type TraceChar } from '@study/content';
import { TraceGame } from './TraceGame';
import type { Point } from '../kana/strokeMatch';

const letters = await loadLetterStrokes();
const shape = (c: string) => findLetterStrokes(letters, c)!;
const far: Point[] = [
  [0, 109],
  [5, 105],
];

describe('TraceGame (Tô Chữ)', () => {
  it('tô hoa rồi thường: hết nét của B sang b, hết b là xong', () => {
    const g = new TraceGame([shape('B'), shape('b')], 0.25);
    for (const s of shape('B').strokes.slice(0, -1)) expect(g.submitStroke(s)).toBe('ok');
    expect(g.submitStroke(shape('B').strokes.at(-1)!)).toBe('charDone');
    expect(g.current!.char).toBe('b');
    expect(g.submitStroke(shape('b').strokes[0]!)).toBe('done');
    expect(g.firstTry).toEqual(['B', 'b']);
    expect(g.stars(false)).toBe(3);
  });

  it('sai đếm theo nét: hai lần sai liên tiếp ở một nét, đúng thì về 0; hình có lỗi vào wrong', () => {
    const g = new TraceGame<TraceChar>([shape('A')], 0.25);
    expect(g.submitStroke(far)).toBe('wrong');
    expect(g.submitStroke(far)).toBe('wrong');
    expect(g.strokeMistakes).toBe(2);
    expect(g.hint()).toBe(0);
    expect(g.submitStroke(shape('A').strokes[0]!)).toBe('ok');
    expect(g.strokeMistakes).toBe(0);
    expect(g.wrong).toEqual(['A']);
  });

  it('chấm của i: một lần chạm vào chấm là xong chữ', () => {
    const g = new TraceGame([shape('i')], 0.25);
    expect(g.submitStroke(shape('i').strokes[0]!)).toBe('ok');
    expect(g.submitStroke([[54.5, 30]])).toBe('done');
    expect(g.submitStroke([[54.5, 30]])).toBe('done');
    expect(g.hint()).toBe(-1);
  });
});
