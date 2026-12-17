import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, h, ref } from 'vue';
import { nextStepKey, resultShowStarsKey } from './nextStep';
import { playingLamps } from '../progress/energy';
import { decks, examples2Files, MASTERED_IVL, showDraftRegions } from '@study/content';
import { activeDoc } from '../progress/store';
import { settings, defaultSettings } from '../settings';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});
const sfx = vi.hoisted(() => ({ playSfx: vi.fn() }));
vi.mock('../audio/sfx', () => sfx);

const { default: KnowledgeCard } = await import('./KnowledgeCard.vue');
const { default: ResultPanel } = await import('./ResultPanel.vue');
const { default: HintButton } = await import('./HintButton.vue');
const { hints, START_HINTS } = await import('../games/hints');
const { default: GameHud } = await import('./GameHud.vue');
const { default: FeedbackMark } = await import('./FeedbackMark.vue');
const { FEEDBACK_MS, useFeedback } = await import('../games/feedback');

const mizu = decks.ja.items.find((i) => i.id === 'ja-mizu')!;
const apple = decks.en.items.find((i) => i.id === 'en-apple')!;
/** Hồ sơ giả chỉ có lịch ôn: `ivl` theo mã thẻ. */
const docWithIvl = (ivl: Record<string, number>) =>
  ({ srs: Object.fromEntries(Object.entries(ivl).map(([id, v]) => [id, { ivl: v }])) }) as unknown as NonNullable<
    typeof activeDoc.value
  >;

beforeEach(() => {
  Object.assign(settings, defaultSettings());
  audio.mock!.said.length = 0;
  audio.mock!.speaker.say.mockClear();
  audio.mock!.speaker.stop.mockClear();
  sfx.playSfx.mockClear();
  hints.value = START_HINTS;
});

describe('KnowledgeCard', () => {
  it('hiện từ, cách đọc, romaji, Hán Việt, ví dụ song ngữ và tự đọc to', () => {
    const w = mount(KnowledgeCard, { props: { deck: decks.ja, item: mizu } });
    const text = w.text();
    for (const part of ['水', 'みず', 'mizu', 'nước', 'Hán Việt: THỦY', '水を のみます。', 'Tôi uống nước.']) {
      expect(text).toContain(part);
    }
    expect(audio.mock!.said[0]![0]).toEqual({ lang: 'ja', text: 'みず' });
  });

  it('tô sáng đoạn đang đọc; đọc xong thì bỏ tô', async () => {
    let report: ((i: number) => void) | undefined;
    audio.mock!.speaker.say.mockImplementationOnce(async (_s, cb) => void (report = cb));
    const w = mount(KnowledgeCard, { props: { deck: decks.ja, item: mizu } });
    report!(0);
    await w.vm.$nextTick();
    expect(w.find('.term').classes()).toContain('lit');
    report!(2);
    await w.vm.$nextTick();
    expect(w.find('.hanviet').classes()).toContain('lit');
    report!(-1);
    await w.vm.$nextTick();
    expect(w.findAll('.lit')).toHaveLength(0);
  });

  it('tắt tự đọc thì chỉ đọc khi bấm Nghe lại; tắt tiếng Việt thì ẩn dòng tiếng Việt', async () => {
    settings.autoRead = false;
    settings.showVietnamese = false;
    const w = mount(KnowledgeCard, { props: { deck: decks.en, item: apple } });
    expect(audio.mock!.speaker.say).not.toHaveBeenCalled();
    expect(w.text()).not.toContain('quả táo');
    expect(w.text()).not.toContain('Trước apple');
    await w.get('button[aria-label="Nghe lại"]').trigger('click');
    expect(audio.mock!.speaker.say).toHaveBeenCalledTimes(1);
    w.unmount();
    expect(audio.mock!.speaker.stop).toHaveBeenCalled();
  });

  it('báo hiệu của lượt đọc cũ (bị huỷ) không xoá tô sáng của lượt mới', async () => {
    const callbacks: ((i: number) => void)[] = [];
    audio.mock!.speaker.say.mockImplementation(async (_s, cb) => void callbacks.push(cb!));
    const w = mount(KnowledgeCard, { props: { deck: decks.ja, item: mizu } });
    await w.get('button[aria-label="Nghe lại"]').trigger('click');
    callbacks[1]!(0);
    callbacks[0]!(-1); // lượt đầu bị huỷ, báo xong muộn
    await w.vm.$nextTick();
    expect(w.find('.term').classes()).toContain('lit');
    audio.mock!.speaker.say.mockReset();
    audio.mock!.speaker.say.mockImplementation(async (segments, onSegment) => {
      audio.mock!.said.push(segments);
      segments.forEach((_, i) => onSegment?.(i));
    });
  });

  describe('câu ví dụ thứ hai (engagement Yêu cầu 2.4)', () => {
    const mizu2 = examples2Files['ja-r1']!.examples.find((e) => e.itemId === 'ja-mizu')!;
    const apple2 = examples2Files['en-r1']!.examples.find((e) => e.itemId === 'en-apple')!;

    const reset = () => {
      activeDoc.value = null;
      showDraftRegions(false);
    };
    beforeEach(reset);
    afterEach(reset);

    it('từ đã thuộc, file xem được: hiện câu, cách đọc, dịch; đọc câu theo かな; tô sáng câu đang đọc', async () => {
      showDraftRegions(true);
      activeDoc.value = docWithIvl({ 'ja-mizu': MASTERED_IVL });
      let report: ((i: number) => void) | undefined;
      audio.mock!.speaker.say.mockImplementationOnce(async (_s, cb) => void (report = cb));
      const w = mount(KnowledgeCard, { props: { deck: decks.ja, item: mizu } });
      const box = w.get('[data-testid="second-example"]');
      expect(box.text()).toContain(mizu2.text);
      expect(box.text()).toContain(mizu2.reading);
      expect(box.text()).toContain(mizu2.textVi);
      const spoken = audio.mock!.speaker.say.mock.calls[0]![0].map((s) => s.text);
      expect(spoken).toContain(mizu2.reading);
      report!(spoken.indexOf(mizu2.reading!));
      await w.vm.$nextTick();
      expect(box.findAll('p')[0]!.classes()).toContain('lit');
      report!(spoken.indexOf(mizu2.textVi));
      await w.vm.$nextTick();
      expect(box.find('.vi').classes()).toContain('lit');
    });

    it('lịch ôn đổi khi thẻ đang mở thì giữ nguyên; sang từ khác thì đọc lại khoảng ôn của từ đó', async () => {
      showDraftRegions(true);
      activeDoc.value = docWithIvl({ 'en-apple': 60, 'en-cat': 1 });
      const w = mount(KnowledgeCard, { props: { deck: decks.en, item: apple } });
      expect(w.find('[data-testid="second-example"]').exists()).toBe(true);
      activeDoc.value = docWithIvl({ 'en-apple': 1, 'en-cat': 1 });
      await w.vm.$nextTick();
      expect(w.find('[data-testid="second-example"]').exists()).toBe(true);
      await w.setProps({ item: decks.en.items.find((i) => i.id === 'en-cat')! });
      expect(w.find('[data-testid="second-example"]').exists()).toBe(false);
    });

    it('câu tiếng Nhật toàn かな (reading trùng câu): không lặp dòng cách đọc', () => {
      showDraftRegions(true);
      const neko = decks.ja.items.find((i) => i.id === 'ja-neko')!;
      const neko2 = examples2Files['ja-r1']!.examples.find((e) => e.itemId === 'ja-neko')!;
      expect(neko2.reading).toBe(neko2.text);
      activeDoc.value = docWithIvl({ 'ja-neko': MASTERED_IVL });
      const box = mount(KnowledgeCard, { props: { deck: decks.ja, item: neko } }).get('[data-testid="second-example"]');
      expect(box.text()).toContain(neko2.text);
      expect(box.find('.reading').exists()).toBe(false);
    });

    it('file đã duyệt, bản thường (không xem trước): từ đã thuộc thấy câu', () => {
      const file = examples2Files['en-r1']!;
      const status = file.status;
      file.status = 'reviewed';
      try {
        activeDoc.value = docWithIvl({ 'en-apple': MASTERED_IVL });
        const box = mount(KnowledgeCard, { props: { deck: decks.en, item: apple } }).get(
          '[data-testid="second-example"]',
        );
        expect(box.text()).toContain(apple2.text);
      } finally {
        file.status = status;
      }
    });

    it('tiếng Anh không có dòng cách đọc; tắt tiếng Việt thì ẩn dòng dịch', () => {
      showDraftRegions(true);
      settings.showVietnamese = false;
      activeDoc.value = docWithIvl({ 'en-apple': 60 });
      const box = mount(KnowledgeCard, { props: { deck: decks.en, item: apple } }).get(
        '[data-testid="second-example"]',
      );
      expect(box.text()).toBe(apple2.text);
      expect(box.find('.reading').exists()).toBe(false);
    });

    it('chưa thuộc, chưa có hồ sơ, hoặc file còn draft (bản thường) thì không hiện', () => {
      showDraftRegions(true);
      activeDoc.value = docWithIvl({ 'en-apple': MASTERED_IVL - 1 });
      expect(
        mount(KnowledgeCard, { props: { deck: decks.en, item: apple } })
          .find('[data-testid="second-example"]')
          .exists(),
      ).toBe(false);
      activeDoc.value = null;
      expect(
        mount(KnowledgeCard, { props: { deck: decks.en, item: apple } })
          .find('[data-testid="second-example"]')
          .exists(),
      ).toBe(false);
      showDraftRegions(false);
      activeDoc.value = docWithIvl({ 'en-apple': 60 });
      const w = mount(KnowledgeCard, { props: { deck: decks.en, item: apple } });
      expect(w.find('[data-testid="second-example"]').exists()).toBe(false);
      expect(audio.mock!.said.at(-1)!.map((s) => s.text)).not.toContain(apple2.text);
    });
  });

  it('đổi sang từ khác thì đọc từ mới', async () => {
    const w = mount(KnowledgeCard, { props: { deck: decks.en, item: apple } });
    await w.setProps({ item: decks.en.items[1]! });
    expect(audio.mock!.said.at(-1)![0]).toEqual({ lang: 'en', text: decks.en.items[1]!.term });
    settings.autoRead = false;
    await w.setProps({ item: apple });
    expect(audio.mock!.said).toHaveLength(2);
  });
});

describe('ResultPanel', () => {
  it('hiện số sao, lời nhắn, nhận focus và phát sự kiện', async () => {
    const w = mount(ResultPanel, {
      props: { stars: 2, message: 'Giỏi' },
      slots: { default: '<p>thêm</p>' },
      attachTo: document.body,
    });
    expect(document.activeElement).toBe(w.get('[data-testid="result"]').element);
    expect(w.findAll('.on')).toHaveLength(2);
    expect(w.text()).toContain('Giỏi');
    expect(w.text()).toContain('thêm');
    await w.findAll('button')[0]!.trigger('click');
    await w.findAll('button')[1]!.trigger('click');
    expect(w.emitted('again')).toHaveLength(1);
    expect(w.emitted('exit')).toHaveLength(1);
    expect(w.find('[data-testid="result-next"]').exists()).toBe(false);
    expect(w.findAll('button')[0]!.classes()).toEqual(expect.arrayContaining(['primary', 'main']));
    expect(w.findAll('button')[1]!.classes()).toContain('ghost');
  });

  it('Tomo to ở trên, vui khi có sao; sao đạt / chưa đạt có lớp riêng', () => {
    const w = mount(ResultPanel, { props: { stars: 2, message: 'Giỏi' } });
    expect(w.get('.tomo').classes()).toContain('cheer');
    expect(w.findAll('.star')).toHaveLength(3);
    expect(w.findAll('.star.on')).toHaveLength(2);
    expect(w.get('.stars').attributes('aria-label')).toBe('2 trên 3 sao');
    const none = mount(ResultPanel, { props: { stars: 0, message: 'Thử lại nhé' } });
    expect(none.get('.tomo').classes()).not.toContain('cheer');
  });

  it('lượt không có sao (Thử thách tốc độ): không hiện hàng sao, không tiếng sao, Tomo vẫn vui', () => {
    vi.useFakeTimers();
    sfx.playSfx.mockClear();
    const w = mount(ResultPanel, { props: { message: '30 từ / phút' } });
    vi.advanceTimersByTime(1000);
    expect(w.find('.stars').exists()).toBe(false);
    expect(w.get('.tomo').classes()).toContain('cheer');
    expect(sfx.playSfx).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('mỗi sao một tiếng theo nhịp hoạt hình; đủ 3 sao thêm tiếng "xong"; không có sao thì im lặng', () => {
    vi.useFakeTimers();
    mount(ResultPanel, { props: { stars: 3, message: 'Giỏi' } });
    vi.advanceTimersByTime(1000);
    expect(sfx.playSfx.mock.calls).toEqual([['star'], ['star'], ['star'], ['complete']]);
    sfx.playSfx.mockClear();
    mount(ResultPanel, { props: { stars: 2, message: 'Giỏi' } });
    vi.advanceTimersByTime(1000);
    expect(sfx.playSfx.mock.calls).toEqual([['star'], ['star']]);
    sfx.playSfx.mockClear();
    mount(ResultPanel, { props: { stars: 0, message: 'Thử lại nhé' } });
    // Gỡ bảng trước khi sao hiện hết: không phát tiếp
    const gone = mount(ResultPanel, { props: { stars: 3, message: 'Giỏi' } });
    vi.advanceTimersByTime(200);
    gone.unmount();
    vi.advanceTimersByTime(1000);
    expect(sfx.playSfx.mock.calls).toEqual([['star'], ['star']]);
    vi.useRealTimers();
  });

  it('bảng các phần của bài Thử vượt (resultShowStars = false): không hàng sao, không tiếng sao', () => {
    vi.useFakeTimers();
    sfx.playSfx.mockClear();
    const w = mount(ResultPanel, {
      props: { stars: 3, message: 'Giỏi' },
      global: { provide: { [resultShowStarsKey as symbol]: ref(false) } },
    });
    vi.advanceTimersByTime(1000);
    expect(w.find('.stars').exists()).toBe(false);
    expect(sfx.playSfx).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('có bước tiếp thì nút đó là nút chính, "Chơi lại" thành nút phụ', async () => {
    const go = vi.fn();
    const w = mount(ResultPanel, {
      props: { stars: 3, message: 'Giỏi' },
      global: { provide: { [nextStepKey as symbol]: ref({ label: 'Tiếp: Viết Lại Từ', go }) } },
    });
    const next = w.get('[data-testid="result-next"]');
    expect(next.text()).toBe('Tiếp: Viết Lại Từ');
    expect(next.classes()).toEqual(expect.arrayContaining(['primary', 'main']));
    expect(w.findAll('button')[1]!.classes()).not.toContain('primary');
    expect(w.findAll('button')[1]!.classes()).toContain('ghost');
    await next.trigger('click');
    expect(go).toHaveBeenCalledOnce();
  });
});

describe('HintButton', () => {
  it('hiện số Đèn Pin còn lại và phát use khi bấm', async () => {
    const w = mount(HintButton);
    const btn = w.get('button');
    expect(btn.text()).toContain(String(START_HINTS));
    expect(btn.attributes('aria-label')).toBe(`Đèn Pin, còn ${START_HINTS}`);
    expect(btn.attributes('aria-disabled')).toBeUndefined();
    expect(btn.attributes('disabled')).toBeUndefined();
    await btn.trigger('click');
    expect(w.emitted('use')).toHaveLength(1);
  });

  it('hết Đèn Pin thì chỉ mờ (aria-disabled), vẫn focus được và vẫn phát use', async () => {
    hints.value = 0;
    const w = mount(HintButton, { attachTo: document.body });
    const btn = w.get('button');
    expect(btn.attributes('aria-disabled')).toBe('true');
    expect(btn.attributes('disabled')).toBeUndefined();
    expect(btn.attributes('aria-label')).toBe('Đèn Pin, còn 0');
    (btn.element as HTMLButtonElement).focus();
    expect(document.activeElement).toBe(btn.element);
    await btn.trigger('click');
    expect(w.emitted('use')).toHaveLength(1);
    w.unmount();
  });

  it('prop disabled thì tắt hẳn nút', () => {
    const w = mount(HintButton, { props: { disabled: true } });
    expect(w.get('button').attributes('disabled')).toBeDefined();
  });
});

describe('GameHud', () => {
  it('nút về đảo, tên trò, thanh tiến độ có số; Nghe lại và Đèn Pin ở chỗ cố định', async () => {
    const w = mount(GameHud, {
      props: { title: 'Nghe Chọn', progress: { value: 3, max: 4 }, replay: 'x-replay' },
      slots: { hint: '<button class="slot-hint">Đèn</button>', stats: '<span class="slot-stats">⭐ 2</span>' },
    });
    expect(w.get('h2').text()).toBe('Nghe Chọn');
    expect(w.get('.back').text()).toBe('← Đảo');
    const bar = w.get('[role="progressbar"]');
    expect(bar.attributes()).toMatchObject({
      'aria-valuenow': '3',
      'aria-valuemax': '4',
      'aria-valuetext': '3/4',
      'aria-label': 'Tiến độ Nghe Chọn',
    });
    expect(w.get<HTMLElement>('.fill').element.style.width).toBe('75%');
    expect(w.get('.count').text()).toBe('3/4');
    expect(w.find('.side .slot-hint').exists()).toBe(true);
    expect(w.find('.mid .slot-stats').exists()).toBe(true);
    const replay = w.get('[data-testid="x-replay"]');
    expect(replay.text()).toBe('🔊 Nghe lại');
    await replay.trigger('click');
    await w.get('.back').trigger('click');
    expect(w.emitted('replay')).toHaveLength(1);
    expect(w.emitted('exit')).toHaveLength(1);
  });

  it('đang chơi màn có tính Đèn Năng Lượng (Cây): đèn ở cạnh Đèn Pin; lượt khác thì không', async () => {
    const w = mount(GameHud, { props: { title: 'Nghe Chọn' } });
    expect(w.find('[data-testid="energy-lamps"]').exists()).toBe(false);
    playingLamps.value = true;
    await w.vm.$nextTick();
    expect(w.find('.side [data-testid="energy-lamps"]').classes()).toContain('compact');
    playingLamps.value = false;
    w.unmount();
  });

  it('chữ riêng cạnh thanh, thanh không quá 0–100 %, không có tiến độ / Nghe lại thì không hiện', async () => {
    const w = mount(GameHud, {
      props: {
        title: 'Đưa Bit Về Nhà',
        progress: { value: 9, max: 6, text: '9/6 khối' },
        replay: 'r',
        replayDisabled: true,
      },
    });
    expect(w.get('.count').text()).toBe('9/6 khối');
    expect(w.get('[role="progressbar"]').attributes('aria-valuetext')).toBe('9/6 khối');
    expect(w.get<HTMLElement>('.fill').element.style.width).toBe('100%');
    expect(w.get('[data-testid="r"]').attributes('disabled')).toBeDefined();
    await w.setProps({ progress: { value: 0, max: 0 } });
    expect(w.get<HTMLElement>('.fill').element.style.width).toBe('0%');
    await w.setProps({ progress: undefined, replay: undefined });
    expect(w.find('[role="progressbar"]').exists()).toBe(false);
    expect(w.find('.replay').exists()).toBe(false);
  });

  it('thanh tô theo số câu đã xong (`fill`), chữ vẫn là câu đang hỏi; Mầm có nút Nghe lại to', async () => {
    settings.ageGroup = 'mam';
    const w = mount(GameHud, { props: { title: 'Nghe Chọn', progress: { value: 1, fill: 0, max: 4 }, replay: 'r' } });
    expect(w.get<HTMLElement>('.fill').element.style.width).toBe('0%');
    expect(w.get('.count').text()).toBe('1/4');
    expect(w.get('[data-testid="r"]').classes()).toContain('big');
    settings.ageGroup = 'choi';
    await w.setProps({ progress: { value: 4, fill: 3, max: 4 } });
    expect(w.get<HTMLElement>('.fill').element.style.width).toBe('75%');
    expect(w.get('[data-testid="r"]').classes()).not.toContain('big');
  });
});

describe('Phản hồi đúng / sai (useFeedback + FeedbackMark)', () => {
  const Host = defineComponent({
    setup(_, { expose }) {
      const fb = useFeedback();
      expose(fb);
      return () =>
        ['a', 'b'].map((id) =>
          h('button', { class: ['tile', fb.classOf(id)], 'data-id': id }, [h(FeedbackMark, { kind: fb.of(id) })]),
        );
    },
  });
  type Fb = ReturnType<typeof useFeedback>;

  it('hiện ✓ / ✗ kèm hiệu ứng, giữ đủ FEEDBACK_MS rồi tự bỏ; hiện lại thì tính giờ lại từ đầu', async () => {
    vi.useFakeTimers();
    const w = mount(Host);
    const fb = w.vm as unknown as Fb;
    expect(w.find('[data-feedback]').exists()).toBe(false);
    fb.show('a', 'right');
    fb.show('b', 'wrong');
    await w.vm.$nextTick();
    expect(w.get('[data-id="a"]').classes()).toContain('fb-bounce');
    expect(w.get('[data-id="b"]').classes()).toContain('fb-shake');
    expect(w.get('[data-id="a"] [data-feedback="right"]').text()).toBe('✓');
    expect(w.get('[data-id="b"] [data-feedback="wrong"]').text()).toBe('✗');
    // Chỉ là hình: trình đọc màn hình bỏ qua, không có chữ báo lỗi
    expect(w.get('[data-id="b"] [data-feedback]').attributes('aria-hidden')).toBe('true');
    vi.advanceTimersByTime(FEEDBACK_MS - 100);
    fb.show('a', 'wrong');
    vi.advanceTimersByTime(100);
    await w.vm.$nextTick();
    expect(w.find('[data-id="b"] [data-feedback]').exists()).toBe(false);
    expect(w.find('[data-id="a"] [data-feedback="wrong"]').exists()).toBe(true);
    vi.advanceTimersByTime(FEEDBACK_MS);
    await w.vm.$nextTick();
    expect(w.find('[data-feedback]').exists()).toBe(false);
    vi.useRealTimers();
  });

  it('kèm tiếng đúng / sai (UI-10)', () => {
    const fb = mount(Host).vm as unknown as Fb;
    fb.show('a', 'right');
    fb.show('b', 'wrong');
    expect(sfx.playSfx.mock.calls).toEqual([['correct'], ['wrong']]);
  });

  it('clear bỏ hết ngay; gỡ màn thì huỷ hẹn giờ', async () => {
    vi.useFakeTimers();
    const w = mount(Host);
    const fb = w.vm as unknown as Fb;
    fb.show('a', 'right', 5000);
    fb.show('b', 'wrong');
    fb.clear();
    await w.vm.$nextTick();
    expect(w.find('[data-feedback]').exists()).toBe(false);
    expect(fb.of('a')).toBeNull();
    fb.show('a', 'right');
    w.unmount();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});
