/** Cách giải nén file nguồn trước khi đọc. */
export type SourceFormat = 'text' | 'gz' | 'bz2' | 'zst' | { zip: string };

/** Nhóm nguồn để tải theo việc: `check` là các nguồn `pnpm content-check` cần, `board` là nguồn của đảo cờ. */
export type SourceGroup = 'check' | 'examples' | 'it' | 'frequency' | 'board';

export interface SourceDef {
  /** Khoá ngắn, dùng trong lệnh `fetch <tên>` và trong `sources.lock.json`. */
  name: string;
  title: string;
  /** URL tải. Nguồn `local` thì là trang gốc để ghi nguồn. */
  url: string;
  /** Tên file trong `.cache/`; nguồn `local` thì là đường dẫn tính từ `tools/content-sources/`. */
  file: string;
  format: SourceFormat;
  /** File đã commit trong repo (CEFR-J đổi tay sang CSV, D-1): chỉ kiểm checksum, không tải. */
  local?: boolean;
  /** Phiên bản hoặc mốc bản lưu trữ (Internet Archive). */
  version?: string;
  /** Trang gốc khi tải từ bản lưu trữ. */
  snapshotOf?: string;
  license: string;
  /** Trang ghi giấy phép (bản lưu trữ khi trang gốc không còn). */
  licenseUrl: string;
  attribution: string;
  groups: SourceGroup[];
}

const WAYBACK = 'https://web.archive.org/web';
const TANOS = 'http://www.tanos.co.uk:80/jlpt';
const WALLER_LICENSE = `${WAYBACK}/20200108125609/${TANOS}/sharing/`;
const WALLER_ATTRIBUTION =
  'JLPT word / kanji lists by Jonathan Waller, tanos.co.uk (CC BY) — cấp ước lượng, không chính thức';

/** Một trang danh sách Waller lấy từ Internet Archive (`id_` = trang gốc, không chèn thanh công cụ của Archive). */
function waller(level: 5 | 4 | 3, kind: 'vocab' | 'kanji', stamp: string): SourceDef {
  const page = `${TANOS}/jlpt${level}/${kind}/`;
  return {
    name: `waller-n${level}-${kind}`,
    title: `Waller JLPT N${level} ${kind === 'vocab' ? 'từ vựng' : 'kanji'}`,
    url: `${WAYBACK}/${stamp}id_/${page}`,
    file: `waller-n${level}-${kind}.html`,
    format: 'text',
    version: `archive.org ${stamp}`,
    snapshotOf: page,
    license: 'CC BY',
    licenseUrl: WALLER_LICENSE,
    attribution: WALLER_ATTRIBUTION,
    groups: ['check'],
  };
}

const EDRDG_LICENSE = 'CC BY-SA 4.0 (EDRDG)';
const EDRDG_ATTRIBUTION =
  'This publication has included material from the JMdict and KANJIDIC dictionary files in accordance with the licence ' +
  'provisions of the Electronic Dictionaries Research Group. See https://www.edrdg.org/';
const TATOEBA = 'https://downloads.tatoeba.org/exports/per_language';
const TATOEBA_LICENSE = 'CC BY 2.0 FR (câu trong *_sentences_CC0 là CC0)';

function tatoeba(name: string, path: string): SourceDef {
  return {
    name,
    title: `Tatoeba ${path.split('/').pop()}`,
    url: `${TATOEBA}/${path}`,
    file: path.split('/').pop()!,
    format: 'bz2',
    license: TATOEBA_LICENSE,
    licenseUrl: 'https://tatoeba.org/en/terms_of_use',
    attribution: 'Câu ví dụ từ Tatoeba (https://tatoeba.org), ghi công từng câu theo người viết',
    groups: ['examples'],
  };
}

/** Mọi nguồn (Yêu cầu 1). Nguồn phi thương mại / không rõ giấy phép không được thêm vào đây (CS-2, CS-17, Yêu cầu 5.3). */
export const SOURCES: SourceDef[] = [
  {
    name: 'cefrj',
    title: 'CEFR-J Wordlist 1.6',
    url: 'https://www.cefr-j.org/data/CEFRJ_wordlist_ver1.6.zip',
    file: 'data/cefrj-1.6.csv',
    format: 'text',
    local: true,
    version: '1.6 (2020-03-24)',
    license: 'Dùng được cả thương mại, phải ghi nguồn',
    licenseUrl: 'https://www.cefr-j.org/download.html',
    attribution:
      'The CEFR-J Wordlist Version 1.6. Compiled by Yukio Tono, Tokyo University of Foreign Studies. ' +
      'Retrieved from https://www.cefr-j.org/download.html on 20/11/2026.',
    groups: ['check'],
  },
  waller(5, 'vocab', '20191218172403'),
  waller(4, 'vocab', '20191220044217'),
  waller(3, 'vocab', '20191220044311'),
  waller(5, 'kanji', '20191218172358'),
  waller(4, 'kanji', '20191220044211'),
  waller(3, 'kanji', '20191220044306'),
  {
    name: 'jmdict',
    title: 'JMdict (bản tiếng Anh)',
    url: 'https://www.edrdg.org/pub/Nihongo/JMdict_e.gz',
    file: 'JMdict_e.gz',
    format: 'gz',
    license: EDRDG_LICENSE,
    licenseUrl: 'https://www.edrdg.org/edrdg/licence.html',
    attribution: EDRDG_ATTRIBUTION,
    groups: ['check'],
  },
  {
    name: 'kanjidic2',
    title: 'KANJIDIC2',
    url: 'https://www.edrdg.org/kanjidic/kanjidic2.xml.gz',
    file: 'kanjidic2.xml.gz',
    format: 'gz',
    license: EDRDG_LICENSE,
    licenseUrl: 'https://www.edrdg.org/edrdg/licence.html',
    attribution: EDRDG_ATTRIBUTION,
    groups: ['check'],
  },
  {
    name: 'unihan',
    title: 'Unihan (kVietnamese)',
    url: 'https://www.unicode.org/Public/18.0.0/ucd/Unihan.zip',
    file: 'Unihan-18.0.0.zip',
    format: { zip: 'Unihan_Readings.txt' },
    version: '18.0.0',
    license: 'Unicode License v3',
    licenseUrl: 'https://www.unicode.org/license.txt',
    attribution: 'Unicode Han Database (Unihan), Unicode, Inc.',
    groups: ['check'],
  },
  {
    name: 'emoji-test',
    title: 'Unicode emoji-test.txt (phiên bản từng emoji)',
    url: 'https://www.unicode.org/Public/18.0.0/emoji/emoji-test.txt',
    file: 'emoji-test-18.0.txt',
    format: 'text',
    version: '18.0',
    license: 'Unicode License v3',
    licenseUrl: 'https://www.unicode.org/license.txt',
    attribution: 'Unicode Emoji data, Unicode, Inc.',
    groups: ['check'],
  },
  tatoeba('tatoeba-vie', 'vie/vie_sentences_detailed.tsv.bz2'),
  tatoeba('tatoeba-jpn', 'jpn/jpn_sentences_detailed.tsv.bz2'),
  tatoeba('tatoeba-jpn-cc0', 'jpn/jpn_sentences_CC0.tsv.bz2'),
  tatoeba('tatoeba-vie-eng-links', 'vie/vie-eng_links.tsv.bz2'),
  tatoeba('tatoeba-vie-jpn-links', 'vie/vie-jpn_links.tsv.bz2'),
  // Lớn (≈ 100 MB nén): chỉ tải khi ổ còn chỗ, kiểm `df` trước (spec content-sources, việc 10).
  tatoeba('tatoeba-eng', 'eng/eng_sentences_detailed.tsv.bz2'),
  tatoeba('tatoeba-eng-cc0', 'eng/eng_sentences_CC0.tsv.bz2'),
  {
    name: 'ngsl',
    title: 'New General Service List 1.2 (thống kê tần suất)',
    url: 'https://www.newgeneralservicelist.com/s/NGSL_12_stats.csv',
    file: 'NGSL_12_stats.csv',
    format: 'text',
    version: '1.2',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://www.newgeneralservicelist.com/new-general-service-list',
    attribution: 'New General Service List by Browne, C., Culligan, B., and Phillips, J. (CC BY-SA 4.0)',
    groups: ['frequency'],
  },
  {
    name: 'wikipedia-cs-glossary',
    title: 'Wikipedia: Glossary of computer science (wikitext)',
    url: 'https://en.wikipedia.org/w/index.php?title=Glossary_of_computer_science&action=raw',
    file: 'wikipedia-glossary-of-computer-science.wiki',
    format: 'text',
    license: 'CC BY-SA 4.0',
    licenseUrl:
      'https://en.wikipedia.org/wiki/Wikipedia:Text_of_the_Creative_Commons_Attribution-ShareAlike_4.0_International_License',
    attribution: 'Wikipedia contributors, "Glossary of computer science" (CC BY-SA 4.0)',
    groups: ['it'],
  },
  {
    // Chỉ có bản PDF: thuật ngữ chép tay một lần vào CSV (CS-Q3), cách làm ở data/gdpt-2018-informatics.notice.txt.
    name: 'gdpt-informatics',
    title: 'Chương trình GDPT 2018 môn Tin học (TT 32/2018/TT-BGDĐT), thuật ngữ chép tay',
    url: 'https://thuvienphapluat.vn/van-ban/Giao-duc/Thong-tu-32-2018-TT-BGDDT-Chuong-trinh-giao-duc-pho-thong-322439.aspx',
    file: 'data/gdpt-2018-informatics.csv',
    format: 'text',
    local: true,
    version: 'TT 32/2018, lớp 3–5',
    license: 'Văn bản quy phạm pháp luật, không được bảo hộ quyền tác giả (Luật SHTT điều 15)',
    licenseUrl: 'https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/10/160-vbhn-vpqh.signed.pdf',
    attribution:
      'Chương trình giáo dục phổ thông môn Tin học, ban hành kèm Thông tư 32/2018/TT-BGDĐT của Bộ Giáo dục và Đào tạo',
    groups: ['it'],
  },
  {
    // Lớn (≈ 250 MB nén, gần 1 GB giải nén) và đổi mỗi tháng: lệnh `lichess-puzzles` đọc theo luồng, không qua `readSource`.
    name: 'lichess-puzzles',
    title: 'Lichess puzzle database',
    url: 'https://database.lichess.org/lichess_db_puzzle.csv.zst',
    file: 'lichess_db_puzzle.csv.zst',
    format: 'zst',
    license: 'CC0',
    licenseUrl: 'https://database.lichess.org/#puzzles',
    attribution: 'Câu đố cờ vua lấy từ kho câu đố của Lichess (https://database.lichess.org), CC0',
    groups: ['board'],
  },
];

/** Chọn nguồn theo tên hoặc tên nhóm; rỗng = mọi nguồn. Tên lạ thì báo lỗi. */
export function selectSources(keys: string[], all: SourceDef[] = SOURCES): SourceDef[] {
  if (keys.length === 0) return all;
  const picked = new Set<SourceDef>();
  for (const key of keys) {
    const matched = all.filter((s) => s.name === key || s.groups.includes(key as SourceGroup));
    if (matched.length === 0) throw new Error(`Không có nguồn hay nhóm "${key}"`);
    matched.forEach((s) => picked.add(s));
  }
  return all.filter((s) => picked.has(s));
}
