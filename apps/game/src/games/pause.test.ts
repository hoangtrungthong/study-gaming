import { afterEach, describe, expect, it } from 'vitest';
import { gameHeld, gamePaused, holdGame } from './pause';

afterEach(() => holdGame(false));

describe('pause', () => {
  it('App giữ trò thì trò có vòng lặp thời gian đứng yên, thả thì chạy tiếp', () => {
    expect(gamePaused.value).toBe(false);
    holdGame(true);
    expect(gameHeld.value).toBe(true);
    expect(gamePaused.value).toBe(true);
    holdGame(false);
    expect(gamePaused.value).toBe(false);
  });
});
