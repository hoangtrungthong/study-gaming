import { isStoryFork, type Story, type StoryChoice, type StoryNode } from '@study/content';
import { shuffle, type Rng } from '../random';

export type StoryPick = 'correct' | 'wrong' | 'ignored';

/** Truyện theo nhóm tuổi (`STORY_CONFIG`). */
export interface StoryConfig {
  /** Cách hiện lựa chọn: `picture` chỉ hình (Mầm), `text` câu tiếng Anh (Chồi / Cây), P2-Q14 (a). */
  choices: 'picture' | 'text';
}

/**
 * Luật Truyện Nghe Chọn Nhánh (phase-2 E3, P2-Q14 (a)): nghe từng đoạn, ở chỗ rẽ chọn 1 trong 2 lựa chọn. Chọn sai thì lựa
 * chọn đó mờ đi, tính một lỗi và quay về chính chỗ rẽ (nghe lại, chọn lại, không thua); chọn đúng thì sang đoạn kế. Tới đoạn
 * kết là xong truyện. Thứ tự hai lựa chọn xáo theo `rng`.
 */
export class StoryGame {
  node: StoryNode;
  /** Lựa chọn của chỗ rẽ hiện tại, đã xáo. */
  choices: StoryChoice[] = [];
  /** Lựa chọn (theo vị trí trong `choices`) đã chọn sai ở chỗ rẽ hiện tại. */
  readonly out = new Set<number>();
  /** Đã chọn đúng ở chỗ rẽ hiện tại, chờ sang đoạn kế. */
  solved = false;
  /** Đèn Pin đã chỉ lựa chọn đúng ở chỗ rẽ hiện tại. */
  hinted = false;
  mistakes = 0;
  /** Số chỗ rẽ của truyện (đi theo lựa chọn đúng). */
  readonly forks: number;
  readonly firstTry: string[] = [];
  readonly wrong: string[] = [];
  readonly hintedIds: string[] = [];

  constructor(
    readonly story: Story,
    private readonly rng: Rng = Math.random,
  ) {
    this.node = story.nodes[0]!;
    this.forks = story.nodes.filter(isStoryFork).length;
    this.enter(this.node);
  }

  /** Mã của chỗ rẽ hiện tại trong kết quả lượt chơi: `<truyện>/<đoạn>`. */
  get key(): string {
    return `${this.story.id}/${this.node.id}`;
  }

  get isFork(): boolean {
    return isStoryFork(this.node);
  }

  /** Đang ở đoạn kết: hết truyện. */
  get done(): boolean {
    return !this.isFork;
  }

  /** Vị trí của lựa chọn đúng trong `choices` (-1 ở đoạn kết). */
  get correctIndex(): number {
    return this.choices.findIndex((c) => c.correct);
  }

  choose(index: number): StoryPick {
    const choice = this.choices[index];
    if (!choice || this.solved || this.out.has(index)) return 'ignored';
    if (choice.correct) {
      this.solved = true;
      if (!this.wrong.includes(this.key) && !this.hinted) this.firstTry.push(this.key);
      return 'correct';
    }
    this.out.add(index);
    this.mistakes++;
    if (!this.wrong.includes(this.key)) this.wrong.push(this.key);
    return 'wrong';
  }

  /** Sang đoạn kế (theo lựa chọn đúng); chỉ được khi đã chọn đúng. */
  next(): boolean {
    if (!this.solved) return false;
    const next = this.choices[this.correctIndex]!.next;
    this.enter(this.story.nodes.find((n) => n.id === next)!);
    return true;
  }

  /**
   * Đèn Pin của Truyện: chỉ lựa chọn đúng (chỗ rẽ chỉ có 2 lựa chọn, loại bớt cũng là lộ đáp án). Đã chọn sai một lần thì chỉ
   * còn lựa chọn đúng: không cho dùng để khỏi mất Đèn Pin vô ích.
   */
  get canHint(): boolean {
    return this.isFork && !this.solved && !this.hinted && this.out.size === 0;
  }

  hint(): number {
    if (!this.canHint) return -1;
    this.hinted = true;
    if (!this.wrong.includes(this.key)) this.hintedIds.push(this.key);
    return this.correctIndex;
  }

  private enter(node: StoryNode) {
    this.node = node;
    this.choices = shuffle(node.choices ?? [], this.rng);
    this.out.clear();
    this.solved = false;
    this.hinted = false;
  }
}
