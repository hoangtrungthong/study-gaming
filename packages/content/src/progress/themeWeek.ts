import { deckOf } from '../decks.js';
import { playableDeck, regionsOfSubject } from '../regions.js';
import { TOPICS, type GameKind, type Level, type Region, type Subject, type Topic } from '../types.js';
import { diffDays } from './day.js';
import type { DayKey, ProgressDoc } from './types.js';
import { pickStable } from './wordOfDay.js';
import { THEME_PREFIX, mondayOf } from './xp.js';

/** Số từ của một lượt Thử thách tuần (engagement Yêu cầu 2.3). */
export const THEME_WORDS = 10;

/** Trò của Thử thách tuần, đổi theo tuần: trò từ vựng có ở mọi đảo, chơi được với bất kỳ 10 từ nào. */
const THEME_GAMES: readonly GameKind[] = ['listen', 'match', 'truefalse'];

/** Thứ Hai mốc để đếm tuần (như `xp.ts`). */
const MONDAY = '2026-01-05';

export interface ThemeWeek {
  /** Màn của lượt: mã `theme-<thứ Hai>`, chơi lại cùng tuần không được thưởng thêm (`xpForRun`). */
  level: Level;
  topic: Topic;
  /** Đã chơi xong lượt của tuần này (mọi đảo, mọi máy). */
  done: boolean;
}

/**
 * Thử thách tuần của đảo (engagement Yêu cầu 2.3, design §4): mỗi thứ Hai bắt đầu từ chủ đề kế tiếp trong toàn bộ `TOPICS` và
 * lấy chủ đề đầu tiên mà hồ sơ đã gặp ít nhất `THEME_WORDS` từ (có thẻ ôn) ở đảo này; lượt gồm `THEME_WORDS` từ của chủ đề chọn
 * theo băm xếp hạng với hồ sơ + tuần (`pickStable`), trò đổi theo tuần. Xoay trên cả danh sách (không chỉ chủ đề đủ từ) và băm
 * xếp hạng giữ chủ đề, bộ từ gần như không đổi trong tuần khi gặp thêm từ. Chưa đủ từ ở chủ đề nào thì không có thử thách.
 */
export function themeWeek(
  doc: Pick<ProgressDoc<object>, 'profileId' | 'srs' | 'levels'>,
  subject: Subject,
  today: DayKey,
  list: Region[] = regionsOfSubject(subject),
): ThemeWeek | null {
  const monday = mondayOf(today);
  const week = Math.floor(diffDays(monday, MONDAY) / 7);
  const seen = playableDeck(subject, deckOf(subject), list).items.filter(
    (i) => i.topic && Object.hasOwn(doc.srs, i.id),
  );
  const all = Object.keys(TOPICS) as Topic[];
  const start = ((week % all.length) + all.length) % all.length;
  const topic = [...all.slice(start), ...all.slice(0, start)].find(
    (t) => seen.filter((i) => i.topic === t).length >= THEME_WORDS,
  );
  if (topic === undefined) return null;
  const ids = seen.filter((i) => i.topic === topic).map((i) => i.id);
  const items = pickStable(ids, `${doc.profileId}|${monday}`, THEME_WORDS);
  const game = THEME_GAMES[((week % THEME_GAMES.length) + THEME_GAMES.length) % THEME_GAMES.length]!;
  const id = `${THEME_PREFIX}${monday}`;
  return { level: { id, game, items }, topic, done: Object.hasOwn(doc.levels, id) };
}
