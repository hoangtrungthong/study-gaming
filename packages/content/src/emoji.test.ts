import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  EMOJI_PUBLIC_DIR,
  TWEMOJI_COMMIT,
  planTwemoji,
  playerEmoji,
  svgProblem,
  twemojiCode,
  twemojiUrl,
  type EmojiSources,
} from './emoji';
import type { Deck, LearnItem, Region, Subject } from './types';

const item = (id: string, emoji: string): LearnItem => ({ id, term: id, emoji, meaningVi: id });
const deck = (subject: Subject, items: LearnItem[]): Deck => ({
  subject,
  titleVi: subject,
  titleTarget: subject,
  termLang: 'en',
  items,
});
const region = (id: string, status: Region['status'], items: string[], sentences: string[] = []): Region => ({
  id,
  subject: 'en',
  order: 1,
  titleVi: id,
  titleTarget: id,
  status,
  levels: [{ id: `${id}-l1`, game: 'match', items, sentences }],
});

describe('twemojiCode', () => {
  it('đổi emoji thành tên file Twemoji: bỏ FE0F khi không có ZWJ, giữ khi có', () => {
    expect(twemojiCode('🍎')).toBe('1f34e');
    expect(twemojiCode('☀️')).toBe('2600');
    expect(twemojiCode('1️⃣')).toBe('31-20e3');
    expect(twemojiCode('👱‍♂️')).toBe('1f471-200d-2642-fe0f');
    expect(twemojiCode('👧🏻')).toBe('1f467-1f3fb');
  });

  it('đường tải ghim theo commit của bản phát hành', () => {
    expect(twemojiUrl('1f34e')).toBe(
      `https://raw.githubusercontent.com/jdecked/twemoji/${TWEMOJI_COMMIT}/assets/svg/1f34e.svg`,
    );
    expect(twemojiUrl('2600', 'abc')).toContain('/twemoji/abc/assets/svg/2600.svg');
  });
});

describe('playerEmoji', () => {
  const src: EmojiSources = {
    decks: {
      en: deck('en', [item('en-a', '🍎'), item('en-b', '🐱'), item('en-c', '🐶'), item('en-d', '🍎')]),
      ja: deck('ja', [item('ja-a', '🌸')]),
      it: deck('it', []),
    },
    regions: {
      en: [region('en-r1', undefined, ['en-a'], ['en-s1']), region('en-r2', 'draft', ['en-b', 'en-a'], ['en-s2'])],
      ja: [],
      it: [],
    },
    sentenceDecks: {
      en: {
        subject: 'en',
        sentences: [
          { id: 'en-s1', chunks: ['a'], textVi: 'a', emoji: '⭐' },
          { id: 'en-s2', chunks: ['b'], textVi: 'b', emoji: '🌙' },
          { id: 'en-s3', chunks: ['c'], textVi: 'c' },
        ],
      },
    },
    alphabets: {
      en: {
        status: 'draft',
        regionId: 'en-r1',
        levels: [],
        letters: [{ upper: 'Z', lower: 'z', word: { term: 'zebra', emoji: '🦓', meaningVi: 'ngựa vằn' } }],
      },
    },
  };

  it('lấy emoji người chơi thấy: bỏ thẻ / câu chỉ ở vùng draft, giữ thẻ chưa vào vùng nào và từ của file chữ cái', () => {
    expect(playerEmoji(src)).toEqual(['⭐', '🌸', '🍎', '🐶', '🦓'].sort());
  });

  it('bảng ghép kanji (phase-2 J3): chỉ lấy emoji khi đã duyệt (thiếu status là đã duyệt)', () => {
    const entry = {
      kanji: '休',
      parts: ['人', '木'],
      hanViet: 'HƯU',
      meaningVi: 'nghỉ',
      emoji: '😌',
      on: 'キュウ',
      explainVi: 'x',
    };
    const file = { names: {}, kanji: [entry] };
    expect(playerEmoji({ ...src, kanjiParts: { ...file, status: 'draft' } })).not.toContain('😌');
    expect(playerEmoji({ ...src, kanjiParts: file })).toContain('😌');
  });

  it('đồ trang trí Nhà của Tomo: chỉ lấy đồ của vùng người chơi thấy (bỏ vùng draft)', () => {
    const decor = {
      slots: [{ id: 'wall', nameVi: 'Tường' }],
      items: [
        { id: 'en-r1-region', regionId: 'en-r1', source: 'region' as const, emoji: '⚓', nameVi: 'a', slot: 'wall' },
        { id: 'en-r2-region', regionId: 'en-r2', source: 'region' as const, emoji: '🌻', nameVi: 'b', slot: 'wall' },
      ],
    };
    expect(playerEmoji({ ...src, decor })).toContain('⚓');
    expect(playerEmoji({ ...src, decor })).not.toContain('🌻');
  });

  it('đồ của tuần (learning-loop việc 9.2) không thuộc vùng nào: luôn lấy', () => {
    const decor = {
      slots: [{ id: 'wall', nameVi: 'Tường' }],
      items: [{ id: 'week-1', source: 'week' as const, emoji: '🌙', nameVi: 'a', slot: 'wall' }],
    };
    expect(playerEmoji({ ...src, decor })).toContain('🌙');
  });

  it('mặc định đọc dữ liệu thật của gói', () => {
    const list = playerEmoji();
    expect(list.length).toBeGreaterThan(50);
    expect(new Set(list).size).toBe(list.length);
  });
});

describe('planTwemoji', () => {
  it('tải file thiếu, xoá file thừa, giữ file đã có', () => {
    expect(planTwemoji(['b', 'a', 'c', 'a'], ['c', 'd'])).toEqual({ fetch: ['a', 'b'], remove: ['d'] });
  });
});

describe('svgProblem', () => {
  it('nhận SVG thuần, kể cả có khai báo xml và liên kết trong file', () => {
    expect(svgProblem('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>\n')).toBeNull();
    expect(svgProblem('<?xml version="1.0"?>\n<svg><use href="#a"/></svg>')).toBeNull();
  });

  it('từ chối file không phải SVG hoặc có thể chạy mã / tải ngoài', () => {
    expect(svgProblem('<html></html>')).toBe('không phải file SVG');
    expect(svgProblem('404: Not Found')).toBe('không phải file SVG');
    expect(svgProblem('<svg><script>alert(1)</script></svg>')).toBe('có <script>');
    expect(svgProblem('<svg><foreignObject/></svg>')).toBe('có <foreignObject>');
    expect(svgProblem('<svg onload="x()"></svg>')).toBe('có thuộc tính sự kiện on…');
    expect(svgProblem('<svg><image href="https://x/y.png"/></svg>')).toBe('có liên kết ra ngoài file');
    expect(svgProblem("<svg><a xlink:href='javascript:x'/></svg>")).toBe('có liên kết ra ngoài file');
  });

  it('chặn cả thẻ có tiền tố namespace và liên kết ra ngoài trong CSS, vẫn nhận url(#…) trong file', () => {
    expect(svgProblem('<svg xmlns:svg="http://www.w3.org/2000/svg"><svg:script>x()</svg:script></svg>')).toBe(
      'có <script>',
    );
    expect(svgProblem('<svg><h:foreignObject/></svg>')).toBe('có <foreignObject>');
    expect(svgProblem('<svg><path style="fill:url(https://x/y.svg#a)"/></svg>')).toBe('có liên kết ra ngoài file');
    expect(svgProblem("<svg><style>@import 'https://x/a.css';</style></svg>")).toBe('có liên kết ra ngoài file');
    expect(svgProblem('<svg><path fill="url(#g)"/></svg>')).toBeNull();
  });
});

describe('bộ emoji đóng gói', () => {
  const dir = fileURLToPath(new URL(`../../../apps/game/${EMOJI_PUBLIC_DIR}/`, import.meta.url));
  const files = readdirSync(dir).filter((f) => f.endsWith('.svg'));

  it('mọi emoji người chơi thấy trong bài học có SVG Twemoji (thiếu thì chạy pnpm twemoji)', () => {
    const missing = playerEmoji().filter((e) => !files.includes(`${twemojiCode(e)}.svg`));
    expect(missing).toEqual([]);
  });

  it('không giữ SVG không còn dùng (chạy pnpm twemoji để dọn)', () => {
    const used = new Set(playerEmoji().map((e) => `${twemojiCode(e)}.svg`));
    expect(files.filter((f) => !used.has(f))).toEqual([]);
  });
});
