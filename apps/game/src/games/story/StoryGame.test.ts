import { describe, expect, it } from 'vitest';
import { storyFile, type Story } from '@study/content';
import { seededRng } from '../random';
import { StoryGame } from './StoryGame';

const story: Story = storyFile.stories[0]!;
const correctOf = (g: StoryGame) => g.correctIndex;
const wrongOf = (g: StoryGame) => 1 - g.correctIndex;

describe('StoryGame', () => {
  it('bắt đầu ở đoạn đầu, đếm chỗ rẽ, xáo hai lựa chọn theo rng', () => {
    const g = new StoryGame(story, seededRng(1));
    expect(g.node.id).toBe(story.nodes[0]!.id);
    expect(g.forks).toBe(story.nodes.length - 1);
    expect(g.isFork).toBe(true);
    expect(g.done).toBe(false);
    expect([...g.choices].sort((a, b) => a.text.localeCompare(b.text))).toEqual(
      [...story.nodes[0]!.choices!].sort((a, b) => a.text.localeCompare(b.text)),
    );
    expect(g.key).toBe(`${story.id}/n1`);
    // Cùng hạt giống thì cùng thứ tự
    expect(new StoryGame(story, seededRng(1)).choices).toEqual(g.choices);
    const orders = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => new StoryGame(story, seededRng(s)).correctIndex));
    expect(orders).toEqual(new Set([0, 1]));
  });

  it('chọn sai: lựa chọn mờ, một lỗi, vẫn ở chỗ rẽ; chọn lại lựa chọn đó không tính', () => {
    const g = new StoryGame(story, seededRng(2));
    const w = wrongOf(g);
    expect(g.choose(w)).toBe('wrong');
    expect(g.out.has(w)).toBe(true);
    expect(g.mistakes).toBe(1);
    expect(g.node.id).toBe('n1');
    expect(g.choose(w)).toBe('ignored');
    expect(g.choose(9)).toBe('ignored');
    expect(g.mistakes).toBe(1);
    expect(g.next()).toBe(false);
    // Đã sai thì chỉ còn lựa chọn đúng: không cho dùng Đèn Pin
    expect(g.canHint).toBe(false);
    expect(g.hint()).toBe(-1);
    expect(g.choose(correctOf(g))).toBe('correct');
    expect(g.choose(correctOf(g))).toBe('ignored');
    expect(g.wrong).toEqual([`${story.id}/n1`]);
    expect(g.firstTry).toEqual([]);
  });

  it('chọn đúng hết thì đi theo đường truyện tới đoạn kết', () => {
    const g = new StoryGame(story, seededRng(3));
    const visited: string[] = [];
    while (!g.done) {
      visited.push(g.node.id);
      expect(g.choose(correctOf(g))).toBe('correct');
      expect(g.solved).toBe(true);
      expect(g.next()).toBe(true);
      expect(g.out.size).toBe(0);
      expect(g.solved).toBe(false);
    }
    expect(visited).toEqual(story.nodes.slice(0, -1).map((n) => n.id));
    expect(g.node.id).toBe(story.nodes.at(-1)!.id);
    expect(g.choices).toEqual([]);
    expect(g.correctIndex).toBe(-1);
    expect(g.canHint).toBe(false);
    expect(g.hint()).toBe(-1);
    expect(g.firstTry).toEqual(visited.map((id) => `${story.id}/${id}`));
    expect(g.mistakes).toBe(0);
  });

  it('Đèn Pin chỉ lựa chọn đúng, một lần mỗi chỗ rẽ; đúng nhờ Đèn Pin không tính đúng ngay', () => {
    const g = new StoryGame(story, seededRng(4));
    expect(g.canHint).toBe(true);
    expect(g.hint()).toBe(g.correctIndex);
    expect(g.hinted).toBe(true);
    expect(g.canHint).toBe(false);
    expect(g.hint()).toBe(-1);
    g.choose(correctOf(g));
    expect(g.firstTry).toEqual([]);
    expect(g.hintedIds).toEqual([`${story.id}/n1`]);
    g.next();
    expect(g.hinted).toBe(false);
    g.choose(correctOf(g));
    expect(g.canHint).toBe(false);
  });
});
