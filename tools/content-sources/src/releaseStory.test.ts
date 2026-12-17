import { storyFile, type Deck, type Region, type Story, type StoryFile } from '@study/content';
import { describe, expect, it } from 'vitest';
import { planRelease } from './release';

// Truyện (phase-2 E3): truyện của file `draft`, truyện không có hoặc truyện sai không được ra người chơi qua lệnh phát hành
const deck: Deck = {
  subject: 'en',
  titleVi: 'Đảo Anh',
  titleTarget: 'English',
  termLang: 'en',
  items: ['the', 'a', 'cat', 'dog'].map((term) => ({ id: `en-${term}`, term, emoji: '🐈', meaningVi: term })),
};
const fork = (id: string, next: string) => ({
  id,
  text: 'The cat is a cat.',
  textVi: 'Con mèo là mèo.',
  askVi: 'Con gì?',
  choices: [
    { text: 'A cat', textVi: 'Mèo', emoji: '🐈', next, correct: true },
    { text: 'A dog', textVi: 'Chó', emoji: '🐕', next: id, correct: false },
  ],
});
const story = (id: string, regionId: string, nodes = 4): Story => ({
  id,
  regionId,
  title: 'The Cat',
  titleVi: 'Con mèo',
  nodes: [fork('n1', 'n2'), fork('n2', 'n3'), fork('n3', 'n4'), { id: 'n4', text: 'A dog!', textVi: 'Con chó!' }].slice(
    4 - nodes,
  ),
});
const region = (n: number, status: Region['status'], storyId?: string): Region => ({
  id: `en-r${n}`,
  subject: 'en',
  order: n,
  titleVi: `Vùng ${n}`,
  titleTarget: `Region ${n}`,
  status,
  levels: [
    {
      id: `en-r${n}-l1`,
      game: 'match',
      items: ['en-cat'],
      ...(n === 1 ? { newWords: ['en-the', 'en-a', 'en-cat', 'en-dog'] } : {}),
    },
    ...(storyId ? [{ id: `en-r${n}-l2`, game: 'story' as const, story: storyId }] : []),
  ],
});
const GOOD = 'en-story-tot';
/** Đảo: vùng 1–2 đã phát hành, vùng 3 (lô) dùng truyện tốt, vùng 4 (draft, ngoài lô) dùng truyện hỏng (thiếu đoạn). */
const island = (batchStory: string | undefined = GOOD) => [
  region(1, 'reviewed'),
  region(2, 'reviewed', 'en-story-cu'),
  region(3, 'draft', batchStory),
  region(4, 'draft', 'en-story-hong'),
];
const file = (status?: string, stories = [story(GOOD, 'en-r3'), story('en-story-hong', 'en-r4', 3)]): StoryFile => ({
  ...(status ? { status: status as StoryFile['status'] } : {}),
  stories,
});
const plan = (stories: StoryFile | undefined, numbers = [3], batchStory?: string) =>
  planRelease({
    subject: 'en',
    numbers,
    tiers: [{ tier: 'A1', regions: island(batchStory) }],
    released: [],
    deck,
    mazes: [],
    kanaChars: new Set(),
    ...(stories ? { stories } : {}),
  });
const storyErrors = (errors: string[]) => errors.filter((e) => /stor|truyện/.test(e));

describe('phát hành vùng có màn Truyện', () => {
  it('file truyện còn draft thì chặn lô; không truyền file thì dùng file đóng gói (đang draft)', () => {
    expect(plan(file('draft')).errors).toContain('en/en-r3-l2: vùng đã duyệt không được dùng truyện còn draft');
    expect(storyFile.status).toBe('draft');
    expect(plan(undefined, [3], storyFile.stories[0]!.id).errors).toContain(
      'en/en-r3-l2: vùng đã duyệt không được dùng truyện còn draft',
    );
  });

  it('truyện không có, của vùng khác, truyện sai, status sai của file thì chặn lô', () => {
    expect(storyErrors(plan(file('reviewed'), [3], 'en-story-khong-co').errors)).toEqual([
      'en/en-r3-l2: truyện "en-story-khong-co" không tồn tại',
    ]);
    expect(storyErrors(plan(file('reviewed'), [3], 'en-story-hong').errors)).toEqual([
      'en/en-r3-l2: truyện "en-story-hong" thuộc vùng en-r4',
      'story/en-story-hong: cần 4–6 đoạn',
    ]);
    const untaught = { ...story(GOOD, 'en-r3'), title: 'The bird' };
    expect(storyErrors(plan(file('reviewed', [untaught])).errors)).toEqual([
      'story/en-story-tot/title: từ không có trong bộ từ: bird',
    ]);
    expect(storyErrors(plan(file('xong')).errors)).toEqual(['stories: status phải là draft hoặc reviewed']);
  });

  it('truyện đúng, file đã duyệt (hoặc thiếu status) thì qua; lỗi của vùng ngoài lô không chặn lô', () => {
    expect(storyErrors(plan(file('reviewed')).errors)).toEqual([]);
    expect(storyErrors(plan(file()).errors)).toEqual([]);
    // Lô gồm vùng 4 (truyện hỏng) thì bị chặn
    expect(storyErrors(plan(file('reviewed'), [3, 4]).errors)).toContain('story/en-story-hong: cần 4–6 đoạn');
  });

  it('lô không có màn truyện thì lỗi của file truyện không chặn lô', () => {
    expect(storyErrors(plan(file('xong', [story('sai-ma', 'en-r9')]), [3], '').errors)).toEqual([]);
  });
});
