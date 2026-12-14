import { describe, expect, it } from 'vitest';
import { decks, subjects } from './decks';
import { mazes, regions, sentenceDecks } from './regions';
import { collectSpeech, gameNamesVi, speechKey } from './speech';
import { TOPICS, type Deck, type LearnItem, type Level, type Region, type Topic } from './types';
import { validateDeck, validateRegions } from './validate';

/** Bộ bài 6 từ tiếng Anh hợp lệ, từ đầu tiên có thêm `first`. */
function deckWith(first: Partial<LearnItem>): Deck {
  const items: LearnItem[] = Array.from({ length: 6 }, (_, i) => ({
    id: `en-w${i}`,
    term: `w${i}`,
    emoji: '🐱',
    meaningVi: 'mèo',
  }));
  items[0] = { ...items[0]!, ...first };
  return { subject: 'en', titleVi: 'x', titleTarget: 'x', termLang: 'en', items };
}

const codes = Object.keys(TOPICS).join(', ');

describe('nhóm chủ đề topic (phase-2 P2-Q13)', () => {
  it('thiếu topic hoặc topic là mã trong TOPICS thì hợp lệ', () => {
    expect(validateDeck(deckWith({}))).toEqual([]);
    for (const topic of Object.keys(TOPICS) as Topic[]) expect(validateDeck(deckWith({ topic }))).toEqual([]);
  });

  it('mã không có trong TOPICS (kể cả tên thuộc tính có sẵn của object) thì báo lỗi', () => {
    for (const odd of ['animals', 'Animal', '', 'constructor', 'toString']) {
      expect(validateDeck(deckWith({ topic: odd as Topic }))).toEqual([`en/en-w0: topic phải là một trong ${codes}`]);
    }
  });

  it('mỗi mã có tên tiếng Việt, mã viết thường không dấu', () => {
    for (const [code, label] of Object.entries(TOPICS)) {
      expect(code).toMatch(/^[a-z]+$/);
      expect(label.trim()).not.toBe('');
    }
  });

  it('từ của vùng đã duyệt và lô P2-C (vùng 1–5) đều có topic', () => {
    for (const subject of subjects) {
      const byId = new Map(decks[subject].items.map((i) => [i.id, i]));
      const ids = regions[subject]
        .filter((r) => r.order <= 5)
        .flatMap((r) => r.levels.flatMap((l) => [...(l.items ?? []), ...(l.newWords ?? [])]));
      expect(ids.length).toBeGreaterThan(0);
      expect(ids.filter((id) => !byId.get(id)?.topic)).toEqual([]);
    }
  });
});

describe('Dọn Kho Của Byte (sort, phase-2 I5)', () => {
  const content = { decks, sentenceDecks, mazes };
  const itRegion = (level: Level): Region => ({
    id: 'it-r1',
    subject: 'it',
    order: 1,
    titleVi: 'Vùng',
    titleTarget: 'Region',
    levels: [level],
  });

  it('màn sort cần từ của ít nhất 2 nhóm chủ đề; từ không có nhóm không tính', () => {
    const ok = { id: 'it-r1-l1', game: 'sort' as const, items: ['it-cpu', 'it-file'] };
    expect(validateRegions('it', [itRegion(ok)], content)).toEqual([]);
    const one = { ...ok, items: ['it-cpu', 'it-ram'] };
    expect(validateRegions('it', [itRegion(one)], content)).toEqual([
      'it/it-r1-l1: màn sort cần từ có nhóm chủ đề, ít nhất 2 nhóm',
    ]);
    // Không có items: chỉ báo "chưa có nội dung", không báo thêm lỗi nhóm
    expect(validateRegions('it', [itRegion({ id: 'it-r1-l1', game: 'sort' })], content)).toEqual([
      'it/it-r1-l1: màn sort chưa có nội dung',
    ]);
    // Chỉ ở đảo IT
    const en: Region = {
      ...itRegion(ok),
      id: 'en-r1',
      subject: 'en',
      levels: [{ ...ok, id: 'en-r1-l1', items: ['en-apple'] }],
    };
    expect(validateRegions('en', [en], content)).toEqual([
      'en/en-r1-l1: trò sort không dùng cho môn en',
      // Từ tiếng Anh cũng có nhóm, nhưng một từ thì chỉ một nhóm
      'en/en-r1-l1: màn sort cần từ có nhóm chủ đề, ít nhất 2 nhóm',
    ]);
  });

  it('danh sách âm thanh có tên trò và tên nhóm của từ IT (tên giỏ); từ chức năng không có (không dùng ở trò nào)', () => {
    const keys = new Set(collectSpeech(subjects.map((s) => decks[s])).map(speechKey));
    const vi = (text: string) => speechKey({ lang: 'vi', text });
    expect(keys.has(vi(gameNamesVi.sort))).toBe(true);
    const itTopics = new Set(decks.it.items.flatMap((i) => (i.topic ? [i.topic] : [])));
    expect([...itTopics].sort()).toEqual(['coding', 'data', 'hardware', 'network', 'safety', 'software']);
    for (const t of itTopics) expect(keys.has(vi(TOPICS[t]))).toBe(true);
    // Nhóm của en có vì Thư Viện Bay (E1) đọc tên nhóm; nhóm từ chức năng không dùng ở Thư Viện Bay nên không có
    expect(keys.has(vi(TOPICS.animal))).toBe(true);
    expect(keys.has(vi(TOPICS.function))).toBe(false);
  });
});
