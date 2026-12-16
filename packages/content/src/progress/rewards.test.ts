import { describe, expect, it } from 'vitest';
import { regions } from '../regions';
import { missionComplete, taskExists, taskGone } from './rewards';
import type { Mission, MissionTask } from './types';

const l1 = regions.en[0]!.levels[0]!.id;
const level: MissionTask = { id: `level:${l1}`, kind: 'level', levelId: l1 };
const gone: MissionTask = { id: 'level:x-old', kind: 'level', levelId: 'x-old' };
const review: MissionTask = { id: 'review:2026-11-19', kind: 'review', itemIds: [] };
const mission = (tasks: MissionTask[], done: string[] = []): Mission => ({ createdAt: '', tasks, done });

describe('taskExists', () => {
  it('màn / bài còn trong nội dung thì có; màn đã gỡ, bài lạ thì không; Chơi tự do và ôn luôn có', () => {
    expect(taskExists(level)).toBe(true);
    expect(taskExists({ id: `stars:${l1}`, kind: 'stars', levelId: l1 })).toBe(true);
    expect(taskExists(gone)).toBe(false);
    expect(taskExists({ id: 'stars:x-old', kind: 'stars', levelId: 'x-old' })).toBe(false);
    expect(taskExists({ id: 'typing:typing-l1', kind: 'typing', levelId: 'typing-l1' })).toBe(true);
    expect(taskExists({ id: 'typing:typing-l99', kind: 'typing', levelId: 'typing-l99' })).toBe(false);
    expect(taskExists({ id: 'free:en-match', kind: 'free', subject: 'en', game: 'match' })).toBe(true);
    expect(taskExists(review)).toBe(true);
    expect(taskGone(gone)).toBe(true);
    expect(taskGone(level)).toBe(false);
    expect(taskGone(level, () => false)).toBe(true);
  });
});

describe('missionComplete', () => {
  it('xong khi mọi task trong `done`; thiếu một task thì chưa', () => {
    expect(missionComplete(mission([level, review], [level.id, review.id]))).toBe(true);
    expect(missionComplete(mission([level, review], [review.id]))).toBe(false);
  });

  it('task có màn đã bị gỡ khỏi bản đồ tính là xong (design §4.4)', () => {
    expect(missionComplete(mission([gone, review], [review.id]))).toBe(true);
    // Hàm `exists` giả: mọi đích còn thì task chưa làm vẫn chặn
    expect(missionComplete(mission([gone, review], [review.id]), () => true)).toBe(false);
    expect(missionComplete(mission([level, review], [review.id]), (t) => t.id !== level.id)).toBe(true);
  });

  it('nhiệm vụ không có task nào thì chưa xong', () => {
    expect(missionComplete(mission([]))).toBe(false);
  });
});
