import type { Deck, LearnItem, Region, Sentence, SentenceDeck, Subject } from '@study/content';
import { cefrOf, dictionaryForms, jlptOf } from './levels';
import type { LockEntry } from './lock';
import { emojiKey } from './parse/emoji';
import type { JmdictIndex } from './parse/jmdict';
import { isKana, KANJI } from './text';
import type { CefrjEntry, KanjiEntry, WallerWord } from './types';
import { normalizeMeaning, sameSyllable } from './vietnamese';

/** Nguồn đã đọc; nguồn nào chưa tải thì bỏ trống và phần kiểm tương ứng được ghi "chưa có nguồn". */
export interface CheckSources {
  cefrj?: Map<string, CefrjEntry[]>;
  /** Lemma NGSL viết thường (chỉ để ghi chú tần suất). */
  ngsl?: Set<string>;
  waller?: WallerWord[];
  jmdict?: JmdictIndex;
  kanjidic?: Map<string, KanjiEntry>;
  unihan?: Map<string, string[]>;
  /** emoji (đã bỏ FE0F) → phiên bản emoji. */
  emoji?: Map<string, number>;
  /** Thuật ngữ Wikipedia "Glossary of computer science". */
  itGlossary?: string[];
}

export interface CheckContent {
  decks: Record<Subject, Deck>;
  sentenceDecks: Partial<Record<Subject, SentenceDeck>>;
  regions: Record<Subject, Region[]>;
}

export type FindingKind = 'meaning' | 'reading' | 'hanviet' | 'not-found' | 'level' | 'emoji' | 'untaught';

export interface Finding {
  kind: FindingKind;
  subject: Subject;
  /** Id từ hoặc id câu. */
  id: string;
  /** Chữ để người duyệt nhận ra (từ / câu). */
  text: string;
  message: string;
}

/** Một dòng bảng tra nghĩa tiếng Nhật: nghĩa tiếng Việt cạnh nghĩa tiếng Anh của JMdict. */
export interface MeaningRow {
  id: string;
  term: string;
  meaningVi: string;
  glosses: string[];
  /** Từ tiếng Anh cùng nghĩa tiếng Việt trong bộ en (cầu nối để so). */
  pivot?: string;
  verdict: 'ok' | 'mismatch' | 'review';
}

export interface CheckResult {
  findings: Finding[];
  meaningRows: MeaningRow[];
  /** Phần kiểm bị bỏ vì chưa có nguồn. */
  missing: string[];
  counts: { items: number; sentences: number };
}

/** Emoji có phiên bản lớn hơn mức này bị đánh dấu (máy cũ không hiện được, `docs/content-authoring.md` mục 7). */
export const MAX_EMOJI_VERSION = 12;

const SUBJECTS: Subject[] = ['en', 'ja', 'it'];
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Gloss tiếng Anh có chứa từ `word` (nguyên từ, không phân biệt hoa thường, nhận số nhiều -s / -es). */
export function glossHas(glosses: string[], word: string): boolean {
  const pattern = new RegExp(`\\b${escapeRegExp(word.toLowerCase())}(?:s|es)?\\b`);
  return glosses.some((g) => pattern.test(g.toLowerCase()));
}

/** Các từ của bộ bài xuất hiện trong câu (heuristic để người duyệt xem, không chính xác tuyệt đối). */
export function itemsInSentence(subject: Subject, sentence: Sentence, items: LearnItem[]): LearnItem[] {
  if (subject === 'ja') {
    const text = sentence.chunks.join('');
    return items.filter((item) => {
      const stem = item.term.replace(/[ぁ-ゖ]+$/, '');
      const needles = KANJI.test(item.term) && stem ? [item.term, stem] : [item.term];
      return needles.some((n) => (isKana(n) ? n.length >= 2 : true) && text.includes(n));
    });
  }
  const tokens = sentence.chunks
    .join(' ')
    .toLowerCase()
    .split(/[^a-z0-9'-]+/)
    .filter(Boolean);
  const joined = ` ${tokens.join(' ')} `;
  return items.filter((item) => {
    const term = item.term.toLowerCase();
    if (term.includes(' ')) return joined.includes(` ${term} `);
    const plurals = [term, `${term}s`, `${term}es`, term.replace(/y$/, 'ies')];
    return tokens.some((t) => plurals.includes(t));
  });
}

/** Chạy mọi phần đối chiếu (Yêu cầu 3.2, CS-4, CS-7). Không sửa dữ liệu, chỉ đánh dấu để người duyệt. */
export function runChecks(content: CheckContent, sources: CheckSources): CheckResult {
  const findings: Finding[] = [];
  const meaningRows: MeaningRow[] = [];
  const missing: string[] = [];
  const add = (kind: FindingKind, subject: Subject, id: string, text: string, message: string) =>
    findings.push({ kind, subject, id, text, message });

  checkEnglish(content.decks.en, sources, add, missing);
  checkJapanese(content.decks.ja, content.decks.en, sources, add, meaningRows, missing);
  checkIt(content.decks.it, sources, add, missing);
  checkEmoji(content, sources, add, missing);
  checkUntaught(content, add);

  const sentences = Object.values(content.sentenceDecks).reduce((n, d) => n + d.sentences.length, 0);
  const items = SUBJECTS.reduce((n, s) => n + content.decks[s].items.length, 0);
  return { findings, meaningRows, missing, counts: { items, sentences } };
}

type Add = (kind: FindingKind, subject: Subject, id: string, text: string, message: string) => void;

function checkEnglish(deck: Deck, sources: CheckSources, add: Add, missing: string[]) {
  const { cefrj, ngsl } = sources;
  if (!cefrj) {
    missing.push('en: từ có trong CEFR-J và cấp CEFR (chưa có nguồn cefrj)');
    return;
  }
  for (const item of deck.items) {
    const match = cefrOf(item, cefrj);
    if (match.candidates.length === 0) {
      const words = item.term.toLowerCase().split(/\s+/);
      const parts = words.length > 1 && words.every((w) => cefrj.has(w)) ? ' (từng chữ thì có)' : '';
      const inNgsl = ngsl ? (ngsl.has(item.term.toLowerCase()) ? '; có trong NGSL' : '; không có trong NGSL') : '';
      add('not-found', 'en', item.id, item.term, `không có trong CEFR-J 1.6${parts}${inNgsl}`);
      continue;
    }
    const list = match.candidates.map((c) => `${c.level} (${c.note})`).join(', ');
    if (!match.level) {
      const posNote = match.posNotFound ? ` (dữ liệu ghi từ loại ${item.pos}, CEFR-J không có)` : '';
      add('level', 'en', item.id, item.term, `CEFR-J ghi nhiều cấp theo từ loại: ${list}${posNote} — chưa gắn`);
    } else if (item.cefr && item.cefr !== match.level) {
      const byPos = match.viaPos ? ` — theo từ loại ${item.pos}: ${match.level}` : '';
      add('level', 'en', item.id, item.term, `dữ liệu ghi ${item.cefr}, CEFR-J ghi ${list}${byPos}`);
    }
  }
}

function checkJapanese(deck: Deck, en: Deck, sources: CheckSources, add: Add, rows: MeaningRow[], missing: string[]) {
  const { jmdict, waller, kanjidic, unihan } = sources;
  const pivots = new Map<string, string>();
  for (const item of en.items) pivots.set(normalizeMeaning(item.meaningVi), item.term);

  if (!jmdict) missing.push('ja: nghĩa, cách đọc, từ có trong JMdict (chưa có nguồn jmdict)');
  if (!waller) missing.push('ja: cấp JLPT theo Waller (chưa có nguồn waller-*)');
  if (!kanjidic && !unihan) missing.push('ja: âm Hán Việt (chưa có nguồn kanjidic2 / unihan)');

  for (const item of deck.items) {
    const forms = dictionaryForms(item.term);
    const readingForms = dictionaryForms(item.reading ?? item.term);

    if (jmdict) {
      const found = forms.some((f) => jmdict.lookup(f).length > 0);
      if (!found) add('not-found', 'ja', item.id, item.term, 'không có trong JMdict');
      else {
        if (KANJI.test(item.term) && item.reading) {
          const valid = [...new Set(forms.flatMap((f) => jmdict.readingsOf(f)))];
          if (valid.length > 0 && !readingForms.some((r) => valid.includes(r))) {
            add('reading', 'ja', item.id, item.term, `reading 「${item.reading}」, JMdict: ${valid.join('、')}`);
          }
        }
        const glosses = [...new Set(forms.flatMap((f, i) => jmdict.glossesOf(f, readingForms[i])))];
        const pivot = pivots.get(normalizeMeaning(item.meaningVi));
        const verdict = pivot ? (glossHas(glosses, pivot) ? 'ok' : 'mismatch') : 'review';
        const row: MeaningRow = { id: item.id, term: item.term, meaningVi: item.meaningVi, glosses, verdict };
        if (pivot) row.pivot = pivot;
        rows.push(row);
        if (verdict === 'mismatch') {
          const shown = glosses.slice(0, 6).join('; ');
          add('meaning', 'ja', item.id, item.term, `"${item.meaningVi}" (= en "${pivot}") nhưng JMdict: ${shown}`);
        }
      }
    }

    if (waller) {
      const match = jlptOf(item, waller);
      const list = match.candidates.map((c) => `${c.level} (${c.note})`).join(', ');
      if (match.candidates.length === 0) {
        add('not-found', 'ja', item.id, item.term, 'không có trong danh sách Waller N5–N3');
      } else if (!match.level) {
        add('level', 'ja', item.id, item.term, `Waller ghi nhiều cấp: ${list} — chưa gắn`);
      } else if (item.jlpt && item.jlpt !== match.level) {
        add('level', 'ja', item.id, item.term, `dữ liệu ghi ${item.jlpt}, Waller ghi ${list}`);
      }
    }

    if (item.hanViet && (kanjidic || unihan)) checkHanViet(item, kanjidic, unihan, add);
  }
}

function checkHanViet(
  item: LearnItem,
  kanjidic: Map<string, KanjiEntry> | undefined,
  unihan: Map<string, string[]> | undefined,
  add: Add,
) {
  const chars = [...item.term].filter((c) => KANJI.test(c));
  const syllables = item.hanViet!.trim().split(/\s+/);
  if (chars.length !== syllables.length) {
    add(
      'hanviet',
      'ja',
      item.id,
      item.term,
      `${chars.length} chữ kanji nhưng hanViet "${item.hanViet}" có ${syllables.length} âm`,
    );
    return;
  }
  chars.forEach((char, i) => {
    const syllable = syllables[i]!;
    const kd = kanjidic?.get(char)?.vietnam ?? [];
    const uh = unihan?.get(char) ?? [];
    const inKd = kd.some((r) => sameSyllable(r, syllable));
    const inUh = uh.some((r) => sameSyllable(r, syllable));
    const sources = `KANJIDIC2: ${kd.join(', ') || '—'}; Unihan: ${uh.join(', ') || '—'}`;
    if (kd.length === 0 && uh.length === 0) {
      add('hanviet', 'ja', item.id, item.term, `${char} = ${syllable}: không nguồn nào có âm tiếng Việt`);
    } else if (kd.length > 0 ? !inKd : !inUh) {
      add('hanviet', 'ja', item.id, item.term, `${char} = ${syllable} lệch nguồn (${sources})`);
    }
  });
}

function checkIt(deck: Deck, sources: CheckSources, add: Add, missing: string[]) {
  if (!sources.itGlossary) {
    missing.push('it: thuật ngữ có trong Wikipedia glossary (chưa có nguồn wikipedia-cs-glossary)');
    return;
  }
  const known = new Set<string>();
  for (const term of sources.itGlossary) {
    const lower = term.toLowerCase();
    known.add(lower.replace(/\s*\([^)]*\)\s*/g, ' ').trim());
    for (const [, inner] of lower.matchAll(/\(([^)]*)\)/g)) known.add(inner!.trim());
  }
  // Glossary này ở mức đại học, thiếu từ đời thường (keyboard, mouse…) là bình thường: gộp một dòng cho gọn báo cáo.
  const absent = deck.items.filter((item) => !known.has(item.term.toLowerCase()));
  if (absent.length > 0) {
    add(
      'not-found',
      'it',
      `${absent.length}/${deck.items.length} thuật ngữ`,
      absent.map((i) => i.term).join(', '),
      'không có trong Wikipedia "Glossary of computer science" (glossary mức đại học, thiếu chưa chắc là sai)',
    );
  }
}

function checkEmoji(content: CheckContent, sources: CheckSources, add: Add, missing: string[]) {
  const versions = sources.emoji;
  if (!versions) {
    missing.push('emoji: phiên bản Unicode (chưa có nguồn emoji-test)');
    return;
  }
  const check = (subject: Subject, id: string, emoji: string | undefined) => {
    if (!emoji) return;
    const version = versions.get(emojiKey(emoji));
    if (version === undefined)
      add('emoji', subject, id, emoji, 'không có trong emoji-test.txt (không phải emoji chuẩn?)');
    else if (version > MAX_EMOJI_VERSION) add('emoji', subject, id, emoji, `emoji E${version}, mới hơn Unicode 12`);
  };
  for (const subject of SUBJECTS) {
    for (const item of content.decks[subject].items) check(subject, item.id, item.emoji);
    for (const s of content.sentenceDecks[subject]?.sentences ?? []) check(subject, s.id, s.emoji);
  }
}

/** Câu ở màn Xếp Câu / Nghe Chọn dùng từ của bộ bài chưa là từ mới ở màn đó hoặc trước đó (Yêu cầu 2.3). */
function checkUntaught(content: CheckContent, add: Add) {
  for (const subject of SUBJECTS) {
    const deck = content.sentenceDecks[subject];
    if (!deck) continue;
    const byId = new Map(deck.sentences.map((s) => [s.id, s]));
    const used = new Set<string>();
    const taught = new Set<string>();
    const regions = [...content.regions[subject]].sort((a, b) => a.order - b.order);
    for (const level of regions.flatMap((r) => r.levels)) {
      level.newWords?.forEach((id) => taught.add(id));
      for (const id of level.sentences ?? []) {
        used.add(id);
        const sentence = byId.get(id);
        if (!sentence) continue;
        const untaught = itemsInSentence(subject, sentence, content.decks[subject].items).filter(
          (i) => !taught.has(i.id),
        );
        if (untaught.length > 0) {
          const words = untaught.map((i) => `${i.term} (${i.id})`).join(', ');
          add('untaught', subject, id, sentence.chunks.join(' '), `màn ${level.id} dùng từ chưa dạy: ${words}`);
        }
      }
    }
    for (const s of deck.sentences) {
      if (!used.has(s.id))
        add('untaught', subject, s.id, s.chunks.join(' '), 'câu chưa dùng ở màn nào (không kiểm được)');
    }
  }
}

const KIND_TITLES: Record<FindingKind, string> = {
  meaning: 'Nghĩa tiếng Việt lệch nghĩa tiếng Anh của nguồn',
  reading: 'Cách đọc lệch JMdict',
  hanviet: 'Âm Hán Việt lệch KANJIDIC2 / Unihan',
  'not-found': 'Từ không có trong nguồn',
  level: 'Cấp CEFR / JLPT cần người chọn hoặc lệch nguồn',
  emoji: 'Emoji mới hơn Unicode 12',
  untaught: 'Câu dùng từ chưa dạy',
};

const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\n/g, ' ');

export interface ReportMeta {
  date: string;
  lock: LockEntry[];
  /** Ghi chú thêm (vd. kết quả gắn cấp). */
  notes?: string[];
}

/** Viết báo cáo Markdown `docs/content-review/<ngày>.md` cho chủ sản phẩm duyệt (CS-6). */
export function renderReport(result: CheckResult, meta: ReportMeta): string {
  const out: string[] = [];
  out.push(`# Đối chiếu nội dung với nguồn mở — ${meta.date}`, '');
  out.push(
    'Sinh bởi `pnpm content-check` (`tools/content-sources/src/check.ts`). Đây là **danh sách nghi vấn** để người duyệt ' +
      'xem, tính bằng heuristic: công cụ không tự sửa dữ liệu, và một dòng ở đây chưa chắc là lỗi (CS-6).',
    '',
  );
  out.push(`Đã xét ${result.counts.items} từ và ${result.counts.sentences} câu.`, '');

  out.push('## Nguồn đã dùng', '');
  if (meta.lock.length === 0) out.push('Chưa tải nguồn nào (`pnpm content-sources fetch`).', '');
  else {
    out.push('| Nguồn | Phiên bản / ngày tải | Giấy phép | sha256 |', '|---|---|---|---|');
    for (const e of meta.lock) {
      const version = [e.version, e.retrieved].filter(Boolean).join(' · ');
      const license = `[${cell(e.license)}](${e.licenseUrl})`;
      out.push(`| ${cell(e.title)} | ${cell(version)} | ${license} | \`${e.sha256.slice(0, 12)}\` |`);
    }
    // Báo cáo trích nghĩa JMdict (BY-SA) nên ghi công đúng chữ nguồn yêu cầu (CS-1).
    const credits = [...new Set(meta.lock.map((e) => e.attribution))];
    out.push('', 'Ghi công:', '', ...credits.map((a) => `- ${a}`), '');
  }

  if (result.missing.length > 0) {
    out.push('## Phần chưa kiểm (thiếu nguồn)', '', ...result.missing.map((m) => `- ${m}`), '');
  }

  out.push('## Tóm tắt', '', '| Loại | Số dòng |', '|---|---|');
  const kinds = Object.keys(KIND_TITLES) as FindingKind[];
  kinds.forEach((kind, i) => {
    out.push(`| ${i + 1}. ${KIND_TITLES[kind]} | ${result.findings.filter((f) => f.kind === kind).length} |`);
  });
  out.push('');

  kinds.forEach((kind, i) => {
    out.push(`## ${i + 1}. ${KIND_TITLES[kind]}`, '');
    const list = result.findings.filter((f) => f.kind === kind);
    if (list.length === 0) out.push('Không có.', '');
    else {
      out.push('| Môn | Id | Chữ | Ghi chú |', '|---|---|---|---|');
      for (const f of list) out.push(`| ${f.subject} | \`${f.id}\` | ${cell(f.text)} | ${cell(f.message)} |`);
      out.push('');
    }
  });

  const review = result.meaningRows.filter((r) => r.verdict !== 'mismatch');
  if (review.length > 0) {
    out.push(
      '## Bảng tra nghĩa tiếng Nhật (JMdict)',
      '',
      'Cột "Nghĩa JMdict" trích từ JMdict (CC BY-SA 4.0, EDRDG; ghi công ở mục "Nguồn đã dùng"). ' +
        '`ok`: nghĩa tiếng Việt trùng một từ tiếng Anh của bộ en và từ đó có trong nghĩa JMdict. `review`: không có cầu ' +
        'nối, người duyệt tự so nghĩa tiếng Việt với nghĩa tiếng Anh.',
      '',
      '| Id | Từ | Nghĩa tiếng Việt | Nghĩa JMdict | Kết quả |',
      '|---|---|---|---|---|',
    );
    for (const r of review) {
      const glosses = r.glosses.slice(0, 6).join('; ');
      out.push(`| \`${r.id}\` | ${cell(r.term)} | ${cell(r.meaningVi)} | ${cell(glosses)} | ${r.verdict} |`);
    }
    out.push('');
  }

  if (meta.notes?.length) out.push('## Ghi chú', '', ...meta.notes.map((n) => `- ${n}`), '');
  return `${out.join('\n').trimEnd()}\n`;
}
