import { describe, expect, it } from 'vitest';
import { phrases } from '@study/content';
import { ageOptions } from './ageOptions';
import { avatarOf, avatars } from './avatars';

describe('bộ hình đại diện và nhóm tuổi', () => {
  it('mã hình không trùng, có hình mặc định "tomo" của store, tên hình nằm trong phrases để tạo sẵn âm thanh', () => {
    const ids = avatars.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('tomo');
    const spoken = new Set<string>(Object.values(phrases));
    for (const a of avatars) expect(spoken.has(a.label)).toBe(true);
  });

  it('mã lạ thì hiện Tomo', () => {
    expect(avatarOf('cat').emoji).toBe('🐱');
    expect(avatarOf('rong-tu-ban-moi')).toBe(avatars[0]);
  });

  it('ba nhóm tuổi theo thứ tự Mầm, Chồi, Cây, mỗi nhóm có câu đọc tên', () => {
    expect(ageOptions.map((a) => a.id)).toEqual(['mam', 'choi', 'cay']);
    expect(ageOptions.map((a) => a.phrase)).toEqual([
      phrases.profileAgeMam,
      phrases.profileAgeChoi,
      phrases.profileAgeCay,
    ]);
  });
});
