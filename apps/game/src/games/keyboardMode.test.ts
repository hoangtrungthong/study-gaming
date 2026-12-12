import { describe, expect, it } from 'vitest';
import { AGE_GROUPS, QWERTY_STAGE_LESSON, type AgeGroup } from '@study/content';
import { littleKeyboard, type LittleKeyboard } from './keyboardMode';

const at = '2026-12-12T00:00:00.000Z';
const done = { levels: { [QWERTY_STAGE_LESSON]: { bestStars: 1 as const, firstDoneAt: at } } };
const notDone = { levels: { 'typing-l16': { bestStars: 3 as const, firstDoneAt: at } } };

/** Kết quả mong đợi: chỉ trẻ nhỏ đã xong chặng và phụ huynh không tắt mới dùng QWERTY. */
const expected = (age: AgeGroup, stage: boolean, sw: boolean | undefined): LittleKeyboard =>
  (age === 'hat' || age === 'mam') && stage && sw !== false ? 'qwerty' : 'letters';

describe('littleKeyboard (P2-Q9, P2-Q10)', () => {
  const cases = AGE_GROUPS.flatMap((age) =>
    [true, false].flatMap((stage) =>
      [undefined, true, false].map((sw) => ({ age, stage, sw, want: expected(age, stage, sw) })),
    ),
  );

  it.each(cases)('nhóm $age, xong chặng $stage, công tắc $sw → $want', ({ age, stage, sw, want }) => {
    const settings = sw === undefined ? { ageGroup: age } : { ageGroup: age, littleQwerty: sw };
    expect(littleKeyboard(stage ? done : notDone, settings)).toBe(want);
  });

  it('Mầm xong chặng, công tắc thiếu (mặc định bật) thì QWERTY; phụ huynh tắt thì bàn phím chữ', () => {
    expect(littleKeyboard(done, { ageGroup: 'mam' })).toBe('qwerty');
    expect(littleKeyboard(done, { ageGroup: 'mam', littleQwerty: false })).toBe('letters');
  });

  it('chưa có hồ sơ thì bàn phím chữ', () => {
    expect(littleKeyboard(null, { ageGroup: 'mam' })).toBe('letters');
  });

  it('Chồi / Cây không đổi dù đã xong chặng', () => {
    expect(littleKeyboard(done, { ageGroup: 'choi', littleQwerty: true })).toBe('letters');
    expect(littleKeyboard(done, { ageGroup: 'cay' })).toBe('letters');
  });
});
