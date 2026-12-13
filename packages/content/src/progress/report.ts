import { alphabet } from '../alphabet.js';
import { TYPING_LESSONS } from '../typing.js';
import type { AlphabetFile, Subject } from '../types.js';
import { alphabetStates } from './alphabet.js';
import { addDays } from './day.js';
import { MINUTES_KEEP_DAYS } from './record.js';
import { computeStreak, type StreakState } from './streak.js';
import { srsSummary, type SrsSummary } from './summary.js';
import type { DayKey, ProgressDoc, TypingBest } from './types.js';

/** Số ngày của biểu đồ phút chơi ngắn trong báo cáo. */
export const REPORT_WEEK_DAYS = 7;

/** Các đảo theo thứ tự hiện trong báo cáo; mã màn của đảo bắt đầu bằng `<môn>-` (`validate.ts`). */
const SUBJECTS: readonly Subject[] = ['en', 'ja', 'it'];

/** Báo cáo cho phụ huynh của một hồ sơ (phase-2 P2-Q30, design §8.2). */
export interface ParentReport {
  /** Phút chơi 7 ngày, cũ tới mới (phần tử cuối là hôm nay), cộng mọi máy. */
  minutes7: number[];
  /** Tổng phút chơi 30 ngày gần nhất, tính cả hôm nay (máy chỉ giữ 30 ngày, `MINUTES_KEEP_DAYS`). */
  minutes30: number;
  /** Số ngày học trong 30 ngày gần nhất, tính cả hôm nay. */
  activeDays: number;
  /** Chuỗi ngày, kỷ lục, vé nghỉ (UI-9: chuỗi của Mầm chỉ hiện ở chỗ của bố mẹ). */
  streak: StreakState;
  /** Từ đang học / đã thuộc / đến hạn và 10 từ hay sai. */
  srs: SrsSummary;
  /** Tổng sao tốt nhất của các màn đã xong trên mỗi đảo (kể cả màn chữ cái). */
  starsBySubject: Record<Subject, number>;
  /** Số bài Luyện gõ (`typing-l*`) đã có sao. */
  typingDone: number;
  /** Kỷ lục Thử thách tốc độ (Cây), nếu có. */
  typingBest?: TypingBest;
  /** Chỉ hồ sơ Hạt (AB-Q6): số chữ đã học, và gợi ý chuyển sang Mầm khi xong hết màn chữ cái (không tự chuyển). */
  letters?: { learned: number; suggestMam: boolean };
}

/**
 * Báo cáo Góc phụ huynh từ gói tiến độ (phase-2 design §8.2). Hàm thuần, chỉ dùng số liệu có trong gói, không gửi đi đâu
 * (Yêu cầu 9.6). `file` là file chữ cái dùng cho phần của Hạt (mặc định tiếng Anh, như gợi ý ở Cài đặt).
 */
export function parentReport<S extends object>(
  doc: ProgressDoc<S>,
  today: DayKey,
  file: AlphabetFile = alphabet,
): ParentReport {
  const minutesOn = (day: DayKey) =>
    Object.values(doc.byDevice).reduce((sum, counters) => sum + (counters.minutes[day] ?? 0), 0);
  const lastDays = (n: number) => Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
  const month = lastDays(MINUTES_KEEP_DAYS);

  const starsBySubject = Object.fromEntries(SUBJECTS.map((s) => [s, 0])) as Record<Subject, number>;
  for (const [levelId, level] of Object.entries(doc.levels)) {
    const subject = SUBJECTS.find((s) => levelId.startsWith(`${s}-`));
    if (subject) starsBySubject[subject] += level.bestStars;
  }

  const report: ParentReport = {
    minutes7: lastDays(REPORT_WEEK_DAYS).map(minutesOn),
    minutes30: month.reduce((sum, day) => sum + minutesOn(day), 0),
    activeDays: doc.activeDays.filter((day) => day >= month[0]! && day <= today).length,
    streak: computeStreak(doc.activeDays, today),
    srs: srsSummary(doc, today),
    starsBySubject,
    typingDone: TYPING_LESSONS.filter((lesson) => doc.levels[lesson.id] !== undefined).length,
  };
  if (doc.typingBest) report.typingBest = doc.typingBest;
  if (doc.profile.ageGroup === 'hat') {
    const learned = new Set(file.levels.filter((l) => doc.levels[l.id]).flatMap((l) => l.letters ?? []));
    // Cùng điều kiện với gợi ý ở Cài đặt: file chữ cái đang hiện và mọi màn đã xong
    const states = alphabetStates(doc, file);
    const suggestMam = states.length > 0 && states.every((s) => s.state === 'done');
    report.letters = { learned: learned.size, suggestMam };
  }
  return report;
}
