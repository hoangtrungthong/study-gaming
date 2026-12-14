import { dialogueFiles, type Deck, type Region } from '@study/content';
import { describe, expect, it } from 'vitest';
import { planRelease } from './release';

// Ai Nói Gì (phase-2 G6): lời thoại của file `draft` (bản nháp AI soạn) không được ra người chơi qua lệnh phát hành
const deck: Deck = { subject: 'en', titleVi: 'Đảo Anh', titleTarget: 'English', termLang: 'en', items: [] };
const id = dialogueFiles.en!.dialogues[0]!.id;
const region = (dialogues: string[]): Region => ({
  id: 'en-r1',
  subject: 'en',
  order: 1,
  titleVi: 'Bến Cảng',
  titleTarget: 'Harbor',
  status: 'draft',
  levels: [{ id: 'en-r1-l1', game: 'dialog', dialogues }],
});
const plan = (r: Region) =>
  planRelease({
    subject: 'en',
    numbers: [1],
    tiers: [{ tier: 'A1', regions: [r] }],
    released: [],
    deck,
    mazes: [],
    kanaChars: new Set(),
  });

describe('phát hành vùng có màn Ai Nói Gì', () => {
  it('file lời thoại còn draft thì chặn lô; mã lời thoại lạ cũng báo', () => {
    expect(dialogueFiles.en!.status).toBe('draft');
    expect(plan(region([id])).errors).toContain(
      'en/en-r1-l1: vùng đã duyệt không được dùng lời thoại của file còn draft',
    );
    expect(plan(region(['en-dlg-khong-co'])).errors).toContain(
      'en/en-r1-l1: lời thoại "en-dlg-khong-co" không tồn tại',
    );
  });
});
