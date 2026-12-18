import { describe, expect, it } from 'vitest';
import { decks } from '../decks';
import { phrases } from '../phrases';
import { SUBJECTS } from '../islands';
import { regions } from '../regions';
import { collectSpeech, speechKey } from '../speech';
import { emptyProgress } from './migrate';
import type { ProgressDoc } from './types';
import { ISLAND_END_REGION, islandEndDue, islandEndLevelId, islandEndSeen, islandEndSubject } from './islandEnd';

const base = (): ProgressDoc =>
  emptyProgress({
    profileId: 'p1',
    deviceId: 'dev-a',
    now: new Date(2026, 11, 13, 9),
    ageGroup: 'choi',
    avatar: 'fox',
    settings: {},
  });
const withDone = (doc: ProgressDoc, ids: string[]): ProgressDoc => ({
  ...doc,
  levels: Object.fromEntries(ids.map((id) => [id, { bestStars: 3 as const, firstDoneAt: 'x' }])),
});

describe('cảnh kết đảo (P2-Q20, design §5.4)', () => {
  it('vùng cuối của mỗi đảo bộ từ là vùng 5, có trong dữ liệu vùng; đảo cờ là vùng 10; màn trùm là <vùng>-l7', () => {
    expect(ISLAND_END_REGION).toEqual({
      en: 'en-r5',
      ja: 'ja-r5',
      it: 'it-r5',
      chess: 'chess-r10',
      xiangqi: 'xiangqi-r10',
    });
    for (const subject of SUBJECTS) {
      expect(regions[subject].some((r) => r.id === ISLAND_END_REGION[subject])).toBe(true);
    }
    expect(islandEndLevelId('chess')).toBe('chess-r10-l7');
    expect(islandEndSubject('xiangqi-r10-l7')).toBe('xiangqi');
    expect(islandEndSubject('chess-r5-l7')).toBeNull();
    expect(islandEndLevelId('ja')).toBe('ja-r5-l7');
    expect(islandEndSubject('it-r5-l7')).toBe('it');
    expect(islandEndSubject('en-r5-l6')).toBeNull();
    expect(islandEndSubject('en-r4-l7')).toBeNull();
  });

  it('thắng lần đầu màn trùm vùng cuối thì phát; thắng lại, màn khác, không có hồ sơ thì không', () => {
    const doc = withDone(base(), ['en-r5-l1', 'en-r4-l7']);
    expect(islandEndDue('en-r5-l7', doc)).toBe('en');
    expect(islandEndDue('ja-r5-l7', doc)).toBe('ja');
    expect(islandEndDue('en-r4-l7', doc)).toBeNull();
    expect(islandEndDue('en-r5-l6', doc)).toBeNull();
    expect(islandEndDue('en-r5-l7', null)).toBeNull();
    const won = withDone(doc, ['en-r5-l7']);
    expect(islandEndDue('en-r5-l7', won)).toBeNull();
    expect(islandEndDue('ja-r5-l7', won)).toBe('ja');
  });

  it('đảo cờ (spec `chess` design §9.5): thắng lần đầu màn trùm vùng 10 thì phát, đã thắng thì không', () => {
    const doc = withDone(base(), ['chess-r10-l1']);
    expect(islandEndDue('chess-r10-l7', doc)).toBe('chess');
    expect(islandEndDue('xiangqi-r10-l7', doc)).toBe('xiangqi');
    expect(islandEndDue('chess-r9-l7', doc)).toBeNull();
    const won = withDone(doc, ['chess-r10-l7']);
    expect(islandEndSeen(won, 'chess')).toBe(true);
    expect(islandEndDue('chess-r10-l7', won)).toBeNull();
  });

  it('"đã xem" là chính bản ghi của màn trùm vùng cuối, không thêm trường vào gói', () => {
    const doc = base();
    expect(islandEndSeen(doc, 'it')).toBe(false);
    const won = withDone(doc, ['it-r5-l7']);
    expect(islandEndSeen(won, 'it')).toBe(true);
    expect(islandEndSeen(won, 'en')).toBe(false);
    expect(Object.keys(won).sort()).toEqual(Object.keys(doc).sort());
  });

  it('câu thoại của cảnh vào danh sách âm thanh (`pnpm speech-list`)', () => {
    const keys = collectSpeech([decks.en]).map(speechKey);
    const lines = Object.entries(phrases).filter(([k]) => k.startsWith('islandEnd'));
    expect(lines).toHaveLength(7);
    for (const [, text] of lines) expect(keys).toContain(`vi|${text}`);
  });
});
