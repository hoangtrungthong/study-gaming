import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fixture } from '../test/fixtures';
import { indexCefrj, parseCefrj } from './cefrj';
import { emojiKey, parseEmojiTest } from './emoji';
import { parseGdpt } from './gdpt';
import { JmdictIndex, parseJmdict } from './jmdict';
import { parseKanjidic2 } from './kanjidic2';
import { parseNgsl } from './ngsl';
import { parseTatoebaCc0, parseTatoebaLinks, parseTatoebaSentences, tatoebaLicense, usableSentences } from './tatoeba';
import { parseUnihanVietnamese } from './unihan';
import { parseWallerKanji, parseWallerVocab, wallerForms } from './waller';
import { parseGlossaryTerms, stripWikiMarkup } from './wikipediaGlossary';
import { parseWiktionaryTranslations } from './wiktionary';

describe('CEFR-J 1.6 (CSV đổi tay, D-1)', () => {
  const entries = parseCefrj(fixture('cefrj.csv'));

  it('đọc từ, từ loại, cấp, nhóm chủ đề; bỏ dòng có cấp ngoài A1–B2', () => {
    expect(entries).toHaveLength(7);
    expect(entries[2]).toEqual({
      headword: 'apple',
      forms: ['apple'],
      pos: 'noun',
      cefr: 'A1',
      topics: ['Food and drink', 'Food and drink'],
    });
    expect(entries.find((e) => e.headword === 'oddword')).toBeUndefined();
    expect(entries.find((e) => e.headword === 'close, near')?.cefr).toBe('A2');
  });

  it('tách nhiều dạng ngăn bằng / và tra không phân biệt hoa thường', () => {
    const index = indexCefrj(entries);
    expect(entries[1]!.forms).toEqual(['a.m.', 'A.M.', 'am', 'AM']);
    expect(index.get('am')).toHaveLength(1);
    expect(index.get('fish')?.map((e) => `${e.pos}:${e.cefr}`)).toEqual(['noun:A1', 'verb:B1']);
    expect(index.get('nope')).toBeUndefined();
  });

  it('dòng thiếu từ bị bỏ', () => {
    expect(parseCefrj('headword,pos,CEFR\n,noun,A1\n')).toEqual([]);
  });
});

describe('Waller (bản lưu trữ tanos.co.uk)', () => {
  it('đọc bảng từ vựng: kanji, かな, tiếng Anh; ô kanji rỗng khi từ chỉ viết かな', () => {
    const words = parseWallerVocab(fixture('waller-vocab.html'), 'N5');
    expect(words).toEqual([
      { level: 'N5', kanji: '水', kana: 'みず', english: 'water' },
      { level: 'N5', kanji: '食べる', kana: 'たべる', english: 'to eat' },
      { level: 'N5', kanji: '', kana: 'ねこ', english: 'cat' },
      { level: 'N5', kanji: '会う、逢う', kana: 'あう', english: 'to meet & greet' },
    ]);
    expect(wallerForms('会う、逢う')).toEqual(['会う', '逢う']);
    expect(wallerForms('あう / あいます')).toEqual(['あう', 'あいます']);
    // Vài ô ngăn các dạng bằng khoảng trắng.
    expect(wallerForms('じゅう とお')).toEqual(['じゅう', 'とお']);
    expect(wallerForms('見る 観る')).toEqual(['見る', '観る']);
  });

  it('đọc bảng kanji: on, kun tách theo khoảng trắng, bỏ dấu -', () => {
    expect(parseWallerKanji(fixture('waller-kanji.html'), 'N4')).toEqual([
      { level: 'N4', kanji: '日', onyomi: ['ニチ', 'ジツ'], kunyomi: ['ひ', '-び'], english: 'day, sun, Japan' },
      { level: 'N4', kanji: '水', onyomi: ['スイ'], kunyomi: [], english: 'water' },
    ]);
  });

  it('trang không có bảng dữ liệu hoặc bảng không đóng', () => {
    expect(parseWallerVocab('<html>trống</html>', 'N3')).toEqual([]);
    const open = '<table border="1"><tr><td>山</td><td>やま</td><td>mountain</td></tr>';
    expect(parseWallerVocab(open, 'N3')).toEqual([{ level: 'N3', kanji: '山', kana: 'やま', english: 'mountain' }]);
  });
});

describe('JMdict', () => {
  const entries = parseJmdict(fixture('jmdict.xml'));
  const index = new JmdictIndex(entries);

  it('đọc dạng kanji, cách đọc (re_restr, re_nokanji) và nghĩa theo từng sense', () => {
    expect(entries).toHaveLength(4);
    expect(entries[0]).toEqual({
      id: 1000001,
      kanji: ['水'],
      readings: [{ text: 'みず', restr: [], noKanji: false }],
      senses: [['water'], ['fluid', 'liquid']],
    });
    expect(entries[2]!.readings[1]).toEqual({ text: 'にっぽん', restr: ['日本'], noKanji: false });
    expect(entries[2]!.readings[2]!.noKanji).toBe(true);
    expect(entries[3]!.senses[1]).toEqual(['R&D cat']);
  });

  it('tra theo kanji / かな, cách đọc hợp lệ của dạng kanji', () => {
    expect(index.lookup('ねこ')).toHaveLength(1);
    expect(index.lookup('không có')).toEqual([]);
    expect(index.withKanji('みず')).toEqual([]);
    expect(index.readingsOf('日本')).toEqual(['にほん', 'にっぽん']);
    expect(index.readingsOf('日夲')).toEqual(['にほん']);
    expect(index.readingsOf('喰べる')).toEqual(['たべる']);
  });

  it('nghĩa tiếng Anh lọc theo cách đọc', () => {
    expect(index.glossesOf('水', 'みず')).toEqual(['water', 'fluid', 'liquid']);
    expect(index.glossesOf('水', 'すい')).toEqual([]);
    expect(index.glossesOf('ねこ')).toEqual(['cat', 'R&D cat']);
  });

  it('mục thiếu ent_seq hoặc reb vẫn đọc được', () => {
    expect(parseJmdict('<entry><r_ele></r_ele><sense></sense></entry>')).toEqual([
      { id: 0, kanji: [], readings: [{ text: '', restr: [], noKanji: false }], senses: [[]] },
    ]);
  });
});

describe('KANJIDIC2', () => {
  it('đọc âm vietnam, nghĩa tiếng Anh (bỏ nghĩa có m_lang), on / kun; bỏ mục không có literal', () => {
    const kanji = parseKanjidic2(fixture('kanjidic2.xml'));
    expect(kanji.size).toBe(3);
    expect(kanji.get('水')).toEqual({
      literal: '水',
      vietnam: ['Thủy'],
      meanings: ['water'],
      onyomi: ['スイ'],
      kunyomi: ['みず'],
    });
    expect(kanji.get('本')?.vietnam).toEqual(['Bản', 'Bổn']);
    expect(kanji.get('々')).toEqual({ literal: '々', vietnam: [], meanings: [], onyomi: [], kunyomi: [] });
  });
});

describe('Unihan kVietnamese', () => {
  it('đọc âm theo mã chữ, nhiều âm ngăn bằng khoảng trắng; bỏ trường khác và dòng hỏng', () => {
    const map = parseUnihanVietnamese(fixture('unihan-readings.txt'));
    expect([...map.entries()]).toEqual([
      ['水', ['thuỷ']],
      ['本', ['bản', 'bổn', 'vốn']],
      ['山', ['sơn']],
    ]);
  });
});

describe('Tatoeba', () => {
  const sentences = parseTatoebaSentences(fixture('tatoeba-vie-detailed.tsv'));

  it('đọc câu, người viết (\\N thành null), bỏ dòng hỏng', () => {
    expect(sentences).toEqual([
      { id: 101, lang: 'vie', text: 'Tôi uống nước.', author: 'alice' },
      { id: 102, lang: 'vie', text: 'Con mèo ngủ.', author: null },
      { id: 103, lang: 'vie', text: 'Xin chào.', author: 'bob' },
    ]);
  });

  it('giấy phép từng câu: CC0 khi có trong danh sách CC0, không thì CC BY 2.0 FR', () => {
    const cc0 = parseTatoebaCc0(fixture('tatoeba-vie-cc0.tsv'));
    expect(tatoebaLicense(103, cc0)).toBe('CC0');
    expect(tatoebaLicense(101, cc0)).toBe('CC BY 2.0 FR');
    expect(usableSentences(sentences, cc0)).toEqual([
      { id: 101, lang: 'vie', text: 'Tôi uống nước.', author: 'alice', license: 'CC BY 2.0 FR' },
      { id: 103, lang: 'vie', text: 'Xin chào.', author: 'bob', license: 'CC0' },
    ]);
  });

  it('liên kết dịch: id câu → các id bản dịch', () => {
    const links = parseTatoebaLinks(fixture('tatoeba-vie-eng-links.tsv'));
    expect([...links.entries()]).toEqual([
      [101, [201, 202]],
      [103, [203]],
    ]);
  });
});

describe('NGSL 1.2', () => {
  it('đọc lemma và hạng, bỏ dòng thiếu', () => {
    expect(parseNgsl(fixture('ngsl-stats.csv'))).toEqual([
      { lemma: 'the', rank: 1 },
      { lemma: 'be', rank: 2 },
    ]);
  });
});

describe('Wiktionary (wikitext một trang, không dùng dump)', () => {
  it('đọc bản dịch vi / ja theo từng khối trans-top, bỏ trùng và liên kết', () => {
    expect(parseWiktionaryTranslations(fixture('wiktionary-computer.wiki'))).toEqual([
      {
        gloss: 'programmable electronic device',
        translations: { ja: ['コンピューター', '計算機'], vi: ['máy tính', 'máy vi tính'] },
      },
      { gloss: 'person who computes', translations: { vi: ['người tính toán'] } },
    ]);
  });

  it('chọn ngôn ngữ khác', () => {
    const [first] = parseWiktionaryTranslations(fixture('wiktionary-computer.wiki'), ['fr']);
    expect(first!.translations).toEqual({ fr: ['ordinateur'] });
  });
});

describe('Wikipedia glossary', () => {
  it('chỉ lấy tên thuật ngữ (không lấy định nghĩa), bỏ liên kết, bỏ trùng, bỏ mục rỗng', () => {
    expect(parseGlossaryTerms(fixture('wikipedia-glossary.wiki'))).toEqual([
      'abstract data type (ADT)',
      'abstraction',
      'algorithm',
      'bit',
    ]);
  });

  it('bỏ định dạng wiki', () => {
    expect(stripWikiMarkup("'''[[a|b]]''' <ref>x</ref> {{y}}  c")).toBe('b x c');
  });
});

describe('Chương trình GDPT 2018 môn Tin học (CSV soạn tay)', () => {
  it('file chép tay data/gdpt-2018-informatics.csv đọc được hết, không dòng lỗi', () => {
    const csv = readFileSync(new URL('../../data/gdpt-2018-informatics.csv', import.meta.url), 'utf8');
    const { terms, errors } = parseGdpt(csv);
    expect(errors).toEqual([]);
    expect(terms.length).toBe(70);
    expect(new Set(terms.map((t) => t.grade))).toEqual(new Set([3, 4, 5]));
    expect(terms.find((t) => t.term === 'thư mục')?.strand).toBe('C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin');
  });

  it('đọc dòng hợp lệ, báo lỗi lớp ngoài 3–12, thiếu thuật ngữ, thiếu chỗ trích', () => {
    const { terms, errors } = parseGdpt(fixture('gdpt-informatics.csv'));
    expect(terms).toEqual([
      {
        grade: 3,
        strand: 'A. Máy tính và em',
        term: 'máy tính',
        english: 'computer',
        reference: 'TT32/2018, Chương trình Tin học, lớp 3, mạch A',
      },
      { grade: 3, strand: 'A. Máy tính và em', term: 'chuột', english: 'mouse', reference: 'TT32/2018, lớp 3, mạch A' },
    ]);
    expect(errors).toEqual([
      'dòng 4: lớp phải từ 3 đến 12',
      'dòng 5: thiếu thuật ngữ',
      'dòng 6: thiếu chỗ trích trong văn bản',
    ]);
  });

  it('cột thiếu hẳn vẫn đọc được', () => {
    expect(parseGdpt('grade,term,reference\n4,tệp,trang 5\n').terms).toEqual([
      { grade: 4, strand: '', term: 'tệp', english: '', reference: 'trang 5' },
    ]);
  });
});

describe('emoji-test.txt', () => {
  it('đọc phiên bản từng emoji, không phân biệt có / không có FE0F', () => {
    const versions = parseEmojiTest(fixture('emoji-test.txt'));
    expect(versions.get('😀')).toBe(1);
    expect(versions.get(emojiKey('⛰️'))).toBe(0.7);
    expect(versions.get(emojiKey('🧑‍🏫'))).toBe(12.1);
    expect(versions.get('🫠')).toBe(14);
    expect(versions.size).toBe(5);
  });
});
