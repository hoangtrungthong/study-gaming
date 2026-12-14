import type { BugFile, Deck, Region } from '@study/content';
import { describe, expect, it } from 'vitest';
import { planRelease } from './release';

// Săn Bọ (phase-2 I3): đoạn code mẫu của file `draft` không được ra người chơi qua lệnh phát hành
const deck: Deck = { subject: 'it', titleVi: 'Đảo IT', titleTarget: 'IT', termLang: 'en', items: [] };
const region: Region = {
  id: 'it-r1',
  subject: 'it',
  order: 1,
  titleVi: 'Phố Code',
  titleTarget: 'Code Town',
  status: 'draft',
  levels: [{ id: 'it-r1-l1', game: 'bug', snippets: ['it-bug-a'] }],
};
const bugs = (status: BugFile['status']): BugFile => ({
  status,
  snippets: [{ id: 'it-bug-a', lang: 'python', lines: ['a = 1', 'b = a +'], bugLine: 2, explainVi: 'Thiếu số.' }],
});
const plan = (file?: BugFile) =>
  planRelease({
    subject: 'it',
    numbers: [1],
    tiers: [{ tier: 'kids', regions: [region] }],
    released: [],
    deck,
    mazes: [],
    kanaChars: new Set(),
    ...(file ? { bugs: file } : {}),
  });
const DRAFT_ERROR = 'it/it-r1-l1: vùng đã duyệt dùng đoạn code của file bugs còn draft';

describe('phát hành vùng có màn Săn Bọ', () => {
  it('file đoạn code còn draft thì chặn lô; đã duyệt hoặc không có file thì không báo lỗi này', () => {
    expect(plan(bugs('draft')).errors).toContain(DRAFT_ERROR);
    expect(plan(bugs('reviewed')).errors).not.toContain(DRAFT_ERROR);
    expect(plan().errors).not.toContain(DRAFT_ERROR);
  });
});
