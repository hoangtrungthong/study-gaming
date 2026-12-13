import { afterEach, describe, expect, it } from 'vitest';
import { decks } from './decks';
import {
  DIALOGUE_CHOICES,
  DIALOGUE_SPEAKERS,
  DIALOGUE_TEXT_MAX,
  correctChoice,
  dialogueById,
  dialogueFiles,
  dialogueSegments,
  dialoguesShown,
  levelDialogues,
  validateDialogueFile,
  validateDialogueLevels,
} from './dialogue';
import { phrases } from './phrases';
import { freePlayContent, gameAllowed, islandContent, regions, showDraftRegions } from './regions';
import { collectSpeech, gameNamesVi, speechKey } from './speech';
import { LEVEL_CONTENT, levelHasContent } from './validate';
import type { Dialogue, DialogueFile, Region } from './types';

afterEach(() => showDraftRegions(false));

const dlg = (over: Partial<Dialogue> = {}): Dialogue => ({
  id: 'en-dlg-hi',
  regionId: 'en-r1',
  speaker: 'lily',
  line: 'Hi!',
  lineVi: 'Chào!',
  choices: [
    { text: 'Hi, Lily!', textVi: 'Chào cô!', emoji: '👋', correct: true },
    { text: 'Two.', textVi: 'Hai.', emoji: '2️⃣', correct: false },
  ],
  ...over,
});
const file = (dialogues: Dialogue[], status?: DialogueFile['status'], subject: DialogueFile['subject'] = 'en') => ({
  ...(status ? { status } : {}),
  subject,
  dialogues,
});
const region = (id: string, order: number, status: Region['status'], dialogues?: string[]): Region => ({
  id,
  subject: 'en',
  order,
  titleVi: id,
  titleTarget: id,
  ...(status ? { status } : {}),
  levels: [{ id: `${id}-l1`, game: 'dialog', ...(dialogues ? { dialogues } : {}) }],
});

describe('file lời thoại (phase-2 G6)', () => {
  it('file en, ja hợp lệ, còn draft; chưa vùng thật nào dùng; IT chưa có file', () => {
    for (const s of ['en', 'ja'] as const) {
      const f = dialogueFiles[s]!;
      expect(f.subject).toBe(s);
      expect(f.status).toBe('draft');
      expect(f.dialogues.length).toBeGreaterThanOrEqual(8);
      expect(validateDialogueFile(f, regions[s])).toEqual([]);
    }
    expect(dialogueFiles.it).toBeUndefined();
    for (const s of ['en', 'ja', 'it'] as const) {
      expect(validateDialogueLevels(s, regions[s])).toEqual([]);
      expect(regions[s].flatMap((r) => r.levels).some((l) => l.game === 'dialog' || l.dialogues)).toBe(false);
    }
  });

  it('lời thoại của file draft chỉ có ở bản xem trước; file đã duyệt thì có, theo thứ tự màn, bỏ mã lạ', () => {
    const en = dialogueFiles.en!;
    const level = {
      id: 'l',
      game: 'dialog' as const,
      dialogues: [en.dialogues[1]!.id, 'en-dlg-khong-co', en.dialogues[0]!.id],
    };
    expect(dialoguesShown(en)).toBe(false);
    expect(levelDialogues('en', level)).toEqual([]);
    showDraftRegions(true);
    expect(dialoguesShown(en)).toBe(true);
    expect(levelDialogues('en', level).map((d) => d.id)).toEqual([en.dialogues[1]!.id, en.dialogues[0]!.id]);
    expect(levelDialogues('it', level)).toEqual([]);
    expect(levelDialogues('en', { id: 'l', game: 'dialog' })).toEqual([]);
    showDraftRegions(false);
    const reviewed = { en: file([dlg()]) };
    expect(dialoguesShown(reviewed.en)).toBe(true);
    expect(levelDialogues('en', { id: 'l', game: 'dialog', dialogues: ['en-dlg-hi'] }, reviewed)).toHaveLength(1);
  });

  it('tìm lời thoại theo mã (theo môn ở đầu mã), câu đáp đúng', () => {
    const first = dialogueFiles.ja!.dialogues[0]!;
    expect(dialogueById(first.id)).toBe(first);
    expect(dialogueById('it-dlg-a')).toBeUndefined();
    expect(dialogueById('xx-dlg-a')).toBeUndefined();
    expect(dialogueById('en-dlg-hi', { en: file([dlg()]) })?.line).toBe('Hi!');
    expect(correctChoice(dlg()).text).toBe('Hi, Lily!');
  });

  it('đoạn đọc: lời nhân vật + dịch, câu đáp đúng + dịch (tiếng Nhật theo かな); câu sai không đọc', () => {
    expect(dialogueSegments(decks.en, dlg())).toEqual([
      { lang: 'en', text: 'Hi!' },
      { lang: 'vi', text: 'Chào!', translation: true },
      { lang: 'en', text: 'Hi, Lily!' },
      { lang: 'vi', text: 'Chào cô!', translation: true },
    ]);
    const ja = dialogueById('ja-dlg-tabemasu')!;
    const segs = dialogueSegments(decks.ja, ja);
    expect(segs[0]).toEqual({ lang: 'ja', text: ja.reading });
    expect(segs[2]).toEqual({ lang: 'ja', text: correctChoice(ja).reading });
    expect(segs).toHaveLength(4);
    // Dữ liệu hỏng (không có câu đúng) thì chỉ đọc lời nhân vật
    const broken = dlg({ choices: [{ text: 'x', textVi: 'x', emoji: '❌', correct: false }] });
    expect(dialogueSegments(decks.en, broken)).toHaveLength(2);
  });

  it('kiểm file: id, vùng, nhân vật, chữ, số câu đáp, câu đúng, hình / chữ trùng, status', () => {
    const list = [region('en-r1', 1, undefined)];
    expect(validateDialogueFile(file([dlg()]), list)).toEqual([]);
    const long = 'a'.repeat(DIALOGUE_TEXT_MAX + 1);
    const bad: Dialogue[] = [
      dlg({ id: 'ja-dlg-x', regionId: 'en-r7', speaker: 'haru', line: long, lineVi: ' ' }),
      dlg({ id: 'en-dlg-y', speaker: 'toString', line: '', reading: 'x' }),
      dlg({
        id: 'en-dlg-y',
        choices: [
          { text: 'A', textVi: '', emoji: '', correct: true },
          { text: 'A', textVi: 'b', emoji: '🍎', correct: true, reading: 'a' },
          { text: 'B', textVi: 'b', emoji: '🍎', correct: false },
          { text: 'C', textVi: 'c', emoji: '🐱', correct: false },
          { text: 'D', textVi: 'd', emoji: '🐶', correct: false },
        ],
      }),
      dlg({ id: 'en-dlg-z', choices: [{ text: 'A', textVi: 'a', emoji: '🍎', correct: true }] }),
    ];
    expect(validateDialogueFile({ ...file(bad), status: 'xong' as DialogueFile['status'] }, list)).toEqual([
      'dialogues/en: status phải là draft hoặc reviewed',
      'dialogues/ja-dlg-x: id phải có dạng en-dlg-<slug>',
      'dialogues/ja-dlg-x: vùng "en-r7" không tồn tại',
      'dialogues/ja-dlg-x: nhân vật "haru" không thuộc đảo en',
      `dialogues/ja-dlg-x/line: dài quá ${DIALOGUE_TEXT_MAX} ký tự`,
      'dialogues/ja-dlg-x: thiếu lineVi',
      'dialogues/en-dlg-y: nhân vật "toString" không có trong DIALOGUE_SPEAKERS',
      'dialogues/en-dlg-y/line: thiếu chữ',
      'dialogues/en-dlg-y: trùng id',
      `dialogues/en-dlg-y: cần ${DIALOGUE_CHOICES.min}–${DIALOGUE_CHOICES.max} câu đáp`,
      'dialogues/en-dlg-y: cần đúng một câu đáp đúng',
      'dialogues/en-dlg-y/choice 1: thiếu textVi',
      'dialogues/en-dlg-y/choice 1: thiếu emoji (Mầm chọn bằng hình)',
      'dialogues/en-dlg-y/choice 2: reading chỉ dùng cho tiếng Nhật',
      'dialogues/en-dlg-y/choice 2: trùng câu đáp khác',
      'dialogues/en-dlg-y/choice 3: emoji trùng câu đáp khác',
      `dialogues/en-dlg-z: cần ${DIALOGUE_CHOICES.min}–${DIALOGUE_CHOICES.max} câu đáp`,
    ]);
  });

  it('kiểm tiếng Nhật: câu có kanji cần reading, reading chỉ gồm かな', () => {
    const ja = (over: Partial<Dialogue>) =>
      dlg({
        id: 'ja-dlg-a',
        regionId: 'ja-r1',
        speaker: 'haru',
        line: 'こんにちは！',
        choices: [
          { text: '山です。', textVi: 'núi', emoji: '⛰️', correct: true },
          { text: 'ねこ', reading: 'neko', textVi: 'mèo', emoji: '🐱', correct: false },
        ],
        ...over,
      });
    const list = [{ ...region('ja-r1', 1, undefined), subject: 'ja' as const }];
    expect(validateDialogueFile(file([ja({ line: '水です。' })], 'draft', 'ja'), list)).toEqual([
      'dialogues/ja-dlg-a/line: câu có kanji phải có reading bằng かな',
      'dialogues/ja-dlg-a/choice 1: câu có kanji phải có reading bằng かな',
      'dialogues/ja-dlg-a/choice 2: reading chỉ gồm かな/カナ',
    ]);
    expect(
      validateDialogueFile(file([ja({ line: '水です。', reading: 'みずです。', choices: [] })], 'draft', 'ja'), list),
    ).toEqual([
      `dialogues/ja-dlg-a: cần ${DIALOGUE_CHOICES.min}–${DIALOGUE_CHOICES.max} câu đáp`,
      'dialogues/ja-dlg-a: cần đúng một câu đáp đúng',
    ]);
  });

  it('màn dialog: lời thoại có thật, không thuộc vùng sau, dialogues chỉ ở màn dialog, vùng đã duyệt không dùng file draft', () => {
    const f = file([dlg(), dlg({ id: 'en-dlg-later', regionId: 'en-r2' })], 'draft');
    expect(validateDialogueLevels('en', [region('en-r1', 1, 'draft', ['en-dlg-hi'])], f)).toEqual([]);
    expect(validateDialogueLevels('en', [region('en-r1', 1, undefined, ['en-dlg-hi'])], file(f.dialogues))).toEqual([]);
    expect(
      validateDialogueLevels(
        'en',
        [region('en-r1', 1, 'draft', ['en-dlg-khac', 'en-dlg-later']), region('en-r2', 2, 'draft', ['en-dlg-later'])],
        f,
      ),
    ).toEqual([
      'en/en-r1-l1: lời thoại "en-dlg-khac" không tồn tại',
      'en/en-r1-l1: lời thoại "en-dlg-later" thuộc vùng sau (en-r2)',
    ]);
    // Lời thoại gắn vùng không có trong đảo cũng coi là "vùng sau"
    expect(validateDialogueLevels('en', [region('en-r1', 1, 'draft', ['en-dlg-later'])], f)).toEqual([
      'en/en-r1-l1: lời thoại "en-dlg-later" thuộc vùng sau (en-r2)',
    ]);
    expect(validateDialogueLevels('en', [region('en-r1', 1, 'reviewed', ['en-dlg-hi'])], f)).toEqual([
      'en/en-r1-l1: vùng đã duyệt không được dùng lời thoại của file còn draft',
    ]);
    expect(validateDialogueLevels('en', [region('en-r1', 1, undefined)], f)).toEqual([
      'en/en-r1-l1: vùng đã duyệt không được dùng lời thoại của file còn draft',
    ]);
    const odd: Region = {
      ...region('en-r1', 1, 'draft'),
      levels: [{ id: 'en-r1-l1', game: 'match', items: [], dialogues: ['x'] }],
    };
    expect(validateDialogueLevels('en', [odd], f)).toEqual(['en/en-r1-l1: dialogues chỉ dùng cho màn dialog']);
    // Đảo chưa có file lời thoại (IT): mã nào cũng không tồn tại
    expect(validateDialogueLevels('it', [{ ...region('it-r1', 1, 'draft', ['it-dlg-a']), subject: 'it' }])).toEqual([
      'it/it-r1-l1: lời thoại "it-dlg-a" không tồn tại',
    ]);
  });

  it('trò dialog: cả ba đảo, cần dialogues (LEVEL_CONTENT), có tên tiếng Việt; câu mới có trong danh sách âm thanh', () => {
    expect([gameAllowed('dialog', 'en'), gameAllowed('dialog', 'ja'), gameAllowed('dialog', 'it')]).toEqual([
      true,
      true,
      true,
    ]);
    expect(Object.hasOwn(LEVEL_CONTENT, 'dialog')).toBe(true);
    expect(levelHasContent({ id: 'l', game: 'dialog' })).toBe(false);
    expect(levelHasContent({ id: 'l', game: 'dialog', dialogues: ['en-dlg-hi'] })).toBe(true);
    expect(gameNamesVi.dialog).toBe('Ai Nói Gì');
    expect(Object.values(DIALOGUE_SPEAKERS).map((s) => s.subject)).toEqual(['en', 'ja', 'it', 'it']);
    const d = dialogueFiles.en!.dialogues[0]!;
    const keys = new Set(collectSpeech([decks.en], { dialogues: [{ deck: decks.en, dialogues: [d] }] }).map(speechKey));
    for (const s of dialogueSegments(decks.en, d)) expect(keys.has(speechKey(s))).toBe(true);
    expect(keys.has(`vi|${phrases.dialogIntro}`)).toBe(true);
    expect(keys.has(`vi|${gameNamesVi.dialog}`)).toBe(true);
  });

  it('gộp màn (Chơi tự do, cả đảo) giữ mọi lời thoại không trùng; đảo chưa có màn dialog thì không có nội dung', () => {
    const list = [
      region('en-r1', 1, 'draft', ['en-dlg-a', 'en-dlg-b']),
      region('en-r2', 2, 'draft', ['en-dlg-b', 'en-dlg-c']),
    ];
    expect(islandContent('en', 'dialog', list).dialogues).toEqual(['en-dlg-a', 'en-dlg-b', 'en-dlg-c']);
    expect(freePlayContent('en', 'dialog', ['en-r1-l1'], list)).toEqual({
      id: 'en-dialog-free',
      game: 'dialog',
      dialogues: ['en-dlg-a', 'en-dlg-b'],
    });
    expect(freePlayContent('en', 'dialog', ['en-r1-l1'])).toBeNull();
  });
});
