import { describe, expect, it } from 'vitest';
import { sentenceDecks, type Sentence } from '@study/content';
import { seededRng } from '../random';
import { BlankGame, type BlankConfig, type BlankRound } from './BlankGame';

const config: BlankConfig = { rounds: 4, options: 3, distractors: false };

const s = (id: string, chunks: string[], extra: Partial<Sentence> = {}): Sentence => ({
  id,
  chunks,
  textVi: id,
  ...extra,
});

const pool: Sentence[] = [
  s('a', ['I', 'like', 'cats']),
  s('b', ['You', 'eat', 'apples']),
  s('c', ['She', 'reads', 'books'], { distractors: ['writes', 'reads'] }),
  s('d', ['We', 'drink', 'milk']),
  s('e', ['They', 'see', 'birds']),
];

const answerOf = (r: BlankRound) => r.sentence.chunks[r.blank]!;

/** Chơi đúng hết các câu. */
function solveAll(g: BlankGame) {
  for (;;) {
    expect(g.choose(g.answer!)).toBe('correct');
    if (!g.next()) break;
  }
}

describe('BlankGame — đề', () => {
  it('khối đúng luôn có trong lựa chọn; nhiễu không trùng nhau, không trùng khối đúng và khối đang hiện', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const g = new BlankGame(pool, config, seededRng(seed));
      expect(g.rounds).toHaveLength(4);
      for (const r of g.rounds) {
        expect(r.options.map((o) => o.text)).toContain(answerOf(r));
        expect(r.options).toHaveLength(3);
        expect(new Set(r.options.map((o) => o.reading ?? o.text)).size).toBe(r.options.length);
        const texts = r.options.map((o) => o.text);
        expect(new Set(texts).size).toBe(texts.length);
        const shown = r.sentence.chunks.filter((_, i) => i !== r.blank);
        for (const t of texts) expect(shown).not.toContain(t);
      }
      expect(new Set(g.rounds.map((r) => r.sentence.id)).size).toBe(4);
    }
  });

  it('nhiễu ưu tiên khối cùng vị trí của câu khác', () => {
    const g = new BlankGame(pool, config, seededRng(7));
    for (const r of g.rounds) {
      const samePlace = pool.filter((o) => o.id !== r.sentence.id).map((o) => o.chunks[r.blank]);
      for (const o of r.options) if (o.text !== answerOf(r)) expect(samePlace).toContain(o.text);
    }
  });

  it('nhóm Cây lấy khối nhiễu soạn sẵn trước; khối nhiễu trùng khối đúng bị bỏ', () => {
    const only = [pool[2]!, pool[0]!];
    for (let seed = 1; seed <= 30; seed++) {
      const g = new BlankGame(only, { rounds: 2, options: 2, distractors: true }, seededRng(seed));
      const r = g.rounds.find((x) => x.sentence.id === 'c')!;
      const wrong = r.options.find((o) => o.text !== answerOf(r))!;
      expect(wrong.text).toBe('writes');
      expect(r.options.filter((o) => o.text === 'reads')).toHaveLength(r.blank === 1 ? 1 : 0);
    }
    const plain = new BlankGame(only, { rounds: 2, options: 4, distractors: false }, seededRng(3));
    for (const r of plain.rounds) expect(r.options.map((o) => o.text)).not.toContain('writes');
  });

  it('tiếng Nhật: khối có cách đọc giữ かな; khối cùng cách đọc với khối đúng không thành nhiễu', () => {
    const ja = [
      s('x', ['本を', 'よみます'], { readings: ['ほんを', null] }),
      s('y', ['ほんを', 'かいます']),
      s('z', ['みずを', 'のみます']),
    ];
    for (let seed = 1; seed <= 40; seed++) {
      const g = new BlankGame(ja, { rounds: 3, options: 3, distractors: false }, seededRng(seed));
      const x = g.rounds.find((r) => r.sentence.id === 'x')!;
      const texts = x.options.map((o) => o.text);
      expect(texts).not.toContain('ほんを');
      if (x.blank === 0) expect(x.options.find((o) => o.text === '本を')!.reading).toBe('ほんを');
    }
  });

  it('nhiễu khác hoa thường với khối đang hiện / khối đúng bị bỏ; nhiễu điền vào thành câu khác của màn bị bỏ', () => {
    const a = s('a', ['The woman', 'sees', 'the woman']);
    const b = s('b', ['the woman', 'likes', 'The man']);
    for (let seed = 1; seed <= 20; seed++) {
      const g = new BlankGame([a, b], { rounds: 2, options: 4, distractors: false }, seededRng(seed));
      const r = g.rounds.find((x) => x.sentence.id === 'a')!;
      const texts = r.options.map((o) => o.text.toLowerCase());
      expect(texts.filter((t) => t === 'the woman').length).toBeLessThanOrEqual(1);
    }
    const dog = s('dog', ['The dog', 'can', 'run']);
    const fish = s('fish', ['The dog', 'can', 'swim']);
    const cat = s('cat', ['A cat', 'can', 'jump']);
    for (let seed = 1; seed <= 20; seed++) {
      const g = new BlankGame([dog, fish, cat], { rounds: 3, options: 3, distractors: false }, seededRng(seed));
      const r = g.rounds.find((x) => x.sentence.id === 'dog')!;
      if (r.blank === 2) expect(r.options.map((o) => o.text)).not.toContain('swim');
    }
  });

  it('không đủ nhiễu thì ít lựa chọn hơn; câu một khối bị bỏ khi có câu dài hơn', () => {
    const g = new BlankGame([s('one', ['Hi']), s('two', ['Good', 'night'])], config, seededRng(1));
    expect(g.rounds.map((r) => r.sentence.id)).toEqual(['two']);
    // Cần 2 nhiễu, chỉ có 1 khối của câu khác
    expect(g.rounds[0]!.options.map((o) => o.text).sort()).toEqual([g.answer!, 'Hi'].sort());
    const solo = new BlankGame([s('one', ['Hi'])], config, seededRng(1));
    expect(solo.rounds.map((r) => r.blank)).toEqual([0]);
  });

  it('màn ít câu hơn số câu cấu hình thì chơi hết các câu có; màn trống thì xong luôn', () => {
    expect(new BlankGame(pool.slice(0, 2), config, seededRng(2)).rounds).toHaveLength(2);
    const empty = new BlankGame([], config, seededRng(2));
    expect(empty.done).toBe(true);
    expect(empty.round).toBeUndefined();
    expect(empty.answer).toBeUndefined();
    expect(empty.canEliminate).toBe(false);
    expect(empty.choose('x')).toBe('ignored');
    expect(empty.eliminateWrong(seededRng(1))).toBeNull();
  });

  it('dùng được với câu có sẵn của en và ja (mọi câu đủ lựa chọn)', () => {
    for (const subject of ['en', 'ja'] as const) {
      const sentences = sentenceDecks[subject]!.sentences;
      const g = new BlankGame(sentences, { rounds: 30, options: 4, distractors: true }, seededRng(5));
      for (const r of g.rounds) {
        expect(r.options.map((o) => o.text)).toContain(answerOf(r));
        expect(r.options).toHaveLength(4);
      }
    }
  });
});

describe('BlankGame — chơi', () => {
  it('đúng ngay: vào firstTry, sang câu sau, xong ở câu cuối', () => {
    const g = new BlankGame(pool, config, seededRng(11));
    expect(g.next()).toBe(false);
    solveAll(g);
    expect(g.done).toBe(true);
    expect(g.next()).toBe(false);
    expect(g.firstTry).toEqual(g.rounds.map((r) => r.sentence.id));
    expect(g.wrong).toEqual([]);
    expect(g.mistakes).toBe(0);
  });

  it('chọn sai: tính lỗi, khoá lựa chọn đó, câu vào wrong, không vào firstTry', () => {
    const g = new BlankGame(pool, config, seededRng(12));
    const r = g.round!;
    const bad = r.options.find((o) => o.text !== g.answer)!.text;
    expect(g.choose(bad)).toBe('wrong');
    expect(g.choose(bad)).toBe('ignored');
    expect(g.choose('không có')).toBe('ignored');
    expect(g.disabled.has(bad)).toBe(true);
    expect(g.choose(g.answer!)).toBe('correct');
    expect(g.choose(g.answer!)).toBe('ignored');
    expect(g.mistakes).toBe(1);
    expect(g.wrong).toEqual([r.sentence.id]);
    expect(g.firstTry).toEqual([]);
    expect(g.next()).toBe(true);
    expect(g.disabled.size).toBe(0);
  });

  it('câu lặp lại (Chơi tự do): đúng lại không thêm lần nữa; sai ở lượt sau thì bỏ khỏi firstTry', () => {
    const g = new BlankGame(pool, { ...config, rounds: 3 }, seededRng(1));
    // Ép ba lượt cùng một câu để kiểm luật đếm.
    const first = g.rounds[0]!;
    (g.rounds as BlankRound[]).splice(0, 3, first, { ...first }, { ...first });
    const id = first.sentence.id;
    g.choose(g.answer!);
    g.next();
    g.choose(g.answer!);
    expect(g.firstTry).toEqual([id]);
    g.next();
    g.choose(g.round!.options.find((o) => o.text !== g.answer)!.text);
    expect(g.firstTry).toEqual([]);
    g.choose(g.answer!);
    expect(g.wrong).toEqual([id]);
    expect(g.firstTry).toEqual([]);
  });

  it('Đèn Pin loại một lựa chọn sai, không tính lỗi, câu đó không còn "đúng ngay"', () => {
    const g = new BlankGame(pool, config, seededRng(13));
    const gone = g.eliminateWrong(seededRng(1))!;
    expect(gone).not.toBe(g.answer);
    expect(g.disabled.has(gone)).toBe(true);
    expect(g.canEliminate).toBe(true);
    g.eliminateWrong();
    expect(g.canEliminate).toBe(false);
    expect(g.eliminateWrong()).toBeNull();
    expect(g.mistakes).toBe(0);
    g.choose(g.answer!);
    expect(g.firstTry).toEqual([]);
    expect(g.wrong).toEqual([]);
    expect(g.eliminateWrong()).toBeNull();
  });
});
