import type { Deck, LearnItem, Region, Subject } from '@study/content';
import { describe, expect, it } from 'vitest';
import { glossHas, itemsInSentence, MAX_EMOJI_VERSION, renderReport, runChecks, type CheckContent } from './check';
import { entryFor } from './lock';
import { indexCefrj, parseCefrj } from './parse/cefrj';
import { parseEmojiTest } from './parse/emoji';
import { JmdictIndex, parseJmdict } from './parse/jmdict';
import { parseKanjidic2 } from './parse/kanjidic2';
import { parseUnihanVietnamese } from './parse/unihan';
import { parseWallerVocab } from './parse/waller';
import { SOURCES } from './sources';
import { fixture } from './test/fixtures';

const item = (id: string, term: string, meaningVi: string, extra: Partial<LearnItem> = {}): LearnItem => ({
  id,
  term,
  emoji: '🍎',
  meaningVi,
  ...extra,
});
const deck = (subject: Subject, items: LearnItem[]): Deck => ({
  subject,
  titleVi: 't',
  titleTarget: 't',
  termLang: subject === 'ja' ? 'ja' : 'en',
  items,
});
const region = (subject: Subject, order: number, levels: Region['levels']): Region => ({
  id: `${subject}-r${order}`,
  subject,
  order,
  titleVi: 'v',
  titleTarget: 'v',
  levels,
});

const content: CheckContent = {
  decks: {
    en: deck('en', [
      item('en-apple', 'apple', 'quả táo'),
      item('en-water', 'water', 'nước'),
      item('en-dog', 'dog', 'con chó'),
      item('en-fish', 'fish', 'con cá'),
      item('en-rainbow', 'rainbow', 'cầu vồng', { cefr: 'A1' }),
      item('en-a-apple', 'a apple', 'một quả táo'),
      item('en-the', 'the', 'mạo từ'),
      item('en-snail', 'snail', 'ốc sên', { emoji: '🧑‍🏫' }),
    ]),
    ja: deck('ja', [
      item('ja-mizu', '水', 'nước', { reading: 'みず', hanViet: 'THỦY', emoji: '⛰️' }),
      item('ja-taberu', '食べます', 'ăn', { reading: 'たべます', hanViet: 'THỰC', jlpt: 'N3' }),
      item('ja-nihon', '日本', 'Nhật Bản', { reading: 'にっぽ', hanViet: 'NHẬT' }),
      item('ja-neko', 'ねこ', 'con chó', { jlpt: 'N5' }),
      item('ja-hon', '本', 'quyển sách', { reading: 'ほん', hanViet: 'BÔN' }),
      item('ja-yama', '山', 'núi', { reading: 'やま', hanViet: 'SAN' }),
      item('ja-ki', '木', 'cây', { reading: 'き', hanViet: 'MỘC' }),
      item('ja-usagi', 'うさぎ', 'con thỏ', { emoji: '🦄x' }),
    ]),
    it: deck('it', [item('it-algorithm', 'algorithm', 'thuật toán'), item('it-adt', 'ADT', 'kiểu dữ liệu trừu tượng')]),
  },
  sentenceDecks: {
    en: {
      subject: 'en',
      sentences: [
        { id: 'en-s-eat-apples', chunks: ['I', 'eat', 'apples'], textVi: 'Tôi ăn táo.', emoji: '🫠' },
        { id: 'en-s-fish', chunks: ['The fish', 'swims'], textVi: 'Con cá bơi.' },
        { id: 'en-s-unused', chunks: ['a', 'dog'], textVi: 'Một con chó.' },
      ],
    },
    ja: {
      subject: 'ja',
      sentences: [
        { id: 'ja-s-mizu', chunks: ['水を', '食べる'], readings: ['みずを', 'たべる'], textVi: 'x' },
        { id: 'ja-s-neko', chunks: ['ねこが', 'います'], textVi: 'Có mèo.' },
      ],
    },
  },
  regions: {
    en: [
      region('en', 2, [{ id: 'en-r2-l1', game: 'sentence', sentences: ['en-s-eat-apples', 'missing-id'] }]),
      region('en', 1, [
        { id: 'en-r1-l1', game: 'match', items: ['en-apple'], newWords: ['en-apple', 'en-the'] },
        { id: 'en-r1-l2', game: 'sentence', sentences: ['en-s-fish'] },
      ]),
    ],
    ja: [
      region('ja', 1, [
        { id: 'ja-r1-l1', game: 'match', items: ['ja-mizu'], newWords: ['ja-mizu', 'ja-taberu'] },
        { id: 'ja-r1-l2', game: 'sentence', sentences: ['ja-s-mizu', 'ja-s-neko'] },
      ]),
    ],
    it: [],
  },
};

const jmdict = new JmdictIndex([
  ...parseJmdict(fixture('jmdict.xml')),
  { id: 9, kanji: ['山'], readings: [{ text: 'やま', restr: [], noKanji: false }], senses: [['mountain']] },
  { id: 10, kanji: ['木'], readings: [{ text: 'き', restr: [], noKanji: false }], senses: [['tree']] },
  { id: 11, kanji: [], readings: [{ text: 'うさぎ', restr: [], noKanji: false }], senses: [['rabbit']] },
]);
const sources = {
  cefrj: indexCefrj(parseCefrj(fixture('cefrj.csv'))),
  ngsl: new Set(['the']),
  waller: [
    ...parseWallerVocab(fixture('waller-vocab.html'), 'N5'),
    { level: 'N3' as const, kanji: '', kana: 'うさぎ', english: 'rabbit' },
    { level: 'N4' as const, kanji: '', kana: 'うさぎ', english: 'rabbit' },
  ],
  jmdict,
  kanjidic: parseKanjidic2(fixture('kanjidic2.xml')),
  unihan: parseUnihanVietnamese(fixture('unihan-readings.txt')),
  emoji: parseEmojiTest(fixture('emoji-test.txt')),
  itGlossary: ['algorithm', 'abstract data type (ADT)', 'compiler'],
};

describe('heuristic', () => {
  it('gloss chứa nguyên từ, nhận số nhiều', () => {
    expect(glossHas(['red apples (fruit)'], 'apple')).toBe(true);
    expect(glossHas(['pineapple'], 'apple')).toBe(false);
    expect(glossHas(['Water'], 'WATER')).toBe(true);
  });

  it('tìm từ của bộ bài trong câu', () => {
    const en = content.decks.en.items;
    const found = (chunks: string[]) => itemsInSentence('en', { id: 's', chunks, textVi: '' }, en).map((i) => i.id);
    expect(found(['I', 'have', 'a apple'])).toEqual(['en-apple', 'en-a-apple']);
    expect(found(['Dogs!'])).toEqual(['en-dog']);
    const ja = content.decks.ja.items;
    expect(itemsInSentence('ja', { id: 's', chunks: ['本を', '食べる'], textVi: '' }, ja).map((i) => i.id)).toEqual([
      'ja-taberu',
      'ja-hon',
    ]);
  });
});

describe('runChecks', () => {
  const result = runChecks(content, sources);
  const of = (kind: string) => result.findings.filter((f) => f.kind === kind).map((f) => `${f.id}: ${f.message}`);

  it('đủ nguồn thì không thiếu phần nào; đếm từ và câu', () => {
    expect(result.missing).toEqual([]);
    expect(result.counts).toEqual({ items: 18, sentences: 5 });
  });

  it('từ không có trong nguồn (CEFR-J kèm ghi chú NGSL, JMdict, Waller); IT có đủ trong glossary', () => {
    expect(of('not-found')).toEqual([
      'en-water: không có trong CEFR-J 1.6; không có trong NGSL',
      'en-dog: không có trong CEFR-J 1.6; không có trong NGSL',
      'en-a-apple: không có trong CEFR-J 1.6 (từng chữ thì có); không có trong NGSL',
      'en-the: không có trong CEFR-J 1.6; có trong NGSL',
      'en-snail: không có trong CEFR-J 1.6; không có trong NGSL',
      'ja-nihon: không có trong danh sách Waller N5–N3',
      'ja-hon: không có trong JMdict',
      'ja-hon: không có trong danh sách Waller N5–N3',
      'ja-yama: không có trong danh sách Waller N5–N3',
      'ja-ki: không có trong danh sách Waller N5–N3',
    ]);
    expect(result.findings.some((f) => f.subject === 'it')).toBe(false);
  });

  it('cấp: nhiều cấp theo từ loại thì chưa gắn, cấp lệch nguồn thì báo', () => {
    expect(of('level')).toEqual([
      'en-fish: CEFR-J ghi nhiều cấp theo từ loại: A1 (noun), B1 (verb) — chưa gắn',
      'en-rainbow: dữ liệu ghi A1, CEFR-J ghi B2 (noun)',
      'ja-taberu: dữ liệu ghi N3, Waller ghi N5 (食べる 「たべる」 to eat)',
      'ja-usagi: Waller ghi nhiều cấp: N3 (うさぎ 「うさぎ」 rabbit), N4 (うさぎ 「うさぎ」 rabbit) — chưa gắn',
    ]);
  });

  it('cấp: từ loại pos chọn cấp; pos nguồn không có thì vẫn báo nhiều cấp', () => {
    const withPos = (pos: LearnItem['pos'], cefr?: LearnItem['cefr']) => {
      const items = content.decks.en.items.map((i) => (i.id === 'en-fish' ? { ...i, pos, ...(cefr && { cefr }) } : i));
      const levels = runChecks({ ...content, decks: { ...content.decks, en: { ...content.decks.en, items } } }, sources)
        .findings.filter((f) => f.kind === 'level' && f.id === 'en-fish')
        .map((f) => f.message);
      return levels;
    };
    expect(withPos('noun', 'A1')).toEqual([]);
    expect(withPos('verb', 'A1')).toEqual(['dữ liệu ghi A1, CEFR-J ghi A1 (noun), B1 (verb) — theo từ loại verb: B1']);
    expect(withPos('adjective')).toEqual([
      'CEFR-J ghi nhiều cấp theo từ loại: A1 (noun), B1 (verb) (dữ liệu ghi từ loại adjective, CEFR-J không có) — chưa gắn',
    ]);
  });

  it('cách đọc lệch JMdict (tôn trọng re_restr, nhận dạng từ điển của ます)', () => {
    expect(of('reading')).toEqual(['ja-nihon: reading 「にっぽ」, JMdict: にほん、にっぽん']);
  });

  it('nghĩa lệch khi có cầu nối tiếng Anh; bảng tra cho từ còn lại', () => {
    expect(of('meaning')).toEqual(['ja-neko: "con chó" (= en "dog") nhưng JMdict: cat; R&D cat']);
    expect(result.meaningRows.map((r) => `${r.id}:${r.verdict}`)).toEqual([
      'ja-mizu:ok',
      'ja-taberu:review',
      'ja-nihon:review',
      'ja-neko:mismatch',
      'ja-yama:review',
      'ja-ki:review',
      'ja-usagi:review',
    ]);
  });

  it('Hán Việt: lệch KANJIDIC2, lệch Unihan khi KANJIDIC2 không có, không nguồn nào có, sai số âm', () => {
    expect(of('hanviet')).toEqual([
      'ja-taberu: 食 = THỰC: không nguồn nào có âm tiếng Việt',
      'ja-nihon: 2 chữ kanji nhưng hanViet "NHẬT" có 1 âm',
      'ja-hon: 本 = BÔN lệch nguồn (KANJIDIC2: Bản, Bổn; Unihan: bản, bổn, vốn)',
      'ja-yama: 山 = SAN lệch nguồn (KANJIDIC2: —; Unihan: sơn)',
      'ja-ki: 木 = MỘC: không nguồn nào có âm tiếng Việt',
    ]);
  });

  it(`emoji mới hơn Unicode ${MAX_EMOJI_VERSION} hoặc không chuẩn`, () => {
    expect(of('emoji')).toEqual([
      'en-snail: emoji E12.1, mới hơn Unicode 12',
      'en-s-eat-apples: emoji E14, mới hơn Unicode 12',
      'ja-usagi: không có trong emoji-test.txt (không phải emoji chuẩn?)',
    ]);
  });

  it('câu dùng từ chưa dạy (theo thứ tự vùng), câu chưa dùng ở màn nào', () => {
    expect(of('untaught')).toEqual([
      'en-s-fish: màn en-r1-l2 dùng từ chưa dạy: fish (en-fish)',
      'en-s-unused: câu chưa dùng ở màn nào (không kiểm được)',
      'ja-s-neko: màn ja-r1-l2 dùng từ chưa dạy: ねこ (ja-neko)',
    ]);
  });

  it('IT: viết tắt trong ngoặc của glossary cũng tính', () => {
    const missingIt = runChecks(content, { ...sources, itGlossary: ['algorithm'] }).findings.find(
      (f) => f.subject === 'it',
    );
    expect(missingIt).toMatchObject({ id: '1/2 thuật ngữ', text: 'ADT' });
  });
});

describe('thiếu nguồn', () => {
  it('mỗi phần kiểm thiếu nguồn được ghi lại, không báo lỗi giả', () => {
    const result = runChecks(content, {});
    expect(result.missing).toHaveLength(6);
    expect(result.findings.every((f) => f.kind === 'untaught')).toBe(true);
    expect(runChecks(content, { unihan: sources.unihan }).missing).toHaveLength(5);
  });
});

describe('renderReport', () => {
  it('có bảng nguồn, tóm tắt, từng mục, bảng tra nghĩa, ghi chú; ký tự | được thoát', () => {
    const result = runChecks(content, sources);
    result.findings.push({ kind: 'meaning', subject: 'en', id: 'x', text: 'a|b', message: 'c' });
    const lock = [
      entryFor(SOURCES[0]!, Buffer.from('x'), '2026-11-20'),
      entryFor({ ...SOURCES[7]! }, Buffer.from('y'), 'd'),
    ];
    const md = renderReport(result, { date: '2026-11-20', lock, notes: ['ghi chú thử'] });
    expect(md).toContain('# Đối chiếu nội dung với nguồn mở — 2026-11-20');
    expect(md).toContain('| CEFR-J Wordlist 1.6 | 1.6 (2020-03-24) · 2026-11-20 |');
    expect(md).toContain(`[${SOURCES[0]!.license}](${SOURCES[0]!.licenseUrl})`);
    expect(md).toContain(`- ${SOURCES[0]!.attribution}`);
    expect(md).toContain('trích từ JMdict (CC BY-SA 4.0, EDRDG');
    expect(md).toContain('| 1. Nghĩa tiếng Việt lệch nghĩa tiếng Anh của nguồn | 2 |');
    expect(md).toContain('| en | `x` | a\\|b | c |');
    expect(md).toContain('## Bảng tra nghĩa tiếng Nhật (JMdict)');
    expect(md).toContain('| `ja-mizu` | 水 | nước | water; fluid; liquid | ok |');
    expect(md).toContain('- ghi chú thử');
    expect(md.endsWith('\n')).toBe(true);
  });

  it('chưa tải nguồn nào: ghi phần thiếu, mục rỗng ghi "Không có."', () => {
    const md = renderReport(
      { findings: [], meaningRows: [], missing: ['en: thiếu'], counts: { items: 0, sentences: 0 } },
      { date: 'd', lock: [] },
    );
    expect(md).toContain('Chưa tải nguồn nào');
    expect(md).toContain('- en: thiếu');
    expect(md).toContain('Không có.');
    expect(md).not.toContain('Bảng tra nghĩa');
    expect(md).not.toContain('## Ghi chú');
  });
});
