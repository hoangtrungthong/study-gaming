import { alphabetHost, alphabets, allRegions, draftRegionsShown, regionTier } from '../regions.js';
import type { AgeGroup, AlphabetFile, Region, Subject } from '../types.js';
import type { ProgressDoc } from './types.js';
import { effectiveReleasedLevelIds, nextLevelId, type LevelStateInfo, type UnlockState } from './unlock.js';

/**
 * Trạng thái các màn chữ cái (spec `alphabet` §5.2): màn đầu mở, màn `i` mở khi màn `i − 1` xong, màn có trong
 * `doc.levels` là `done`. Không nằm trong `region.levels` nên không đổi mở khoá của màn vùng (AB-5). File `draft`: rỗng;
 * xem trước bản nháp: mọi màn mở.
 */
export function alphabetStates<S extends object>(
  doc: ProgressDoc<S>,
  file: AlphabetFile = alphabets.en!,
  all: Record<Subject, Region[]> = allRegions(),
): LevelStateInfo[] {
  // File hoặc vùng chứa chưa hiện: không màn nào (khớp `findPlayableLevel`, nên "Chơi" không trỏ màn không mở được)
  const host = alphabetHost(file, all);
  if (!host) return [];
  const preview = draftRegionsShown() && (file.status ?? 'reviewed') !== 'reviewed';
  const tier = regionTier(host);
  let prevDone = true;
  return file.levels.map((level): LevelStateInfo => {
    const progress = doc.levels[level.id];
    const base = { levelId: level.id, regionId: host.id, tier };
    const state: UnlockState = progress ? 'done' : preview || prevDone ? 'open' : 'locked';
    prevDone = progress !== undefined;
    return progress ? { ...base, state, bestStars: progress.bestStars } : { ...base, state };
  });
}

/** Màn chữ cái mở đầu tiên chưa xong; xong hết (hoặc không có màn) thì `null`. */
export function nextAlphabetLevel<S extends object>(
  doc: ProgressDoc<S>,
  file: AlphabetFile = alphabets.en!,
  all: Record<Subject, Region[]> = allRegions(),
): string | null {
  return alphabetStates(doc, file, all).find((l) => l.state === 'open')?.levelId ?? null;
}

/**
 * "Chơi tiếp" của một đảo theo nhóm tuổi (AB-Q9 (a)): Hạt chỉ có màn chữ cái (AB-2: không chơi bản đồ; đảo không có file
 * chữ cái thì `null`); Mầm chưa xong màn từ nào của đảo thì vào màn chữ cái tiếp theo (còn màn), không thì như cũ;
 * Chồi / Cây không thấy màn chữ cái. `file` là `null` thì coi như đảo không có file chữ cái.
 */
export function islandNext<S extends object>(
  doc: ProgressDoc<S>,
  subject: Subject,
  age: AgeGroup,
  list: Region[] = allRegions()[subject],
  file: AlphabetFile | null = alphabets[subject] ?? null,
  released: readonly string[] = effectiveReleasedLevelIds(),
): string | null {
  if (age === 'hat') return file ? nextAlphabetLevel(doc, file, { ...allRegions(), [subject]: list }) : null;
  if (file && age === 'mam') {
    const playedWords = list.some((r) => r.levels.some((l) => doc.levels[l.id]));
    const letter = playedWords ? null : nextAlphabetLevel(doc, file, { ...allRegions(), [subject]: list });
    if (letter) return letter;
  }
  return nextLevelId(doc, subject, list, released);
}

/**
 * Màn chữ cái trên bản đồ đảo `subject` của nhóm `age` (AB-Q9 (a)): chỉ Mầm thấy nhóm "ABC" ở đầu vùng chứa; Chồi / Cây
 * (và Hạt, vốn không có bản đồ) không thấy. File chưa hiện (`draft`, trừ xem trước) thì rỗng như `alphabetStates`.
 */
export function mapAlphabetStates<S extends object>(
  doc: ProgressDoc<S>,
  subject: Subject,
  age: AgeGroup,
  file: AlphabetFile | null = alphabets[subject] ?? null,
): LevelStateInfo[] {
  return age === 'mam' && file ? alphabetStates(doc, file) : [];
}

/** Mã màn chữ cái tính vào tổng sao đảo của nhóm `age` (AB-Q9 (a): chỉ nhóm thấy chúng trên bản đồ). */
export function mapAlphabetLevelIds(
  subject: Subject,
  age: AgeGroup,
  file: AlphabetFile | null = alphabets[subject] ?? null,
): string[] {
  return age === 'mam' && file && alphabetHost(file) ? file.levels.map((l) => l.id) : [];
}
