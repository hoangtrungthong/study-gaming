import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { emptyCounters, phrases, regions, type AgeGroup, type Mission } from '@study/content';
import { useDatabase } from '../db';
import { defaultSettings, settings } from '../settings';
import { memoryDb, memoryStorage } from '../test/progress';
import { setClock } from '../progress/clock';

const audio = vi.hoisted(() => ({
  mock: null as null | ReturnType<typeof import('../test/audioMock').createAudioMock>,
}));
vi.mock('../audio', async () => {
  const { createAudioMock } = await import('../test/audioMock');
  audio.mock = createAudioMock();
  return audio.mock;
});

const { activeDoc, createProfile, disposeProgress, flushProgress, initProgress, setLastSubject, updateActiveDoc } =
  await import('../progress/store');
const { default: MissionCard, resetMissionPraise } = await import('./MissionCard.vue');

const DAY = '2026-11-19';
const enL1 = regions.en[0]!.levels[0]!;

async function start(ageGroup: AgeGroup | null = 'choi') {
  let n = 0;
  await initProgress({
    db: await memoryDb(),
    flush: async () => {},
    onSaveError: () => () => {},
    storage: memoryStorage(),
    channel: null,
    openSavedFile: async () => null,
    persist: async () => {},
    newId: () => `id-${++n}`,
  });
  if (ageGroup) await createProfile({ ageGroup, avatar: 'cat' });
}

/** Đặt nhiệm vụ hôm nay sẵn trong gói. */
const setMission = (mission: Mission) =>
  updateActiveDoc((doc) => ({ ...doc, missions: { ...doc.missions, [DAY]: mission } }));

const markDone = (...ids: string[]) =>
  updateActiveDoc((doc) => {
    const m = doc.missions[DAY]!;
    return { ...doc, missions: { ...doc.missions, [DAY]: { ...m, done: [...m.done, ...ids].sort() } } };
  });

type Card = { opening: () => { text: string }[] };
const texts = (w: { vm: unknown }) => (w.vm as Card).opening().map((s) => s.text);

beforeEach(() => {
  setClock(() => new Date(2026, 10, 19, 9, 0));
  Object.assign(settings, defaultSettings());
  audio.mock!.said.length = 0;
  resetMissionPraise();
});

afterEach(async () => {
  await flushProgress();
  disposeProgress();
  setClock(null);
  useDatabase(null);
});

describe('MissionCard', () => {
  it('lần đầu trong ngày tạo nhiệm vụ (3 màn + 1 ôn tập) và lưu vào gói; "Chơi" mở việc kế tiếp', async () => {
    await start();
    const w = mount(MissionCard);
    await flushProgress();
    const mission = activeDoc.value!.missions[DAY]!;
    expect(mission.tasks.map((t) => t.kind)).toEqual(['level', 'level', 'level', 'review']);
    expect(mission.tasks[0]).toMatchObject({ levelId: enL1.id });
    expect(w.findAll('.task')).toHaveLength(4);
    // Thẻ gọn: chỉ hiện "đã xong / tổng", bấm tiêu đề mới mở danh sách
    const toggle = w.get('[data-testid="mission-toggle"]');
    expect(toggle.attributes('aria-expanded')).toBe('false');
    expect(w.get('[data-testid="mission-progress"]').text()).toBe('0/4');
    expect(w.get<HTMLElement>('#mission-tasks').element.style.display).toBe('none');
    await toggle.trigger('click');
    expect(toggle.attributes('aria-expanded')).toBe('true');
    expect(w.get<HTMLElement>('#mission-tasks').element.style.display).toBe('');
    expect(w.text()).toContain(`${regions.en[0]!.titleVi} · Màn 1`);
    const reviewIds = (mission.tasks[3] as { itemIds: string[] }).itemIds;
    expect(w.text()).toContain(`Ôn tập · Nghe Chọn · ${reviewIds.length} từ`);
    expect(w.text()).toContain('Chưa xong');

    await w.get('[data-testid="mission-play"]').trigger('click');
    await markDone(mission.tasks[0]!.id);
    expect(w.get(`[data-testid="mission-task-${mission.tasks[0]!.id}"]`).classes()).toContain('done');
    expect(w.get('[data-testid="mission-progress"]').text()).toBe('1/4');
    await w.get('[data-testid="mission-play"]').trigger('click');
    const levelIds = mission.tasks.slice(0, 2).map((t) => (t.kind === 'level' ? t.levelId : ''));
    expect(w.emitted('playLevel')).toEqual([[levelIds[0]], [levelIds[1]]]);

    await markDone(mission.tasks[1]!.id, mission.tasks[2]!.id);
    await w.get('[data-testid="mission-play"]').trigger('click');
    const review = mission.tasks[3]!;
    expect(w.emitted('playReview')).toEqual([[review.kind === 'review' ? review.itemIds : [], DAY]]);
  });

  it('nhiệm vụ đã có trong ngày thì giữ nguyên; ưu tiên đảo chơi gần nhất khi tạo', async () => {
    await start();
    await setLastSubject('ja');
    const w = mount(MissionCard);
    await flushProgress();
    const first = activeDoc.value!.missions[DAY]!;
    expect(first.tasks[0]).toMatchObject({ levelId: regions.ja[0]!.levels[0]!.id });
    w.unmount();
    await setLastSubject('it');
    const before = activeDoc.value;
    mount(MissionCard);
    expect(activeDoc.value).toBe(before);
  });

  it('task ôn hiện trò phần 1 theo số lượt đã ôn và số từ; không còn từ thì "0 từ"; đã xong thì không đọc số từ', async () => {
    await start();
    const review = { id: `review:${DAY}`, kind: 'review' as const, itemIds: ['ja-mizu', 'ja-neko', 'en-cat'] };
    await setMission({ createdAt: '', tasks: [review], done: [] });
    const w = mount(MissionCard);
    const label = () => w.get(`[data-testid="mission-task-review:${DAY}"]`).text();
    const lastSaid = () => audio.mock!.said.at(-1)!.map((s) => s.text);
    expect(label()).toContain('Ôn tập · Nghe Chọn · 2 từ');
    await updateActiveDoc((doc) => ({
      ...doc,
      byDevice: { d: { ...emptyCounters(), review: { runs: 1, cards: {} } } },
    }));
    expect(label()).toContain('Ôn tập · Ghép Đôi · 2 từ');
    await w.get('[data-testid="mission-read"]').trigger('click');
    expect(lastSaid()).toEqual([
      phrases.missionIntro,
      phrases.missionLeft,
      '1',
      phrases.reviewCount,
      '2',
      phrases.missionPlay,
    ]);

    await setMission({ createdAt: '', tasks: [{ ...review, itemIds: [] }], done: [] });
    expect(label()).toContain('Ôn tập · 0 từ');
    await w.get('[data-testid="mission-read"]').trigger('click');
    expect(lastSaid()).toEqual([phrases.missionIntro, phrases.missionLeft, '1', phrases.missionPlay]);

    const level = { id: `level:${enL1.id}`, kind: 'level' as const, levelId: enL1.id };
    await setMission({ createdAt: '', tasks: [level, review], done: [review.id] });
    await w.get('[data-testid="mission-read"]').trigger('click');
    expect(lastSaid()).toEqual([phrases.missionIntro, phrases.missionLeft, '1', phrases.missionPlay]);
  });

  it('màn không còn trong nội dung vẫn hiện bằng mã màn', async () => {
    await start();
    await setMission({ createdAt: '', tasks: [{ id: 'level:x-old', kind: 'level', levelId: 'x-old' }], done: [] });
    const w = mount(MissionCard);
    expect(w.text()).toContain('x-old');
  });

  it('việc của gói 5: "Ba sao" mở màn như việc màn; "Chơi tự do" / "Luyện gõ" hiện bằng mã, chưa mở (learning-loop việc 1)', async () => {
    await start();
    const stars = { id: `stars:${enL1.id}`, kind: 'stars' as const, levelId: enL1.id };
    const free = { id: 'free:en-match', kind: 'free' as const, subject: 'en' as const, game: 'match' as const };
    const typing = { id: 'typing:typing-l1', kind: 'typing' as const, levelId: 'typing-l1' };
    await setMission({ createdAt: '', tasks: [stars, free, typing], done: [] });
    const w = mount(MissionCard);
    expect(w.get(`[data-testid="mission-task-${stars.id}"]`).text()).toContain(`${regions.en[0]!.titleVi} · Màn 1`);
    expect(w.get(`[data-testid="mission-task-${free.id}"]`).text()).toContain(free.id);
    expect(w.get(`[data-testid="mission-task-${typing.id}"]`).text()).toContain('typing-l1');
    await w.get('[data-testid="mission-play"]').trigger('click');
    expect(w.emitted('playLevel')).toEqual([[enL1.id]]);
    for (const id of [stars.id, free.id]) {
      await markDone(id);
      await w.get('[data-testid="mission-play"]').trigger('click');
    }
    expect(w.emitted('playLevel')).toHaveLength(1);
    expect(w.emitted('playReview')).toBeUndefined();
  });

  it('xong hết: hiện "Đã xong hôm nay", Tomo khen một lần trong lần mở app, nút nghe đọc "đã xong"', async () => {
    await start();
    await setMission({
      createdAt: '',
      tasks: [
        { id: `level:${enL1.id}`, kind: 'level', levelId: enL1.id },
        { id: `review:${DAY}`, kind: 'review', itemIds: ['en-apple'] },
      ],
      done: [`level:${enL1.id}`, `review:${DAY}`],
    });
    const w = mount(MissionCard);
    expect(w.find('[data-testid="mission-play"]').exists()).toBe(false);
    expect(w.get('[data-testid="mission-finished"]').text()).toContain('Đã xong hôm nay');
    expect(texts(w)).toEqual([phrases.missionAllDone]);
    await w.vm.$nextTick();
    expect(w.get('[data-testid="mission"]').classes()).toContain('celebrate');
    expect(texts(w)).toEqual([]);
    expect(texts(mount(MissionCard))).toEqual([]);

    await w.get('[data-testid="mission-read"]').trigger('click');
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.missionDoneToday }]);
  });

  it('nhóm Mầm: Tomo tự đọc nhiệm vụ khi mở; Chồi chỉ đọc khi bấm nghe', async () => {
    await start('mam');
    settings.ageGroup = 'mam';
    const w = mount(MissionCard);
    await flushProgress();
    const count = String((activeDoc.value!.missions[DAY]!.tasks[3] as { itemIds: string[] }).itemIds.length);
    expect(texts(w)).toEqual([
      phrases.missionIntro,
      phrases.missionLeft,
      '4',
      phrases.reviewCount,
      count,
      phrases.missionPlay,
    ]);
    settings.autoRead = false;
    expect(texts(w)).toEqual([]);

    settings.ageGroup = 'choi';
    expect(texts(w)).toEqual([]);
    await w.get('[data-testid="mission-read"]').trigger('click');
    expect(audio.mock!.said.at(-1)!.map((s) => s.text)).toEqual([
      phrases.missionIntro,
      phrases.missionLeft,
      '4',
      phrases.reviewCount,
      count,
      phrases.missionPlay,
    ]);
  });

  it('nhóm Mầm: nút Chơi đọc tên nút rồi mới mở việc; bấm hai lần chỉ mở một lần', async () => {
    await start('mam');
    settings.ageGroup = 'mam';
    const w = mount(MissionCard);
    await flushProgress();
    const play = w.get('[data-testid="mission-play"]');
    expect(play.text()).toBe(phrases.buttonPlay);
    void play.trigger('click');
    await play.trigger('click');
    await flushPromises();
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.buttonPlay }]);
    expect(w.emitted('playLevel')).toHaveLength(1);
  });

  it('nhóm Mầm: giọng không đọc xong thì sau 1,5 giây vẫn mở việc; gỡ thẻ khi đang đọc thì không mở', async () => {
    await start('mam');
    settings.ageGroup = 'mam';
    const w = mount(MissionCard);
    await flushProgress();
    vi.useFakeTimers();
    const hang = () => new Promise<void>(() => {});
    audio.mock!.speaker.say.mockImplementationOnce(hang).mockImplementationOnce(hang);
    const onPlayLevel = vi.fn();
    await w.setProps({ onPlayLevel });
    await w.get('[data-testid="mission-play"]').trigger('click');
    expect(w.emitted('playLevel')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1500);
    expect(w.emitted('playLevel')).toHaveLength(1);
    await w.get('[data-testid="mission-play"]').trigger('click');
    w.unmount();
    await vi.advanceTimersByTimeAsync(1500);
    expect(onPlayLevel).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('big (trang chủ Mầm, UI-7): chỉ một nút "Chơi" lớn mở việc kế tiếp, không danh sách chữ; xong hết thì dấu 🎉', async () => {
    await start('mam');
    settings.ageGroup = 'mam';
    settings.autoRead = false;
    const w = mount(MissionCard, { props: { big: true } });
    await flushProgress();
    expect(w.get('[data-testid="mission"]').classes()).toContain('mission-big');
    expect(w.find('[data-testid="mission-toggle"]').exists()).toBe(false);
    expect(w.find('[data-testid="mission-read"]').exists()).toBe(false);
    expect(w.find('#mission-tasks').exists()).toBe(false);
    expect(w.get('[data-testid="mission-play"]').text()).toContain(phrases.buttonPlay);
    await w.get('[data-testid="mission-play"]').trigger('click');
    await flushPromises();
    const mission = activeDoc.value!.missions[DAY]!;
    expect(w.emitted('playLevel')).toEqual([[(mission.tasks[0] as { levelId: string }).levelId]]);
    expect(audio.mock!.said.at(-1)).toEqual([{ lang: 'vi', text: phrases.buttonPlay }]);
    await markDone(...mission.tasks.map((t) => t.id));
    await w.vm.$nextTick();
    expect(w.find('[data-testid="mission-play"]').exists()).toBe(false);
    expect(w.get('[data-testid="mission-finished"]').text()).toContain('Đã xong hôm nay');
  });

  it('chưa có hồ sơ thì không hiện gì', async () => {
    await start(null);
    const w = mount(MissionCard);
    expect(w.find('[data-testid="mission"]').exists()).toBe(false);
    expect(texts(w)).toEqual([]);
  });
});
