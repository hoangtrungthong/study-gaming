import {
  englishItemsInText,
  type CreditSentence,
  type CreditSource,
  type CreditsFile,
  type Deck,
  type ExampleSource,
  type LearnItem,
  type Subject,
} from '@study/content';
import { tatoebaLicense } from './parse/tatoeba';
import type { SourceDef } from './sources';
import { KANJI } from './text';
import type { TatoebaLicense, TatoebaSentence } from './types';

/** Bộ lọc câu Tatoeba tầng đầu (CS-Q15): tiếng Anh tối đa 8 từ, tiếng Nhật tối đa 15 ký tự. */
export const EXAMPLE_LIMITS = { enWords: 8, jaChars: 15 } as const;

/**
 * Câu có chữ không hợp trẻ em thì bỏ (Tatoeba là câu cộng đồng viết, có câu người lớn). Người duyệt vẫn đọc từng câu.
 */
export const UNSAFE: Record<'en' | 'ja', RegExp> = {
  en: /\b(sex\w*|kill\w*|dead|die[sd]?|death|gun\w*|beer|wine|drunk|drugs?|stupid|idiot|hate\w*|war|blood\w*|smok\w*|cigarettes?|damn|hell)\b/i,
  ja: /オナニー|セックス|殺|死|酒|たばこ|タバコ|煙草|血|銃|戦争|麻薬|ばか|バカ|馬鹿|くそ|クソ|ビール|ワイン/,
};

/** Một câu Tatoeba đã chọn cho một từ, kèm bản dịch tiếng Việt và ghi công (CS-5). */
export interface ChosenExample {
  itemId: string;
  tatoebaId: number;
  text: string;
  author: string;
  license: TatoebaLicense;
  /** `tatoeba`: bản dịch Việt có sẵn trên Tatoeba (cũng phải ghi công); `ai`: AI dịch qua tiếng Anh. */
  viFrom: ExampleSource['viFrom'];
  vi: string;
  viTatoebaId?: number;
  viAuthor?: string;
  viLicense?: TatoebaLicense;
}

/** `packages/content/data/examples/<môn>.json`. */
export interface ExampleFile {
  subject: Subject;
  examples: ChosenExample[];
}

export interface TatoebaCorpus {
  /** Câu của ngôn ngữ đang học (đã có người viết). */
  target: TatoebaSentence[];
  targetCc0: Set<number>;
  /** Câu tiếng Việt theo id. */
  vie: Map<number, TatoebaSentence>;
  vieCc0: Set<number>;
  /** Liên kết dịch Việt → ngôn ngữ đang học (`vie-<lang>_links`). */
  vieLinks: Map<number, number[]>;
}

/**
 * Câu có qua bộ lọc tầng không (CS-Q15): đủ ngắn và chỉ chứa từ của tầng. Tiếng Anh: mọi chữ phải là một từ của tầng
 * (nhận -s / -es). Tiếng Nhật không tách từ được chắc chắn: mọi kanji phải thuộc kanji của tầng (heuristic, người duyệt xem).
 */
export function passesFilter(
  subject: Subject,
  text: string,
  tier: { items: readonly LearnItem[]; kanji?: ReadonlySet<string> },
): boolean {
  if (subject === 'ja') {
    if (UNSAFE.ja.test(text)) return false;
    if ([...text.replace(/[。、！？!?]/g, '')].length > EXAMPLE_LIMITS.jaChars) return false;
    // Chữ katakana (thường là từ mượn) phải là từ của tầng.
    const terms = new Set(tier.items.map((i) => i.term));
    if ((text.match(/[ァ-ヺー]+/g) ?? []).some((k) => !terms.has(k))) return false;
    return [...text].filter((c) => KANJI.test(c)).every((c) => tier.kanji?.has(c));
  }
  if (UNSAFE.en.test(text)) return false;
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9'-]+/)
    .filter(Boolean);
  if (tokens.length === 0 || tokens.length > EXAMPLE_LIMITS.enWords) return false;
  return tokens.every((t) => englishItemsInText(t, tier.items).length > 0);
}

const JA_BOUNDARY = /[\s。、！？「」『』をがはにもでとやへの]/;

/**
 * Câu có chứa từ đang dạy không. Tiếng Nhật (heuristic): không tính chỗ từ nằm trong một từ dài hơn của tầng (女 trong
 * 女の子); từ chỉ viết かな phải đứng đầu câu hoặc sau dấu câu / trợ từ (にく không khớp 時にくる).
 */
export function containsItem(
  subject: Subject,
  text: string,
  item: LearnItem,
  tierItems: readonly LearnItem[],
): boolean {
  if (subject !== 'ja') return englishItemsInText(text, [item]).length > 0;
  const longer = tierItems.filter((i) => i.term.length > item.term.length && i.term.includes(item.term));
  const kanaOnly = !KANJI.test(item.term);
  for (let at = text.indexOf(item.term); at >= 0; at = text.indexOf(item.term, at + 1)) {
    const covered = longer.some((l) => {
      const start = at - l.term.indexOf(item.term);
      return start >= 0 && text.startsWith(l.term, start);
    });
    if (covered) continue;
    if (kanaOnly && at > 0 && !JA_BOUNDARY.test(text[at - 1]!)) continue;
    return true;
  }
  return false;
}

/**
 * Chọn câu Tatoeba cho các từ (việc 10): câu chứa từ, qua bộ lọc tầng, có người viết, có bản dịch tiếng Việt trực tiếp
 * trên Tatoeba (bản dịch qua tiếng Anh cần bản xuất tiếng Anh, chưa tải — CS-Q15 cho AI viết câu khi không có). Mỗi câu
 * dùng cho một từ; câu ngắn trước. Từ không có câu phù hợp thì không có trong kết quả (AI viết, D-4).
 */
export function chooseExamples(
  subject: Subject,
  items: readonly LearnItem[],
  tier: { items: readonly LearnItem[]; kanji?: ReadonlySet<string> },
  corpus: TatoebaCorpus,
): ChosenExample[] {
  // Đảo liên kết: câu đích → bản dịch Việt.
  const toVie = new Map<number, number[]>();
  for (const [vie, targets] of corpus.vieLinks) {
    for (const t of targets) toVie.set(t, [...(toVie.get(t) ?? []), vie]);
  }
  const usable = corpus.target
    .filter((s) => s.author && toVie.has(s.id) && passesFilter(subject, s.text, tier))
    .sort((a, b) => a.text.length - b.text.length || a.id - b.id);
  const used = new Set<number>();
  const chosen: ChosenExample[] = [];
  for (const item of items) {
    for (const s of usable) {
      if (used.has(s.id) || !containsItem(subject, s.text, item, tier.items)) continue;
      const vie = toVie
        .get(s.id)!
        .map((id) => corpus.vie.get(id))
        .find((v): v is TatoebaSentence & { author: string } => Boolean(v?.author));
      if (!vie) continue;
      used.add(s.id);
      chosen.push({
        itemId: item.id,
        tatoebaId: s.id,
        text: s.text,
        author: s.author!,
        license: tatoebaLicense(s.id, corpus.targetCc0),
        viFrom: 'tatoeba',
        vi: vie.text,
        viTatoebaId: vie.id,
        viAuthor: vie.author,
        viLicense: tatoebaLicense(vie.id, corpus.vieCc0),
      });
      break;
    }
  }
  return chosen;
}

/** Ghi câu đã chọn vào thẻ từ còn trống ví dụ (không đè ví dụ đã có / đã duyệt), kèm `exampleSource`. */
export function applyExamples(deck: Deck, chosen: readonly ChosenExample[]): { deck: Deck; applied: ChosenExample[] } {
  const byItem = new Map(chosen.map((c) => [c.itemId, c]));
  const applied: ChosenExample[] = [];
  const items = deck.items.map((item) => {
    const c = byItem.get(item.id);
    if (!c || item.example) return item;
    applied.push(c);
    return {
      ...item,
      example: c.text,
      exampleVi: c.vi,
      exampleSource: { tatoebaId: c.tatoebaId, author: c.author, license: c.license, viFrom: c.viFrom },
    };
  });
  return { deck: { ...deck, items }, applied };
}

/** Nguồn có dữ liệu trong app ở tầng đầu (Yêu cầu 5.2); nguồn chỉ dùng đối chiếu ghi ở docs/content-authoring.md (CS-9). */
export const IN_APP_SOURCES = ['cefrj', 'waller-n5-vocab', 'gdpt-informatics', 'lichess-puzzles'];

/** Tên / lời ghi công hiện trong app khác bản ghi trong `sources.lock.json` (dễ hiểu hơn cho phụ huynh). */
const IN_APP_TEXT: Record<string, Partial<CreditSource>> = {
  cefrj: { title: 'CEFR-J Wordlist 1.6 (cấp độ từ tiếng Anh)' },
  'waller-n5-vocab': {
    title: 'Danh sách JLPT của Jonathan Waller (cấp độ từ tiếng Nhật)',
    attribution: 'JLPT word lists by Jonathan Waller, tanos.co.uk (CC BY). Cấp JLPT là ước lượng, không chính thức.',
  },
  'gdpt-informatics': {
    title: 'Chương trình GDPT 2018 môn Tin học (thuật ngữ đảo IT)',
    // Yêu cầu 5.2: ghi "Theo Chương trình GDPT 2018…", không ngụ ý Bộ GD&ĐT bảo trợ app.
    attribution:
      'Thuật ngữ theo Chương trình GDPT 2018 (TT 32/2018/TT-BGDĐT và các thông tư sửa đổi). Bộ Giáo dục và Đào tạo ' +
      'không bảo trợ ứng dụng này.',
  },
  'lichess-puzzles': { title: 'Kho câu đố Lichess (câu đố cờ vua)' },
};

export const KANJIVG_CREDIT: CreditSource = {
  name: 'kanjivg',
  title: 'KanjiVG (nét chữ kana)',
  license: 'CC BY-SA 3.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  attribution:
    'Dữ liệu nét chữ lấy từ KanjiVG của Ulrich Apel, https://kanjivg.tagaini.net, đã chỉnh sửa (lấy mẫu điểm của nét); ' +
    'dữ liệu nét trong game chia sẻ lại theo cùng giấy phép CC BY-SA 3.0.',
};

/** Hình emoji đóng gói của bài học (ui-redesign UI-15, `packages/content/src/emoji.ts`). */
export const TWEMOJI_CREDIT: CreditSource = {
  name: 'twemoji',
  title: 'Twemoji (hình emoji)',
  license: 'CC-BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  attribution:
    'Hình emoji lấy từ Twemoji, Copyright 2020 Twitter, Inc and other contributors, bản do jdecked duy trì, ' +
    'https://github.com/jdecked/twemoji. Không chỉnh sửa hình.',
};

const TATOEBA_CREDIT: CreditSource = {
  name: 'tatoeba',
  title: 'Tatoeba (câu ví dụ)',
  license: 'CC BY 2.0 FR / CC0',
  licenseUrl: 'https://creativecommons.org/licenses/by/2.0/fr/',
  attribution: 'Câu ví dụ từ Tatoeba (https://tatoeba.org), ghi công từng câu theo người viết bên dưới',
};

const LANG: Record<Subject, string> = { en: 'eng', ja: 'jpn', it: 'eng' };

/** Sinh `credits.json`: nguồn có dữ liệu trong app + mọi câu Tatoeba đang dùng (câu đích và bản dịch Việt). */
export function buildCredits(sources: readonly SourceDef[], files: readonly ExampleFile[]): CreditsFile {
  const list: CreditSource[] = IN_APP_SOURCES.flatMap((name) => {
    const s = sources.find((x) => x.name === name);
    if (!s) return [];
    return [
      {
        name,
        title: s.title,
        license: s.license,
        licenseUrl: s.licenseUrl,
        attribution: s.attribution,
        ...IN_APP_TEXT[name],
      },
    ];
  });
  list.push(KANJIVG_CREDIT, TWEMOJI_CREDIT);
  const tatoeba = new Map<number, CreditSentence>();
  for (const file of files) {
    for (const e of file.examples) {
      tatoeba.set(e.tatoebaId, {
        id: e.tatoebaId,
        lang: LANG[file.subject],
        text: e.text,
        author: e.author,
        license: e.license,
      });
      if (e.viTatoebaId && e.viAuthor && e.viLicense) {
        tatoeba.set(e.viTatoebaId, {
          id: e.viTatoebaId,
          lang: 'vie',
          text: e.vi,
          author: e.viAuthor,
          license: e.viLicense,
        });
      }
    }
  }
  if (tatoeba.size > 0) list.push(TATOEBA_CREDIT);
  return {
    note: 'Sinh bởi `pnpm content-sources examples` (tools/content-sources/src/examples.ts). Không sửa tay.',
    sources: list,
    tatoeba: [...tatoeba.values()].sort((a, b) => a.id - b.id),
  };
}
