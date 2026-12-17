import { describe, expect, it } from 'vitest';
import { decks } from './decks';
import { phrases, transferPhrases } from './phrases';
import { TIERS, mazes, regions, sentenceDecks } from './regions';
import {
  chunkSegment,
  collectSpeech,
  introGreetings,
  kanaSegment,
  regionTitleSegments,
  sentenceSegments,
  speechKey,
  voiceSamples,
} from './speech';

const ja = sentenceDecks.ja!.sentences;
const en = sentenceDecks.en!.sentences;

describe('câu đọc của các trò mới', () => {
  it('câu tiếng Anh: nối khối bằng dấu cách, kèm dòng dịch', () => {
    expect(sentenceSegments(decks.en, en[1]!)).toEqual([
      { lang: 'en', text: 'I like apples' },
      { lang: 'vi', text: 'Tôi thích táo.', translation: true },
    ]);
  });

  it('câu tiếng Nhật: khối có kanji đọc theo かな, không có dấu cách', () => {
    const mizu = ja.find((s) => s.id === 'ja-s-mizu-nomimasu')!;
    expect(sentenceSegments(decks.ja, mizu)[0]).toEqual({ lang: 'ja', text: 'みずをのみます' });
    expect(chunkSegment(decks.ja, mizu, 0)).toEqual({ lang: 'ja', text: 'みずを' });
    expect(chunkSegment(decks.ja, mizu, 1)).toEqual({ lang: 'ja', text: 'のみます' });
    expect(chunkSegment(decks.ja, mizu, 9)).toEqual({ lang: 'ja', text: '' });
  });

  it('tên kana đọc bằng giọng Nhật', () => {
    expect(kanaSegment('あ')).toEqual({ lang: 'ja', text: 'あ' });
  });

  it('danh sách cần tạo âm thanh có câu, khối, khối nhiễu, gợi ý mê cung, kana, câu cố định mới', () => {
    const keys = collectSpeech([decks.en, decks.ja], {
      sentenceDecks: [
        { deck: decks.en, sentences: sentenceDecks.en! },
        { deck: decks.ja, sentences: sentenceDecks.ja! },
      ],
      mazes,
      kana: [{ char: 'あ', romaji: 'a', strokes: [] }],
      assembly: [{ id: 'it-asm-x', titleVi: 'Máy thử', emoji: '🖥️', slots: [] }],
    }).map(speechKey);
    expect(keys).toContain('en|I like apples');
    expect(keys).toContain('vi|Tôi thích táo.');
    expect(keys).toContain('ja|みずを');
    expect(keys).toContain('en|eats');
    expect(keys).toContain(`vi|${mazes[0]!.hintVi}`);
    expect(keys).toContain('ja|あ');
    expect(keys).toContain(`vi|${phrases.mazeWall}`);
    expect(keys).toContain('vi|Máy thử');
    expect(keys).toContain(`vi|${phrases.assembleIntro}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('câu của lượt ôn (review-srs) và việc đổi món (learning-loop) được tạo sẵn âm thanh; lời nhiệm vụ không còn gắn với Mưa Chữ', () => {
    const keys = collectSpeech([decks.en]).map(speechKey);
    for (const text of [
      phrases.reviewButton,
      phrases.reviewIntro,
      phrases.reviewCount,
      phrases.reviewNextPart,
      phrases.reviewNone,
      phrases.reviewDailyDone,
      phrases.reviewAllDone,
      phrases.missionStars,
      phrases.missionFree,
      phrases.missionTyping,
      phrases.taskGone,
    ]) {
      expect(keys).toContain(`vi|${text}`);
    }
    // Rương ngày, nhiệm vụ tuần, đồ của tuần (learning-loop §5.4, §6.4, §9, việc 9.2, LL-W3)
    for (const text of [
      phrases.chestOpen,
      phrases.chestHints,
      phrases.chestTitle,
      phrases.chestThanks,
      phrases.weekChestOpen,
      phrases.weekChestDecor,
      phrases.weekChestTitle,
      phrases.weekProgress,
      phrases.weekProgressDays,
      phrases.weekProgressLeft,
      phrases.weekDone,
      phrases.houseLockedWeek,
    ]) {
      expect(keys).toContain(`vi|${text}`);
    }
    expect(phrases.missionIntro).toContain('một lượt ôn tập');
    expect(phrases.missionIntro).not.toContain('Mưa Chữ');
  });

  it('không có nội dung thêm thì chỉ gom bộ từ và câu cố định', () => {
    expect(collectSpeech([decks.en]).map(speechKey)).not.toContain('en|I like apples');
  });
});

describe('câu đọc của bản đồ và cảnh mở đầu (mvp-progress)', () => {
  it('gom tên vùng (tiếng Việt + ngôn ngữ đảo), tên tầng và câu chào ba thứ tiếng', () => {
    const r = regions.ja[0]!;
    const keys = collectSpeech([decks.ja], {
      regions: [{ deck: decks.ja, regions: regions.ja }],
      tiers: TIERS.ja,
    }).map(speechKey);
    expect(regionTitleSegments(decks.ja, r)).toEqual([
      { lang: 'vi', text: r.titleVi },
      { lang: 'ja', text: r.titleTarget },
    ]);
    expect(keys).toContain(`vi|${r.titleVi}`);
    expect(keys).toContain(`ja|${r.titleTarget}`);
    expect(keys).toContain('vi|Khởi đầu');
    expect(keys).not.toContain(`vi|${TIERS.ja[0]}`);
    for (const s of introGreetings) expect(keys).toContain(speechKey(s));
    for (const s of Object.values(voiceSamples)) expect(keys).toContain(speechKey(s));
    expect(keys).toContain(`vi|${phrases.saveQuota}`);
    // Lời của luồng chuyển khoản (tách khỏi `phrases` cho bản cửa hàng) vẫn được tạo sẵn âm thanh
    for (const text of Object.values(transferPhrases)) expect(keys).toContain(`vi|${text}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
