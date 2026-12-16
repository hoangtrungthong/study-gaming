import { describe, expect, it } from 'vitest';
import jaExamples from '../data/examples/ja.json' with { type: 'json' };
import { SRS_CREDIT, credits, searchCredits, tatoebaUrl, visibleCredits, type CreditSentence } from './credits';
import { decks, subjects } from './decks';
import { TATOEBA_LICENSES } from './types';

describe('credits.json', () => {
  it('có nguồn bắt buộc ghi công: CEFR-J, Waller, GDPT, KanjiVG, Twemoji; mỗi nguồn đủ giấy phép và link', () => {
    const names = credits.sources.map((s) => s.name);
    for (const name of ['cefrj', 'waller-n5-vocab', 'gdpt-informatics', 'kanjivg', 'twemoji'])
      expect(names).toContain(name);
    for (const s of credits.sources) {
      expect(s.title && s.license && s.attribution).toBeTruthy();
      expect(s.licenseUrl).toMatch(/^https:\/\//);
    }
    // GDPT: không ngụ ý Bộ GD&ĐT bảo trợ app (Yêu cầu 5.2).
    expect(credits.sources.find((s) => s.name === 'gdpt-informatics')!.attribution).toContain('không bảo trợ');
  });

  it('mọi câu có exampleSource đều được ghi công đúng người viết, giấy phép (CS-5)', () => {
    const byId = new Map(credits.tatoeba.map((s) => [s.id, s]));
    for (const subject of subjects) {
      for (const item of decks[subject].items) {
        const source = item.exampleSource;
        if (!source) continue;
        const credit = byId.get(source.tatoebaId);
        expect(credit, item.id).toBeDefined();
        expect([credit!.author, credit!.license, credit!.text]).toEqual([source.author, source.license, item.example]);
      }
    }
    for (const s of credits.tatoeba) expect(TATOEBA_LICENSES).toContain(s.license);
    expect(credits.sources.some((s) => s.name === 'tatoeba')).toBe(credits.tatoeba.length > 0);
  });

  it('examples/<môn>.json khớp exampleSource của thẻ, bản dịch Việt lấy từ Tatoeba cũng được ghi công', () => {
    const byId = new Map(credits.tatoeba.map((s) => [s.id, s]));
    for (const e of jaExamples.examples) {
      const item = decks.ja.items.find((i) => i.id === e.itemId)!;
      expect(item.exampleSource?.tatoebaId).toBe(e.tatoebaId);
      expect(item.exampleVi).toBe(e.vi);
      if (e.viTatoebaId) expect(byId.get(e.viTatoebaId)?.author).toBe(e.viAuthor);
    }
  });
});

describe('SRS_CREDIT', () => {
  it('ghi đúng câu bản quyền SuperMemo World cho SM-2 (SR-Q1), có link, không trùng tên nguồn của credits.json', () => {
    expect(SRS_CREDIT.attribution).toContain(
      'Algorithm SM-2, (C) Copyright SuperMemo World, 1991. https://www.supermemo.com https://www.supermemo.eu',
    );
    expect(SRS_CREDIT.licenseUrl).toMatch(/^https:\/\//);
    expect(credits.sources.map((s) => s.name)).not.toContain(SRS_CREDIT.name);
  });
});

describe('searchCredits', () => {
  const list: CreditSentence[] = [
    { id: 12, lang: 'jpn', text: '水をのみます。', author: 'Ken', license: 'CC BY 2.0 FR' },
    { id: 34, lang: 'vie', text: 'Tôi uống nước.', author: 'lan', license: 'CC0' },
  ];

  it('tìm theo người viết, chữ, số câu; ô trống thì trả cả danh sách', () => {
    expect(searchCredits(list, ' ken ').map((s) => s.id)).toEqual([12]);
    expect(searchCredits(list, 'NƯỚC').map((s) => s.id)).toEqual([34]);
    expect(searchCredits(list, '34').map((s) => s.id)).toEqual([34]);
    expect(searchCredits(list, '')).toEqual(list);
    expect(searchCredits(list, 'không có')).toEqual([]);
  });

  it('link trang câu Tatoeba', () => {
    expect(tatoebaUrl(12)).toBe('https://tatoeba.org/sentences/show/12');
  });
});

describe('visibleCredits', () => {
  const data = {
    note: '',
    sources: [
      { name: 'kanjivg', title: 't', license: 'l', licenseUrl: 'https://x', attribution: 'a' },
      { name: 'tatoeba', title: 't', license: 'l', licenseUrl: 'https://x', attribution: 'a' },
    ],
    tatoeba: [
      { id: 1, lang: 'jpn', text: '水です。', author: 'ken', license: 'CC BY 2.0 FR' as const },
      { id: 2, lang: 'vie', text: 'Là nước.', author: 'lan', license: 'CC BY 2.0 FR' as const },
      { id: 3, lang: 'jpn', text: '山です。', author: 'ken', license: 'CC BY 2.0 FR' as const },
    ],
  };
  const source = { tatoebaId: 1, author: 'ken', license: 'CC BY 2.0 FR' as const, viFrom: 'tatoeba' as const };
  const mizu = {
    id: 'ja-mizu',
    term: '水',
    emoji: '💧',
    meaningVi: 'nước',
    example: '水です。',
    exampleVi: 'Là nước.',
  };

  it('chỉ giữ câu của thẻ người chơi thấy (câu ví dụ + bản dịch Việt)', () => {
    const got = visibleCredits(data, [
      { ...mizu, exampleSource: source },
      { ...mizu, id: 'ja-x', exampleVi: undefined },
    ]);
    expect(got.tatoeba.map((s) => s.id)).toEqual([1, 2]);
    expect(got.sources.map((s) => s.name)).toEqual(['kanjivg', 'tatoeba']);
  });

  it('không còn câu nào thì bỏ cả nguồn Tatoeba', () => {
    const got = visibleCredits(data, [mizu]);
    expect(got.tatoeba).toEqual([]);
    expect(got.sources.map((s) => s.name)).toEqual(['kanjivg']);
  });
});
