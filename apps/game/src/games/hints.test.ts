import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { phrases } from '@study/content';
import { useDatabase } from '../db';
import { memoryDb, memoryStorage } from '../test/progress';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { hints, useHint, START_HINTS } = await import('./hints');
const store = await import('../progress/store');

async function open() {
  await store.initProgress({
    db: await memoryDb(),
    flush: async () => {},
    onSaveError: () => () => {},
    storage: memoryStorage(),
    channel: null,
  });
}

beforeEach(() => {
  audio.mock!.said.length = 0;
});

afterEach(async () => {
  await store.flushProgress();
  store.disposeProgress();
  useDatabase(null);
});

describe('Đèn Pin theo hồ sơ', () => {
  it('đọc kho của hồ sơ đang chơi, dùng thì trừ và lưu; mở lại vẫn còn đúng', async () => {
    await open();
    await store.createProfile({ ageGroup: 'cay', avatar: 'cat' });
    expect(hints.value).toBe(START_HINTS);
    expect(useHint()).toBe(true);
    expect(hints.value).toBe(START_HINTS - 1);
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.hint }]);
    await store.flushProgress();
    expect(store.activeDoc.value!.byDevice[store.progress.deviceId]?.hintsUsed).toBe(1);
  });

  it('hết Đèn Pin thì Tomo báo hết, nút vẫn bấm được', async () => {
    await open();
    await store.createProfile({ ageGroup: 'cay', avatar: 'cat' });
    for (let i = 0; i < START_HINTS; i++) useHint();
    expect(useHint()).toBe(false);
    expect(hints.value).toBe(0);
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.noHints }]);
  });
});
