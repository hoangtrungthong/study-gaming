import { afterEach, describe, expect, it } from 'vitest';
import { decks } from './decks';
import {
  N5_KANJI,
  hanVietName,
  kanjiFormulaText,
  kanjiPartSegment,
  kanjiPartsFile,
  kanjiPartsShown,
  kanjiPromptSegments,
  kanjiSolvedSegments,
  kanjiSpeech,
  levelKanji,
  validateKanjiLevels,
  validateKanjiParts,
} from './kanjiParts';
import { regions, showDraftRegions } from './regions';
import { collectSpeech, speechKey } from './speech';
import type { KanjiPart, KanjiPartsFile, Region } from './types';

const kyuu: KanjiPart = {
  kanji: '休',
  parts: ['人', '木'],
  hanViet: 'HƯU',
  meaningVi: 'nghỉ ngơi',
  emoji: '😌',
  on: 'キュウ',
  kun: 'やすむ',
  explainVi: 'Người dựa vào gốc cây để nghỉ ngơi.',
};
const hon: KanjiPart = {
  kanji: '本',
  parts: ['木', '一'],
  hanViet: 'BẢN',
  meaningVi: 'sách',
  emoji: '📚',
  on: 'ホン',
  explainVi: 'Gốc cây.',
  itemId: 'ja-hon',
};
const names = {
  人: { hanViet: 'NHÂN', meaningVi: 'người' },
  木: { hanViet: 'MỘC', meaningVi: 'cây' },
  一: { hanViet: 'NHẤT', meaningVi: 'một' },
};
const sample: KanjiPartsFile = { names, kanji: [kyuu, hon] };

afterEach(() => showDraftRegions(false));

describe('bảng ghép kanji (phase-2 J3)', () => {
  it('file thật hợp lệ, còn draft, 20–30 chữ, mọi chữ thuộc 79 kanji N5', () => {
    expect(validateKanjiParts(kanjiPartsFile, decks.ja)).toEqual([]);
    expect(kanjiPartsFile.status).toBe('draft');
    expect(kanjiPartsFile.kanji.length).toBeGreaterThanOrEqual(20);
    expect(kanjiPartsFile.kanji.length).toBeLessThanOrEqual(30);
    expect(N5_KANJI.size).toBe(79);
    for (const subject of ['en', 'ja', 'it'] as const)
      expect(validateKanjiLevels(subject, regions[subject])).toEqual([]);
  });

  it('kanji của bộ tiếng Nhật đều thuộc danh sách N5 (trừ 達 của 友達, từ MVP)', () => {
    const chars = new Set(decks.ja.items.flatMap((i) => [...i.term].filter((c) => /[一-龯]/.test(c))));
    expect([...chars].filter((c) => !N5_KANJI.has(c))).toEqual(['達']);
  });

  it('file draft: người chơi không thấy, trừ bản xem trước; file đã duyệt thì thấy', () => {
    const level = { id: 'ja-x', game: 'kanji' as const, kanjiSet: ['本', '休', '林'] };
    const draft = { ...sample, status: 'draft' as const };
    expect(kanjiPartsShown(draft)).toBe(false);
    expect(levelKanji(level, draft)).toEqual([]);
    expect(kanjiPartsShown(sample)).toBe(true);
    // Theo thứ tự kanjiSet, chữ chưa có trong bảng thì bỏ
    expect(levelKanji(level, sample).map((e) => e.kanji)).toEqual(['本', '休']);
    expect(levelKanji({ id: 'ja-y', game: 'kanji' }, sample)).toEqual([]);
    showDraftRegions(true);
    expect(levelKanji(level, draft)).toHaveLength(2);
    // Mặc định đọc file thật
    expect(levelKanji({ id: 'ja-z', game: 'kanji', kanjiSet: ['休'] })[0]!.hanViet).toBe('HƯU');
  });

  it('lời đọc: tên Hán Việt hoa chữ đầu, đề, câu ghép, âm On / Kun, câu dễ nhớ, tên bộ phận', () => {
    expect(hanVietName('ĐẠI')).toBe('Đại');
    expect(kanjiPromptSegments(kyuu)).toEqual([
      { lang: 'vi', text: 'Ghép chữ Hưu.' },
      { lang: 'vi', text: 'nghỉ ngơi', translation: true },
    ]);
    expect(kanjiFormulaText(kyuu, sample)).toBe('Nhân với Mộc thành Hưu.');
    // Bộ phận thiếu tên thì đọc chữ của nó (file lỗi, validate đã báo)
    expect(kanjiFormulaText({ ...kyuu, parts: ['人', '丶'] }, sample)).toBe('Nhân với 丶 thành Hưu.');
    expect(kanjiSolvedSegments(kyuu, sample)).toEqual([
      { lang: 'vi', text: 'Nhân với Mộc thành Hưu.' },
      { lang: 'ja', text: 'キュウ' },
      { lang: 'ja', text: 'やすむ' },
      { lang: 'vi', text: kyuu.explainVi, translation: true },
    ]);
    // Không có Kun thì chỉ đọc On
    expect(kanjiSolvedSegments(hon, sample).map((s) => s.text)).toEqual([
      'Mộc với Nhất thành Bản.',
      'ホン',
      'Gốc cây.',
    ]);
    expect(kanjiPartSegment('木', sample)).toEqual({ lang: 'vi', text: 'Mộc, cây.' });
    expect(kanjiPartSegment('丶', sample)).toEqual({ lang: 'vi', text: '丶' });
    // Mặc định đọc file thật
    expect(kanjiFormulaText(kanjiPartsFile.kanji.find((e) => e.kanji === '休')!)).toBe('Nhân với Mộc thành Hưu.');
    expect(kanjiSolvedSegments(kanjiPartsFile.kanji[0]!)[0]!.lang).toBe('vi');
    expect(kanjiPartSegment('木').text).toBe('Mộc, cây.');
  });

  it('kanjiSpeech gom mọi lời đọc (kể cả file draft), collectSpeech nhận qua extra.kanji', () => {
    const list = kanjiSpeech(sample);
    expect(list.map((s) => s.text)).toEqual(
      expect.arrayContaining(['Ghép chữ Hưu.', 'Nhân với Mộc thành Hưu.', 'キュウ', 'Nhất, một.', 'Gốc cây.']),
    );
    const keys = new Set(collectSpeech([decks.ja], { kanji: kanjiSpeech() }).map(speechKey));
    for (const s of kanjiSpeech()) expect(keys.has(speechKey(s))).toBe(true);
    expect(keys.has('vi|Ghép Bộ Kanji')).toBe(true);
  });

  it('validateKanjiParts báo lỗi từng trường', () => {
    expect(validateKanjiParts(sample, decks.ja)).toEqual([]);
    const bad: KanjiPartsFile = {
      status: 'done' as KanjiPartsFile['status'],
      names: { ...names, 人: { hanViet: 'nhân', meaningVi: '' }, 口: { hanViet: 'KHẨU', meaningVi: 'miệng' } },
      kanji: [
        { ...kyuu, parts: ['人'], hanViet: 'Hưu', meaningVi: ' ', on: 'きゅう', kun: 'ヤスム' },
        { ...kyuu, parts: ['人', '木', '一', '丶'] },
        { ...hon, kanji: '林', itemId: 'ja-nope' },
        { ...hon, itemId: 'ja-ki' },
        { ...hon, kanji: '何', itemId: 'ja-nan', hanViet: 'HẢ' },
      ],
    };
    expect(validateKanjiParts(bad, decks.ja)).toEqual([
      'kanji-parts: status phải là draft hoặc reviewed',
      'kanji-parts/休: cần 2–3 bộ phận',
      'kanji-parts/休: hanViet phải là một âm viết in hoa',
      'kanji-parts/休: thiếu meaningVi',
      'kanji-parts/休: âm On phải viết bằng カタカナ',
      'kanji-parts/休: âm Kun phải viết bằng ひらがな',
      'kanji-parts/休: trùng chữ',
      'kanji-parts/休: cần 2–3 bộ phận',
      'kanji-parts/休: bộ phận "丶" chưa có tên',
      'kanji-parts/林: không thuộc 79 kanji N5',
      'kanji-parts/林: thẻ "ja-nope" không tồn tại',
      'kanji-parts/本: thẻ "ja-ki" không viết là 本',
      'kanji-parts/何: hanViet khác thẻ "ja-nan" (HÀ)',
      'kanji-parts/人: bộ phận cần hanViet (in hoa) và meaningVi',
      'kanji-parts/口: tên bộ phận không dùng ở chữ nào',
    ]);
    expect(validateKanjiParts({ names: {}, kanji: [] }, decks.ja)).toEqual(['kanji-parts: chưa có chữ nào']);
    // Thẻ viết đúng chữ nhưng không có hanViet
    const noHv = { ...decks.ja, items: [{ id: 'ja-hon', term: '本', emoji: '📚', meaningVi: 'sách' }] };
    expect(validateKanjiParts({ names: { 木: names.木, 一: names.一 }, kanji: [hon] }, noHv)).toEqual([
      'kanji-parts/本: hanViet khác thẻ "ja-hon" (không có)',
    ]);
  });

  it('validateKanjiLevels: chữ của kanjiSet phải có trong bảng; vùng đã duyệt không dùng bảng còn draft', () => {
    const region = (status: Region['status']): Region => ({
      id: 'ja-r9',
      subject: 'ja',
      order: 9,
      titleVi: 't',
      titleTarget: 't',
      status,
      levels: [
        { id: 'ja-r9-l1', game: 'kanji', kanjiSet: ['休', '林'] },
        { id: 'ja-r9-l2', game: 'match', items: ['ja-ki'] },
      ],
    });
    const draft = { ...sample, status: 'draft' as const };
    expect(validateKanjiLevels('ja', [region('draft')], draft)).toEqual([
      'ja/ja-r9-l1: kanji "林" chưa có trong bảng ghép',
    ]);
    expect(validateKanjiLevels('ja', [region(undefined)], draft)).toEqual([
      'ja/ja-r9-l1: kanji "林" chưa có trong bảng ghép',
      'ja/ja-r9-l1: vùng đã duyệt không được dùng bảng ghép kanji còn draft',
    ]);
    expect(validateKanjiLevels('ja', [region('reviewed')], sample)).toEqual([
      'ja/ja-r9-l1: kanji "林" chưa có trong bảng ghép',
    ]);
  });
});
