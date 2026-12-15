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

const { hintLimit, hints, hintsOff, hintsShown, useHint, START_HINTS } = await import('./hints');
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

describe('Đèn Pin của màn trùm: tối đa 3 lần mỗi trận, trừ kho chung (phase-2 design §5.2)', () => {
  afterEach(() => {
    hintLimit.value = null;
  });

  it('dùng tới giới hạn thì Bóng Quên báo hết lượt của trận, kho chung không bị trừ thêm', async () => {
    // Chưa có hồ sơ: kho chỉ đếm trong bộ nhớ, đặt số tuỳ ý được
    await open();
    hints.value = 10;
    hintLimit.value = 3;
    expect(hintsShown.value).toBe(3);
    for (let i = 0; i < 3; i++) expect(useHint()).toBe(true);
    expect(hints.value).toBe(7);
    expect(hintsShown.value).toBe(0);
    expect(useHint()).toBe(false);
    expect(hints.value).toBe(7);
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.bossNoHints }]);
  });

  it('kho chung ít hơn giới hạn: nút hiện số của kho, hết kho thì báo hết Đèn Pin như mọi màn', async () => {
    // Chưa có hồ sơ: kho chỉ đếm trong bộ nhớ, đặt số tuỳ ý được
    await open();
    hints.value = 1;
    hintLimit.value = 3;
    expect(hintsShown.value).toBe(1);
    expect(useHint()).toBe(true);
    expect(useHint()).toBe(false);
    expect(hintLimit.value).toBe(2);
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.noHints }]);
  });

  it('ngoài màn trùm (không giới hạn) nút hiện đúng kho chung', async () => {
    await open();
    hints.value = 9;
    expect(hintsShown.value).toBe(9);
  });
});

describe('Bài Thử vượt: không dùng Đèn Pin (engagement EN-Q22 (a))', () => {
  afterEach(() => {
    hintsOff.value = false;
  });

  it('nút hiện 0, bấm thì Tomo nói bài này không dùng Đèn Pin, kho không bị trừ', async () => {
    await open();
    hints.value = 5;
    hintsOff.value = true;
    expect(hintsShown.value).toBe(0);
    expect(useHint()).toBe(false);
    expect(hints.value).toBe(5);
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.skipNoHints }]);
  });
});
