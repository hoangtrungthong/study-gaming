import { describe, expect, it } from 'vitest';
import { BUG_EXPLAIN_MAX, BUG_LINE_MAX, BUG_LINES_MAX, bugFile, levelSnippets, validateBugFile } from './bugs';
import { decks, subjects } from './decks';
import { freePlayContent, gameAllowed, islandContent, mazes, regions, sentenceDecks } from './regions';
import { collectSpeech, gameNamesVi, speechKey } from './speech';
import { phrases } from './phrases';
import { levelHasContent, validateRegions } from './validate';
import type { BugFile, BugSnippet, Region } from './types';

const snippet = (over: Partial<BugSnippet> = {}): BugSnippet => ({
  id: 'it-bug-add',
  lang: 'python',
  lines: ['def add(a, b):', '    return a - b'],
  bugLine: 2,
  explainVi: 'Hàm cộng mà lại trừ.',
  ...over,
});

describe('file đoạn code Săn Bọ', () => {
  it('file thật hợp lệ, còn draft, chỉ có đoạn mẫu (nội dung chờ tầng IT sau, P2-Q17)', () => {
    expect(validateBugFile(bugFile)).toEqual([]);
    expect(bugFile.status).toBe('draft');
    expect(bugFile.snippets.length).toBeGreaterThan(0);
    for (const s of bugFile.snippets) expect(s.id).toMatch(/^it-bug-sample-/);
  });

  it('vùng thật không dùng đoạn code: không có màn Săn Bọ, không vùng nào trỏ tới đoạn mẫu', () => {
    for (const subject of subjects) {
      const levels = regions[subject].flatMap((r) => r.levels);
      expect(levels.filter((l) => l.game === 'bug' || l.snippets)).toEqual([]);
      expect(validateRegions(subject, regions[subject], { decks, sentenceDecks, mazes, bugs: bugFile })).toEqual([]);
    }
  });

  it('đoạn hợp lệ không có lỗi; status thiếu hoặc reviewed cũng hợp lệ', () => {
    expect(validateBugFile({ snippets: [snippet()] })).toEqual([]);
    expect(validateBugFile({ status: 'reviewed', snippets: [snippet(), snippet({ id: 'it-bug-2' })] })).toEqual([]);
  });

  it('đoạn mẫu (-sample-) chỉ ở file draft: duyệt file mà còn đoạn mẫu thì lỗi', () => {
    const sample = snippet({ id: 'it-bug-sample-01' });
    expect(validateBugFile({ status: 'draft', snippets: [sample] })).toEqual([]);
    expect(validateBugFile({ status: 'reviewed', snippets: [sample] })).toEqual([
      'bugs/it-bug-sample-01: đoạn mẫu chỉ ở file draft',
    ]);
    expect(validateBugFile({ snippets: [sample] })).toHaveLength(1);
  });

  it('báo từng lỗi: id, trùng, ngôn ngữ, số dòng, tab, dòng dài, bugLine, lời giải thích', () => {
    const file = {
      status: 'done',
      snippets: [
        snippet({ id: 'Bug 1', lang: 'js' as 'python', lines: ['x = 1', ''], bugLine: 2, explainVi: ' ' }),
        snippet({ id: 'it-bug-a', lines: ['\tx = 1', 'y'.repeat(BUG_LINE_MAX + 1)], bugLine: 3 }),
        snippet({ id: 'it-bug-a', bugLine: 1.5, explainVi: 'a'.repeat(BUG_EXPLAIN_MAX + 1) }),
        snippet({ id: 'it-bug-b', lines: Array.from({ length: BUG_LINES_MAX + 1 }, (_, i) => `x = ${i}`) }),
      ],
    } as unknown as BugFile;
    expect(validateBugFile(file)).toEqual([
      'bugs: status phải là draft hoặc reviewed',
      'bugs/Bug 1: id phải có dạng it-bug-<slug>',
      'bugs/Bug 1: lang phải là python',
      'bugs/Bug 1: cần ít nhất 2 dòng có code',
      'bugs/Bug 1: bugLine trỏ vào dòng trống',
      'bugs/Bug 1: thiếu explainVi',
      'bugs/it-bug-a: dòng 1 thụt lề bằng tab, dùng dấu cách',
      `bugs/it-bug-a: dòng 2 dài quá ${BUG_LINE_MAX} ký tự`,
      'bugs/it-bug-a: bugLine phải từ 1 tới 2',
      'bugs/it-bug-a: trùng id',
      'bugs/it-bug-a: bugLine phải từ 1 tới 2',
      `bugs/it-bug-a: explainVi dài quá ${BUG_EXPLAIN_MAX} ký tự`,
      `bugs/it-bug-b: quá ${BUG_LINES_MAX} dòng`,
    ]);
    // Ký tự có dấu tính là một ký tự
    expect(
      validateBugFile({ snippets: [snippet({ lines: ['# ' + 'ề'.repeat(BUG_LINE_MAX - 2), 'x'], bugLine: 2 })] }),
    ).toEqual([]);
  });

  it('levelSnippets: đoạn của màn theo thứ tự màn, bỏ id không có', () => {
    const file: BugFile = { snippets: [snippet({ id: 'it-bug-1' }), snippet({ id: 'it-bug-2' })] };
    const level = { id: 'it-r1-l1', game: 'bug' as const, snippets: ['it-bug-2', 'khong-co', 'it-bug-1'] };
    expect(levelSnippets(level, file).map((s) => s.id)).toEqual(['it-bug-2', 'it-bug-1']);
    expect(levelSnippets({ id: 'x', game: 'bug' }, file)).toEqual([]);
    expect(levelSnippets({ id: 'x', game: 'bug', snippets: [bugFile.snippets[0]!.id] })).toEqual([bugFile.snippets[0]]);
  });
});

describe('Săn Bọ trong vùng', () => {
  const region = (over: Partial<Region> = {}): Region => ({
    id: 'it-r1',
    subject: 'it',
    order: 1,
    titleVi: 'Vùng',
    titleTarget: 'Region',
    levels: [{ id: 'it-r1-l1', game: 'bug', snippets: ['it-bug-1'] }],
    ...over,
  });
  const content = (bugs?: BugFile) => ({ decks, sentenceDecks, mazes, ...(bugs ? { bugs } : {}) });
  const reviewed: BugFile = { status: 'reviewed', snippets: [snippet({ id: 'it-bug-1' })] };

  it('chỉ đảo IT; màn cần có đoạn code', () => {
    expect(gameAllowed('bug', 'it')).toBe(true);
    expect(gameAllowed('bug', 'en')).toBe(false);
    expect(gameAllowed('bug', 'ja')).toBe(false);
    expect(levelHasContent({ id: 'x', game: 'bug', snippets: ['it-bug-1'] })).toBe(true);
    expect(levelHasContent({ id: 'x', game: 'bug', snippets: [] })).toBe(false);
    expect(levelHasContent({ id: 'x', game: 'bug', items: ['it-cpu'] })).toBe(false);
    expect(validateRegions('it', [region({ levels: [{ id: 'it-r1-l1', game: 'bug' }] })], content())).toEqual([
      'it/it-r1-l1: màn bug chưa có nội dung',
    ]);
  });

  it('đoạn code phải có trong file; vùng đã duyệt không dùng file còn draft, vùng draft thì được', () => {
    expect(validateRegions('it', [region()], content(reviewed))).toEqual([]);
    expect(validateRegions('it', [region()], content())).toEqual([]);
    const missing = region({ levels: [{ id: 'it-r1-l1', game: 'bug', snippets: ['it-bug-1', 'it-bug-x'] }] });
    expect(validateRegions('it', [missing], content(reviewed))).toEqual([
      'it/it-r1-l1: đoạn code "it-bug-x" không tồn tại',
    ]);
    const draft: BugFile = { ...reviewed, status: 'draft' };
    expect(validateRegions('it', [region()], content(draft))).toEqual([
      'it/it-r1-l1: vùng đã duyệt dùng đoạn code của file bugs còn draft',
    ]);
    expect(validateRegions('it', [region({ status: 'reviewed' })], content(draft))).toHaveLength(1);
    expect(validateRegions('it', [region({ status: 'draft' })], content(draft))).toEqual([]);
  });

  it('Chơi tự do / nội dung đảo gộp đoạn code của các màn Săn Bọ, không trùng', () => {
    const list = [
      region({
        levels: [
          { id: 'it-r1-l1', game: 'bug', snippets: ['it-bug-1', 'it-bug-2'] },
          { id: 'it-r1-l2', game: 'match', items: ['it-cpu'] },
          { id: 'it-r1-l3', game: 'bug', snippets: ['it-bug-2', 'it-bug-3'] },
        ],
      }),
    ];
    expect(islandContent('it', 'bug', list).snippets).toEqual(['it-bug-1', 'it-bug-2', 'it-bug-3']);
    expect(freePlayContent('it', 'bug', ['it-r1-l1'], list)).toEqual({
      id: 'it-bug-free',
      game: 'bug',
      snippets: ['it-bug-1', 'it-bug-2'],
    });
    // Chưa mở màn Săn Bọ nào: khoá, không lấy đoạn code của màn chưa mở
    expect(freePlayContent('it', 'bug', ['it-r1-l2'], list)).toBeNull();
    expect(islandContent('it', 'match', list).snippets).toBeUndefined();
  });

  it('tên trò, lời Tomo và lời giải thích vào danh sách âm thanh; code không đọc', () => {
    expect(gameNamesVi.bug).toBe('Săn Bọ');
    const keys = collectSpeech([decks.it], { bugs: [snippet()] }).map(speechKey);
    expect(keys).toContain('vi|Săn Bọ');
    expect(keys).toContain(`vi|${phrases.bugIntro}`);
    expect(keys).toContain(`vi|${phrases.bugWrong}`);
    expect(keys).toContain('vi|Hàm cộng mà lại trừ.');
    expect(keys.some((k) => k.includes('return a - b'))).toBe(false);
    expect(collectSpeech([decks.it]).map(speechKey)).not.toContain('vi|Hàm cộng mà lại trừ.');
  });
});
