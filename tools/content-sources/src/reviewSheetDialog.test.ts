import { dialogueFiles, type Deck, type DialogueFile, type Region } from '@study/content';
import { describe, expect, it } from 'vitest';
import { dialogueReviewRows, buildReviewSheet, LEVEL_REVIEW_ROWS, renderReviewMarkdown } from './reviewSheet';

// Bảng duyệt lời thoại Ai Nói Gì (phase-2 G6): file riêng để không đụng test chung của bảng duyệt
const files: Partial<Record<'en' | 'ja', DialogueFile>> = {
  ja: {
    status: 'draft',
    subject: 'ja',
    dialogues: [
      {
        id: 'ja-dlg-a',
        regionId: 'ja-r1',
        speaker: 'haru',
        line: '何を 食べますか。',
        reading: 'なにを たべますか。',
        lineVi: 'Cháu ăn gì?',
        choices: [
          { text: 'パンです。', textVi: 'Bánh mì.', emoji: '🍞', correct: true },
          { text: '山です。', reading: 'やまです。', textVi: 'Núi.', emoji: '⛰️', correct: false },
          { text: 'ねこ', textVi: 'Mèo.', emoji: '🐱', correct: false },
        ],
      },
      {
        id: 'ja-dlg-b',
        regionId: 'ja-r1',
        speaker: 'ai-do',
        line: 'こんにちは',
        lineVi: 'Chào',
        choices: [
          { text: 'はい', reading: 'はい', textVi: 'Vâng', emoji: '👍', correct: true },
          { text: 'いいえ', textVi: 'Không', emoji: '👎', correct: false },
        ],
      },
    ],
  },
};

describe('bảng duyệt lời thoại Ai Nói Gì', () => {
  it('mỗi lời thoại của màn một dòng: nhân vật + lời, cách đọc, dịch, câu đáp đúng, câu đáp sai; mã lạ chỉ ghi mã', () => {
    expect(
      dialogueReviewRows({ id: 'x', game: 'dialog', dialogues: ['ja-dlg-a', 'ja-dlg-b', 'ja-dlg-khong-co'] }, files),
    ).toEqual([
      {
        kind: 'lời thoại',
        id: 'ja-dlg-a',
        term: 'Ông Haru: 何を 食べますか。',
        reading: 'なにを たべますか。',
        meaningVi: 'Cháu ăn gì?',
        emoji: '🍞',
        example: 'パンです。',
        exampleVi: 'Bánh mì.',
        explainVi: '⛰️ 山です。 (やまです。) (Núi.); 🐱 ねこ (Mèo.)',
      },
      {
        kind: 'lời thoại',
        id: 'ja-dlg-b',
        term: 'ai-do: こんにちは',
        reading: '',
        meaningVi: 'Chào',
        emoji: '👍',
        example: 'はい (はい)',
        exampleVi: 'Vâng',
        explainVi: '👎 いいえ (Không)',
      },
      { kind: 'lời thoại', id: 'ja-dlg-khong-co', term: 'ja-dlg-khong-co' },
    ]);
    expect(dialogueReviewRows({ id: 'x', game: 'match', items: [] }, files)).toEqual([]);
    // Lời thoại không có câu đúng (dữ liệu hỏng, validateDialogueFile báo lỗi): cột câu đúng để trống
    const broken: Partial<Record<'en', DialogueFile>> = {
      en: {
        subject: 'en',
        dialogues: [
          {
            id: 'en-dlg-x',
            regionId: 'en-r1',
            speaker: 'lily',
            line: 'Hi',
            lineVi: 'Chào',
            choices: [{ text: 'No', textVi: 'Không', emoji: '👎', correct: false }],
          },
        ],
      },
    };
    expect(dialogueReviewRows({ id: 'x', game: 'dialog', dialogues: ['en-dlg-x'] }, broken)[0]).toMatchObject({
      emoji: '',
      example: '',
      exampleVi: '',
      explainVi: '👎 No (Không)',
    });
  });

  it('màn dialog của vùng draft ra bảng "lời thoại" riêng (đọc file thật, kể cả file còn draft)', () => {
    const real = dialogueFiles.en!.dialogues[0]!;
    const level = { id: 'en-r9-l1', game: 'dialog' as const, dialogues: [real.id] };
    expect(LEVEL_REVIEW_ROWS.flatMap((f) => f(level))).toEqual(dialogueReviewRows(level));
    const deck: Deck = { subject: 'en', titleVi: 'Đảo Anh', titleTarget: 'English', termLang: 'en', items: [] };
    const region: Region = {
      id: 'en-r9',
      subject: 'en',
      order: 9,
      titleVi: 'Phố Nói',
      titleTarget: 'Talk Town',
      status: 'draft',
      levels: [level],
    };
    const sheet = buildReviewSheet('en', [region], deck);
    expect(sheet.rows).toHaveLength(1);
    expect(sheet.rows[0]).toMatchObject({ kind: 'lời thoại', levelId: 'en-r9-l1', id: real.id });
    const md = renderReviewMarkdown(sheet, '2026-12-13');
    expect(md).toContain('| Màn | Trò | Mã | Lời nhân vật | Cách đọc | Dịch | Hình câu đúng | Câu đáp đúng |');
    expect(md).toContain('Ai Nói Gì');
  });
});
