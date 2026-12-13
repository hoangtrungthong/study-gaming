import { afterEach, describe, expect, it } from 'vitest';
import { decks } from './decks';
import { phrases } from './phrases';
import { freePlayContent, gameAllowed, islandContent, regions, showDraftRegions } from './regions';
import {
  collectSpeech,
  gameNamesVi,
  speechKey,
  storyChoiceSegments,
  storyNodeSegments,
  storySpeech,
  storyTitleSegments,
} from './speech';
import {
  isStoryFork,
  levelStory,
  STORY_FREE_WORDS,
  STORY_LIMITS,
  storyFile,
  storyPath,
  storyShown,
  storyWordProblems,
  taughtUpTo,
  validateStoryFile,
  validateStoryLevels,
} from './stories';
import { englishItemsInText } from './sentenceWords';
import { levelHasContent } from './validate';
import type { Region, Story, StoryFile, StoryNode } from './types';

afterEach(() => showDraftRegions(false));

const fork = (id: string, text: string, next: string): StoryNode => ({
  id,
  text,
  textVi: 'Dịch',
  askVi: 'Hỏi gì?',
  choices: [
    { text: 'A cat', textVi: 'Mèo', emoji: '🐈', next, correct: true },
    { text: 'A dog', textVi: 'Chó', emoji: '🐕', next: id, correct: false },
  ],
});
const story = (): Story => ({
  id: 'en-story-t',
  regionId: 'en-r3',
  title: 'The Cat',
  titleVi: 'Mèo',
  nodes: [
    fork('n1', 'The cat is black.', 'n2'),
    fork('n2', 'The dogs are white.', 'n3'),
    fork('n3', 'A red bird and a baby duck.', 'n4'),
    { id: 'n4', text: 'Hello, friends! Tomo am home.', textVi: 'Chào các bạn!' },
  ],
});
const file = (stories: Story[], status?: StoryFile['status']): StoryFile => ({
  ...(status ? { status } : {}),
  stories,
});
const check = (s: Story) => validateStoryFile(file([s]), decks.en, regions.en);
const taughtR3 = taughtUpTo(regions.en, 'en-r3')!;

describe('file truyện (phase-2 E3)', () => {
  it('file nháp hợp lệ, còn draft, một truyện cho mỗi vùng 3–5; chưa vùng nào có màn truyện', () => {
    expect(validateStoryFile(storyFile, decks.en, regions.en)).toEqual([]);
    expect(storyFile.status).toBe('draft');
    expect(storyFile.stories.map((s) => s.regionId)).toEqual(['en-r3', 'en-r4', 'en-r5']);
    for (const s of ['en', 'ja', 'it'] as const) {
      expect(validateStoryLevels(s, regions[s])).toEqual([]);
      expect(regions[s].flatMap((r) => r.levels).some((l) => l.game === 'story' || l.story)).toBe(false);
    }
  });

  it('từ được dùng thêm không có trong bộ từ tiếng Anh', () => {
    for (const word of STORY_FREE_WORDS) expect(englishItemsInText(word, decks.en.items)).toEqual([]);
  });

  it('truyện của file draft chỉ có ở bản xem trước; file đã duyệt thì có', () => {
    const level = { id: 'l', game: 'story' as const, story: storyFile.stories[0]!.id };
    expect(storyShown()).toBe(false);
    expect(levelStory(level)).toBeUndefined();
    showDraftRegions(true);
    expect(storyShown()).toBe(true);
    expect(levelStory(level)?.id).toBe(storyFile.stories[0]!.id);
    showDraftRegions(false);
    const reviewed = file([story()]);
    expect(storyShown(reviewed)).toBe(true);
    expect(levelStory({ id: 'l', game: 'story', story: 'en-story-t' }, reviewed)?.id).toBe('en-story-t');
    expect(levelStory({ id: 'l', game: 'story', story: 'khac' }, reviewed)).toBeUndefined();
  });

  it('Chơi tự do / cả đảo gộp màn truyện: giữ truyện của màn đầu', () => {
    const r: Region = {
      id: 'en-r3',
      subject: 'en',
      order: 3,
      titleVi: 'v',
      titleTarget: 'v',
      levels: [
        { id: 'en-r3-l1', game: 'story', story: 'en-story-a' },
        { id: 'en-r3-l2', game: 'story', story: 'en-story-b' },
      ],
    };
    expect(freePlayContent('en', 'story', ['en-r3-l1', 'en-r3-l2'], [r])?.story).toBe('en-story-a');
    expect(islandContent('en', 'story', [r]).story).toBe('en-story-a');
    expect(islandContent('en', 'story', []).story).toBeUndefined();
  });

  it('trò story chỉ ở đảo tiếng Anh, màn cần story, có tên đọc', () => {
    expect(gameAllowed('story', 'en')).toBe(true);
    expect(gameAllowed('story', 'ja')).toBe(false);
    expect(gameAllowed('story', 'it')).toBe(false);
    expect(levelHasContent({ id: 'x', game: 'story', story: 'en-story-t' })).toBe(true);
    expect(levelHasContent({ id: 'x', game: 'story', items: ['en-cat'] })).toBe(false);
    expect(gameNamesVi.story).toBe('Truyện Nghe Chọn Nhánh');
    expect(phrases.storyIntro && phrases.storyWrong && phrases.storyEnd).toBeTruthy();
  });

  it('từ đã dạy: từ vùng đầu tới hết vùng của truyện', () => {
    expect(taughtUpTo(regions.en, 'en-r99')).toBeUndefined();
    expect(taughtR3.has('en-cat')).toBe(true);
    expect(taughtR3.has('en-gray')).toBe(true);
    expect(taughtR3.has('en-grandma')).toBe(false);
  });
});

describe('kiểm từ của truyện', () => {
  it('từ đã dạy, dạng số nhiều, is / are / am, Tomo thì được', () => {
    expect(
      storyWordProblems(
        'Tomo and the cats are friends. I am…',
        decks.en,
        new Set(['en-cat', 'en-and', 'en-the', 'en-friend', 'en-i']),
      ),
    ).toEqual({
      untaught: [],
      unknown: [],
    });
  });

  it('từ của bộ từ chưa dạy tới vùng và chữ ngoài bộ từ bị báo, mỗi chữ một lần', () => {
    expect(storyWordProblems('The grandma is in the jungle, jungle!', decks.en, taughtR3)).toEqual({
      untaught: ['in', 'grandma'],
      unknown: ['jungle'],
    });
  });

  it("đuôi sở hữu 's, dấu gạch rời không tính là chữ; từ sở hữu chưa dạy vẫn bị báo", () => {
    expect(storyWordProblems("The cat's baby - a duck’s egg", decks.en, taughtR3)).toEqual({
      untaught: [],
      unknown: [],
    });
    expect(storyWordProblems("Grandma's cat", decks.en, taughtR3)).toEqual({ untaught: ['grandma'], unknown: [] });
  });

  it('từ chưa dạy trùng dạng -s của từ đã dạy (news của new) vẫn bị báo', () => {
    const taught = new Set(['en-new', 'en-her']);
    expect(storyWordProblems('news hers', decks.en, taught).untaught.sort()).toEqual(['hers', 'news']);
  });

  it('cụm nhiều chữ đã dạy thì các chữ của cụm được dùng', () => {
    const iceCream = decks.en.items.find((i) => i.term === 'ice cream')!;
    expect(storyWordProblems('ice cream', decks.en, new Set([iceCream.id]))).toEqual({ untaught: [], unknown: [] });
    // Cụm không có trong câu thì chữ lẻ của cụm không tính là đã dạy
    expect(storyWordProblems('cream', decks.en, new Set([iceCream.id])).unknown).toEqual([]);
    expect(storyWordProblems('ice', decks.en, new Set([iceCream.id]))).toEqual({ untaught: ['ice'], unknown: [] });
  });
});

describe('validateStoryFile', () => {
  it('truyện mẫu hợp lệ', () => {
    expect(check(story())).toEqual([]);
  });

  it('status, id, vùng, tên', () => {
    expect(validateStoryFile({ status: 'x' as never, stories: [] }, decks.en, regions.en)).toEqual([
      'stories: status phải là draft hoặc reviewed',
    ]);
    const s = { ...story(), id: 'story-t', title: ' ', regionId: 'en-r1' };
    expect(check(s)).toEqual(
      expect.arrayContaining([
        'story/story-t: id phải bắt đầu bằng "en-story-"',
        'story/story-t: truyện chỉ có từ vùng 3',
        'story/story-t: thiếu tên truyện',
      ]),
    );
    expect(check({ ...story(), regionId: 'ja-r3' })).toEqual([
      'story/en-story-t: vùng "ja-r3" không có ở đảo tiếng Anh',
    ]);
    const jaRegion: Region = { ...regions.en[2]!, subject: 'ja' };
    expect(validateStoryFile(file([story()]), decks.en, [jaRegion])).toEqual([
      'story/en-story-t: vùng "en-r3" không có ở đảo tiếng Anh',
    ]);
    expect(validateStoryFile(file([story(), story()]), decks.en, regions.en)).toEqual([
      'story/en-story-t: trùng id',
      'story/en-story-t: vùng en-r3 đã có truyện khác',
    ]);
  });

  it('chỉ dùng từ đã học: tên, đoạn, lựa chọn', () => {
    const s = story();
    s.title = 'The Grandma';
    s.nodes[0]!.text = 'The cat is in a jungle.';
    s.nodes[0]!.choices![0]!.text = 'A pet';
    expect(check(s)).toEqual([
      'story/en-story-t/title: dùng từ chưa dạy tới en-r3: grandma',
      'story/en-story-t/n1: dùng từ chưa dạy tới en-r3: in',
      'story/en-story-t/n1: từ không có trong bộ từ: jungle',
      'story/en-story-t/n1/1: dùng từ chưa dạy tới en-r3: pet',
    ]);
    // Cùng truyện đặt ở vùng 4 thì in, grandma, pet đã dạy
    expect(check({ ...s, regionId: 'en-r4' })).toEqual(['story/en-story-t/n1: từ không có trong bộ từ: jungle']);
  });

  it('số đoạn, id đoạn, chữ của đoạn', () => {
    const s = story();
    s.nodes = s.nodes.slice(1);
    expect(check(s)).toContain('story/en-story-t: cần 4–6 đoạn');
    const t = story();
    t.nodes[1] = { ...t.nodes[1]!, id: '' };
    t.nodes[2] = { ...t.nodes[2]!, text: 'x'.repeat(STORY_LIMITS.text + 1) };
    t.nodes[3] = { ...t.nodes[3]!, textVi: '' };
    expect(check(t)).toEqual(
      expect.arrayContaining([
        'story/en-story-t: có đoạn thiếu id',
        `story/en-story-t/n3: text dài quá ${STORY_LIMITS.text} ký tự`,
        'story/en-story-t/n4: thiếu text hoặc textVi',
      ]),
    );
    const u = story();
    u.nodes[3] = { ...u.nodes[3]!, id: 'n1' };
    expect(check(u)).toContain('story/en-story-t/n1: trùng id đoạn');
  });

  it('đoạn kết không có câu hỏi; chỗ rẽ có câu hỏi vừa đọc và đúng 2 lựa chọn, một đúng, khác hình', () => {
    const s = story();
    s.nodes[3]!.askVi = 'Hỏi?';
    s.nodes[0]!.askVi = '';
    s.nodes[1]!.askVi = 'x'.repeat(STORY_LIMITS.ask + 1);
    s.nodes[2]!.choices = [...s.nodes[2]!.choices!, { ...s.nodes[2]!.choices![1]!, emoji: '🐸' }];
    expect(check(s)).toEqual([
      'story/en-story-t/n1: chỗ rẽ thiếu askVi',
      `story/en-story-t/n2: askVi dài quá ${STORY_LIMITS.ask} ký tự`,
      'story/en-story-t/n3: chỗ rẽ cần đúng 2 lựa chọn',
      'story/en-story-t/n4: askVi chỉ ở chỗ rẽ',
    ]);
    const t = story();
    t.nodes[0]!.choices![1]!.correct = true;
    t.nodes[0]!.choices![1]!.emoji = '🐈';
    expect(check(t)).toEqual(
      expect.arrayContaining([
        'story/en-story-t/n1: cần đúng 1 lựa chọn đúng',
        'story/en-story-t/n1: hai lựa chọn trùng hình',
        'story/en-story-t/n1/2: lựa chọn đúng phải đi tới đoạn khác',
      ]),
    );
  });

  it('lựa chọn: có chữ, dịch, hình; đúng đi tiếp, sai quay về chỗ rẽ', () => {
    const s = story();
    const [a, b] = s.nodes[0]!.choices!;
    a!.textVi = '';
    b!.emoji = ' ';
    s.nodes[1]!.choices![0]!.text = 'x'.repeat(STORY_LIMITS.choice + 1);
    s.nodes[1]!.choices![1]!.next = 'n3';
    s.nodes[2]!.choices![0]!.next = 'n9';
    expect(check(s)).toEqual([
      'story/en-story-t/n1/1: lựa chọn thiếu text hoặc textVi',
      'story/en-story-t/n1/2: lựa chọn thiếu emoji',
      `story/en-story-t/n2/1: lựa chọn dài quá ${STORY_LIMITS.choice} ký tự`,
      'story/en-story-t/n2/1: từ không có trong bộ từ: xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
      'story/en-story-t/n2/2: lựa chọn sai phải quay về chỗ rẽ "n2"',
      'story/en-story-t/n3/1: đoạn "n9" không tồn tại',
      'story/en-story-t: đi theo lựa chọn đúng không tới được đoạn kết',
    ]);
    const t = story();
    delete t.nodes[0]!.choices![0]!.emoji;
    expect(check(t)).toContain('story/en-story-t/n1/1: lựa chọn thiếu emoji');
  });

  it('đường truyện: vòng thì không tới kết; đoạn lẻ không nằm trên đường', () => {
    const s = story();
    s.nodes[2]!.choices![0]!.next = 'n1';
    expect(storyPath(s)).toEqual({ ids: ['n1', 'n2', 'n3'], end: false });
    expect(check(s)).toContain('story/en-story-t: đi theo lựa chọn đúng không tới được đoạn kết');
    const t = story();
    t.nodes[1]!.choices![0]!.next = 'n4';
    expect(storyPath(t)).toEqual({ ids: ['n1', 'n2', 'n4'], end: true });
    expect(check(t)).toEqual(['story/en-story-t: đoạn không nằm trên đường truyện: n3']);
    expect(storyPath({ ...story(), nodes: [] })).toEqual({ ids: [], end: false });
    expect(isStoryFork(story().nodes[0]!)).toBe(true);
    expect(isStoryFork(story().nodes[3]!)).toBe(false);
  });
});

describe('validateStoryLevels', () => {
  const region = (status: Region['status'], storyId = 'en-story-t', id = 'en-r3'): Region => ({
    id,
    subject: 'en',
    order: 3,
    titleVi: 'v',
    titleTarget: 'v',
    ...(status ? { status } : {}),
    levels: [{ id: `${id}-l1`, game: 'story', story: storyId }],
  });

  it('vùng draft dùng file draft được; vùng đã duyệt chỉ dùng file đã duyệt', () => {
    expect(validateStoryLevels('en', [region('draft')], file([story()], 'draft'))).toEqual([]);
    expect(validateStoryLevels('en', [region(undefined)], file([story()]))).toEqual([]);
    expect(validateStoryLevels('en', [region('reviewed')], file([story()], 'draft'))).toEqual([
      'en/en-r3-l1: vùng đã duyệt không được dùng truyện còn draft',
    ]);
    expect(validateStoryLevels('en', [region(undefined)], file([story()], 'draft'))).toEqual([
      'en/en-r3-l1: vùng đã duyệt không được dùng truyện còn draft',
    ]);
  });

  it('truyện có thật, của chính vùng; story chỉ ở màn story', () => {
    expect(validateStoryLevels('en', [region('draft', 'en-story-khac')], file([story()]))).toEqual([
      'en/en-r3-l1: truyện "en-story-khac" không tồn tại',
    ]);
    expect(validateStoryLevels('en', [region('draft', 'en-story-t', 'en-r4')], file([story()]))).toEqual([
      'en/en-r4-l1: truyện "en-story-t" thuộc vùng en-r3',
    ]);
    const odd: Region = {
      ...region('draft'),
      levels: [{ id: 'en-r3-l1', game: 'match', items: ['en-cat'], story: 'x' }],
    };
    expect(validateStoryLevels('en', [odd], file([story()]))).toEqual(['en/en-r3-l1: story chỉ dùng cho màn story']);
  });
});

describe('giọng đọc của truyện', () => {
  it('tên, đoạn (kèm câu hỏi ở chỗ rẽ), lựa chọn: câu tiếng Anh + dòng dịch', () => {
    const s = story();
    expect(storyTitleSegments(s)).toEqual([
      { lang: 'en', text: 'The Cat' },
      { lang: 'vi', text: 'Mèo', translation: true },
    ]);
    expect(storyNodeSegments(s.nodes[0]!)).toEqual([
      { lang: 'en', text: 'The cat is black.' },
      { lang: 'vi', text: 'Dịch', translation: true },
      { lang: 'vi', text: 'Hỏi gì?' },
    ]);
    expect(storyNodeSegments(s.nodes[3]!)).toHaveLength(2);
    expect(storyChoiceSegments(s.nodes[0]!.choices![0]!)).toEqual([
      { lang: 'en', text: 'A cat' },
      { lang: 'vi', text: 'Mèo', translation: true },
    ]);
  });

  it('danh sách âm thanh gom mọi câu của truyện', () => {
    const keys = collectSpeech([], { stories: storyFile.stories }).map(speechKey);
    for (const s of storyFile.stories) for (const seg of storySpeech(s)) expect(keys).toContain(speechKey(seg));
    expect(keys).toContain(`vi|${phrases.storyWrong}`);
  });
});
