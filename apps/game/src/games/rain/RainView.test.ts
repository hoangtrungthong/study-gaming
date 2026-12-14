import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { QWERTY_STAGE_LESSON, decks, type Deck } from '@study/content';
import { defaultSettings, settings } from '../../settings';
import { romajiDeck, romajiOf } from '../../test/romaji';
import { activeDoc, type GameDoc } from '../../progress/store';
import type { RainController } from './RainScene';

// Bàn phím trên màn của Mầm trong Mưa Chữ (phase-2 P2-Q9 (b), design §2.6). Các ca khác của Mưa Chữ ở `games.test.ts`.

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../../test/audioMock').createAudioMock>,
}));
vi.mock('../../audio', async () => {
  const { createAudioMock } = await import('../../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

// Phaser không chạy được trong jsdom: thay cảnh bằng bản giả giữ lại controller để test tự "tick".
const scene = vi.hoisted(() => ({ ctl: null as null | RainController }));
vi.mock('./RainScene', () => ({
  startRainScene: (_parent: HTMLElement, ctl: RainController) => {
    scene.ctl = ctl;
    return { scene: { burst: vi.fn() }, destroy: vi.fn() };
  },
}));

const { default: RainView } = await import('./RainView.vue');

/** Hồ sơ đã xong chặng QWERTY của Luyện gõ (bài 17 có sao). */
const qwertyDoc = () =>
  ({
    levels: { [QWERTY_STAGE_LESSON]: { bestStars: 3, firstDoneAt: '2026-12-12T00:00:00.000Z' } },
  }) as unknown as GameDoc;

/**
 * Từ ≥ 3 chữ gõ được chỉ bằng phím chữ (tiếng Nhật: romaji chỉ có a–z): từ ngắn trúng ngay ở phím đầu làm ca "gõ dở" mất
 * ý nghĩa; từ có dấu cách / dấu gạch không gõ được trên QWERTY. Tiếng Nhật còn phải gõ lại romaji ra đúng かな (`romajiDeck`).
 */
const typable = (deck: Deck): Deck => {
  const base = romajiDeck(deck);
  return {
    ...base,
    items: base.items.filter((i) => {
      const answer = i.reading ?? i.term;
      return [...answer].length >= 3 && /^[a-z]+$/.test(deck.subject === 'ja' ? romajiOf(i) : answer);
    }),
  };
};

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  delete settings.littleQwerty;
  activeDoc.value = null;
  scene.ctl = null;
});

async function startGame(deck: Deck): Promise<VueWrapper> {
  const w = mount(RainView, { props: { deck }, attachTo: document.body });
  await w.get('[data-testid="rain-start"]').trigger('click');
  await flushPromises();
  scene.ctl!.onEvents(scene.ctl!.game.tick(0.01));
  await w.vm.$nextTick();
  return w;
}

describe('RainView: bàn phím của Mầm theo chặng QWERTY', () => {
  it('Mầm chưa xong chặng: bàn phím chữ của từ đang rơi', async () => {
    settings.ageGroup = 'mam';
    activeDoc.value = { levels: {} } as GameDoc;
    const w = await startGame(decks.en);
    expect(w.find('[data-testid="virtual-keyboard"]').exists()).toBe(true);
    expect(w.find('[data-testid="qwerty-keyboard"]').exists()).toBe(false);
    w.unmount();
  });

  it('Mầm xong chặng: QWERTY không sáng phím, chạm phím gõ trúng hạt, ⌫ xoá, ô gõ chỉ đọc', async () => {
    settings.ageGroup = 'mam';
    activeDoc.value = qwertyDoc();
    const w = await startGame(typable(decks.en));
    expect(w.find('[data-testid="virtual-keyboard"]').exists()).toBe(false);
    const kb = w.get('[data-testid="qwerty-keyboard"]');
    expect(kb.findAll('[aria-current]')).toHaveLength(0);
    expect(kb.findAll('.lit')).toHaveLength(0);
    const input = w.get<HTMLInputElement>('[data-testid="rain-input"]');
    expect(input.attributes('readonly')).toBeDefined();
    expect(input.attributes('inputmode')).toBe('none');

    const ctl = scene.ctl!;
    const term = ctl.game.drops[0]!.item.term;
    await kb.get('[data-testid="qkey-q"]').trigger('click');
    await kb.get('[data-testid="qkey-back"]').trigger('click');
    expect(input.element.value).toBe('');
    for (const c of term) await kb.get(`[data-testid="qkey-${c}"]`).trigger('click');
    expect(ctl.game.score).toBe(1);
    expect(input.element.value).toBe('');
    w.unmount();
  });

  it('Mầm xong chặng, tiếng Nhật: gõ romaji bằng phím thật thì trúng hạt', async () => {
    settings.ageGroup = 'mam';
    activeDoc.value = qwertyDoc();
    const w = await startGame(typable(decks.ja));
    expect(w.find('[data-testid="qwerty-keyboard"]').exists()).toBe(true);
    const ctl = scene.ctl!;
    const drop = ctl.game.drops[0]!;
    for (const c of romajiOf(drop.item)) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: `Key${c.toUpperCase()}` }));
      await w.vm.$nextTick();
    }
    expect(ctl.game.score).toBe(1);
    w.unmount();
  });

  it('phụ huynh tắt "QWERTY cho Mầm": về bàn phím chữ', async () => {
    settings.ageGroup = 'mam';
    settings.littleQwerty = false;
    activeDoc.value = qwertyDoc();
    const w = await startGame(decks.en);
    expect(w.find('[data-testid="virtual-keyboard"]').exists()).toBe(true);
    expect(w.find('[data-testid="qwerty-keyboard"]').exists()).toBe(false);
    w.unmount();
  });

  it('Chồi / Cây xong chặng: không có bàn phím trên màn, gõ bằng bàn phím máy', async () => {
    for (const age of ['choi', 'cay'] as const) {
      settings.ageGroup = age;
      activeDoc.value = qwertyDoc();
      const w = await startGame(decks.en);
      expect(w.find('[data-testid="qwerty-keyboard"]').exists()).toBe(false);
      expect(w.find('[data-testid="virtual-keyboard"]').exists()).toBe(false);
      expect(w.get('[data-testid="rain-input"]').attributes('readonly')).toBeUndefined();
      w.unmount();
    }
  });
});
