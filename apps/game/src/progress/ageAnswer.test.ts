import { describe, expect, it, vi } from 'vitest';
import { AGE_UNANSWERED_KEY, createAgeAnswers } from './ageAnswer';

function storage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: vi.fn((k: string, v: string) => void data.set(k, v)),
  };
}

describe('ageAnswers (mvp-ads CC-7)', () => {
  it('đánh dấu / bỏ đánh dấu chưa trả lời tuổi, lưu trên máy, đọc lại khi mở app', () => {
    const s = storage();
    const a = createAgeAnswers(s);
    expect(a.isUnanswered('p1')).toBe(false);
    a.markUnanswered('p1');
    expect(a.isUnanswered('p1')).toBe(true);
    expect(JSON.parse(s.data.get(AGE_UNANSWERED_KEY)!)).toEqual(['p1']);
    expect(createAgeAnswers(s).isUnanswered('p1')).toBe(true);
    a.markAnswered('p1');
    expect(a.isUnanswered('p1')).toBe(false);
    expect(JSON.parse(s.data.get(AGE_UNANSWERED_KEY)!)).toEqual([]);
    s.setItem.mockClear();
    a.markAnswered('p1');
    expect(s.setItem).not.toHaveBeenCalled();
  });

  it('dữ liệu hỏng / sai kiểu / không có localStorage / ghi lỗi vẫn chạy trong phiên', () => {
    expect(createAgeAnswers(storage({ [AGE_UNANSWERED_KEY]: '{hỏng' })).isUnanswered('p1')).toBe(false);
    expect(createAgeAnswers(storage({ [AGE_UNANSWERED_KEY]: '{"a":1}' })).isUnanswered('a')).toBe(false);
    expect(createAgeAnswers(storage({ [AGE_UNANSWERED_KEY]: '["p1",2]' })).isUnanswered('p1')).toBe(true);
    const none = createAgeAnswers(null);
    none.markUnanswered('p2');
    expect(none.isUnanswered('p2')).toBe(true);
    const broken = storage();
    broken.setItem.mockImplementation(() => {
      throw new Error('quota');
    });
    const b = createAgeAnswers(broken);
    b.markUnanswered('p3');
    expect(b.isUnanswered('p3')).toBe(true);
  });
});
