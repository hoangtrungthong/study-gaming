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
const { markChestSeen } = await import('./chest');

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
  it('lần đầu trong ngày tạo nhiệm vụ (2 màn + 1 đổi món + 1 ôn tập) và lưu vào gói; "Chơi" mở việc kế tiếp', async () => {
    await start();
    const w = mount(MissionCard);
    await flushProgress();
    const mission = activeDoc.value!.missions[DAY]!;
    expect(mission.tasks.map((t) => t.kind)).toEqual(['level', 'level', 'free', 'review']);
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

  it('dải tuần (learning-loop design §6.4): Chồi / Cây dưới tiêu đề, Mầm hộp quà cạnh nút lớn, Hạt không có', async () => {
    await start('choi');
    settings.ageGroup = 'choi';
    const card = mount(MissionCard);
    await flushProgress();
    expect(card.get('[data-testid="mission"] > [data-testid="week-strip"]').classes()).toContain('week');
    card.unmount();
    settings.ageGroup = 'mam';
    const big = mount(MissionCard, { props: { big: true } });
    expect(big.get('.mission-big [data-testid="week-strip"]').classes()).toContain('week-little');
    big.unmount();
    settings.ageGroup = 'hat';
    const hat = mount(MissionCard, { props: { big: true } });
    expect(hat.find('[data-testid="week-strip"]').exists()).toBe(false);
    hat.unmount();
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
      phrases.missionGift,
      phrases.missionLeft,
      '1',
      phrases.reviewCount,
      '2',
      phrases.missionPlay,
    ]);

    await setMission({ createdAt: '', tasks: [{ ...review, itemIds: [] }], done: [] });
    expect(label()).toContain('Ôn tập · 0 từ');
    await w.get('[data-testid="mission-read"]').trigger('click');
    expect(lastSaid()).toEqual([
      phrases.missionIntro,
      phrases.missionGift,
      phrases.missionLeft,
      '1',
      phrases.missionPlay,
    ]);

    const level = { id: `level:${enL1.id}`, kind: 'level' as const, levelId: enL1.id };
    await setMission({ createdAt: '', tasks: [level, review], done: [review.id] });
    await w.get('[data-testid="mission-read"]').trigger('click');
    expect(lastSaid()).toEqual([
      phrases.missionIntro,
      phrases.missionGift,
      phrases.missionLeft,
      '1',
      phrases.missionPlay,
    ]);
  });

  it('việc đã đổi bài (màn bị gỡ): mờ, "Đã đổi bài", tính là xong, "Chơi" bỏ qua; Tomo báo một câu', async () => {
    await start();
    const gone = { id: 'level:x-old', kind: 'level' as const, levelId: 'x-old' };
    const level = { id: `level:${enL1.id}`, kind: 'level' as const, levelId: enL1.id };
    await setMission({ createdAt: '', tasks: [gone, level], done: [] });
    const w = mount(MissionCard);
    const row = w.get(`[data-testid="mission-task-${gone.id}"]`);
    expect(row.classes()).toEqual(expect.arrayContaining(['done', 'gone']));
    expect(row.text()).toContain('Đã đổi bài');
    expect(row.text()).toContain('Tính là xong');
    expect(w.get('[data-testid="mission-progress"]').text()).toBe('1/2');
    await w.get('[data-testid="mission-play"]').trigger('click');
    expect(w.emitted('playLevel')).toEqual([[enL1.id]]);
    await w.get('[data-testid="mission-read"]').trigger('click');
    expect(audio.mock!.said.at(-1)!.map((s) => s.text)).toEqual([
      phrases.missionIntro,
      phrases.missionGift,
      phrases.taskGone,
      phrases.missionLeft,
      '1',
      phrases.missionPlay,
    ]);
    // Việc còn lại xong: cả nhiệm vụ xong, Tomo khen
    await markDone(level.id);
    expect(w.get('[data-testid="mission-finished"]').text()).toContain('Đã xong hôm nay');
    expect(texts(w)).toEqual([phrases.missionAllDone]);
    // Đã ghi xong trước khi màn bị gỡ: vẫn mờ "Đã đổi bài" (không còn tên màn), Tomo không nhắc lại
    await setMission({ createdAt: '', tasks: [gone, level], done: [gone.id] });
    expect(w.get(`[data-testid="mission-task-${gone.id}"]`).classes()).toContain('gone');
    await w.get('[data-testid="mission-read"]').trigger('click');
    expect(audio.mock!.said.at(-1)!.map((s) => s.text)).not.toContain(phrases.taskGone);
  });

  it('việc đổi món: nhãn Ba sao / Chơi tự do / Luyện gõ, "Chơi" phát đúng sự kiện, Tomo đọc việc kế tiếp', async () => {
    await start();
    const stars = { id: `stars:${enL1.id}`, kind: 'stars' as const, levelId: enL1.id };
    const free = { id: 'free:ja-match', kind: 'free' as const, subject: 'ja' as const, game: 'match' as const };
    const newer = { id: 'free:en-future', kind: 'free' as const, subject: 'en' as const, game: 'future' as 'match' };
    const typing = { id: 'typing:typing-l3', kind: 'typing' as const, levelId: 'typing-l3' };
    await setMission({ createdAt: '', tasks: [stars, free, typing, newer], done: [] });
    const w = mount(MissionCard);
    const row = (id: string) => w.get(`[data-testid="mission-task-${id}"]`).text();
    expect(row(stars.id)).toContain(`⭐⭐⭐Ba sao · ${regions.en[0]!.titleVi} · Màn 1`);
    expect(row(free.id)).toContain(`${phrases.buttonFreePlay} · Ghép Đôi`);
    expect(row(typing.id)).toContain('⌨️Luyện gõ · Bài 3');
    // Trò của bản app mới hơn (nhiệm vụ đồng bộ từ máy khác): không mở được, tính là xong, "Chơi" bỏ qua
    expect(row(newer.id)).toContain('Đã đổi bài');
    const lastSaid = () => audio.mock!.said.at(-1)!.map((s) => s.text);

    await w.get('[data-testid="mission-read"]').trigger('click');
    expect(lastSaid()).toContain(phrases.missionStars);
    await w.get('[data-testid="mission-play"]').trigger('click');
    expect(w.emitted('playLevel')).toEqual([[enL1.id]]);
    await markDone(stars.id);
    await w.get('[data-testid="mission-read"]').trigger('click');
    expect(lastSaid()).toContain(phrases.missionFree);
    await w.get('[data-testid="mission-play"]').trigger('click');
    expect(w.emitted('playFree')).toEqual([['ja', 'match']]);
    await markDone(free.id);
    await w.get('[data-testid="mission-read"]').trigger('click');
    expect(lastSaid()).toContain(phrases.missionTyping);
    await w.get('[data-testid="mission-play"]').trigger('click');
    expect(w.emitted('playTyping')).toEqual([['typing-l3']]);
    expect(w.emitted('playLevel')).toHaveLength(1);
    expect(w.emitted('playReview')).toBeUndefined();
  });

  it('việc không mở được ở bản này / hồ sơ này tính là xong: trò không hợp đảo, Luyện gõ khi đã đổi sang Hạt', async () => {
    await start();
    const kana = { id: 'free:en-kana', kind: 'free' as const, subject: 'en' as const, game: 'kana' as const };
    const typing = { id: 'typing:typing-l1', kind: 'typing' as const, levelId: 'typing-l1' };
    await setMission({ createdAt: '', tasks: [kana, typing], done: [] });
    const w = mount(MissionCard);
    expect(w.get(`[data-testid="mission-task-${kana.id}"]`).classes()).toContain('gone');
    expect(w.get(`[data-testid="mission-task-${typing.id}"]`).classes()).not.toContain('gone');
    await w.get('[data-testid="mission-play"]').trigger('click');
    expect(w.emitted('playTyping')).toEqual([['typing-l1']]);
    settings.ageGroup = 'hat';
    await w.vm.$nextTick();
    expect(w.get(`[data-testid="mission-task-${typing.id}"]`).classes()).toContain('gone');
    expect(w.get('[data-testid="mission-finished"]').text()).toContain('Đã xong hôm nay');
  });

  it('Cây hết Đèn Năng Lượng: "Chơi" mở việc không bị chặn trước (ôn / đổi món), hết thì về việc màn; chưa có rương (LL-Q20)', async () => {
    await start('cay');
    settings.ageGroup = 'cay';
    const level = { id: `level:${enL1.id}`, kind: 'level' as const, levelId: enL1.id };
    const free = { id: 'free:en-match', kind: 'free' as const, subject: 'en' as const, game: 'match' as const };
    const review = { id: `review:${DAY}`, kind: 'review' as const, itemIds: ['en-apple'] };
    await setMission({ createdAt: '', tasks: [level, free, review], done: [] });
    await updateActiveDoc((doc) => ({
      ...doc,
      energy: { lamps: 0, at: new Date(2026, 10, 19, 9, 0).toISOString(), updatedAt: 'x', updatedBy: 'd' },
    }));
    const w = mount(MissionCard);
    await w.get('[data-testid="mission-play"]').trigger('click');
    expect(w.emitted('playFree')).toEqual([['en', 'match']]);
    expect(w.emitted('playLevel')).toBeUndefined();
    // Việc màn bị chặn vẫn là chưa xong
    expect(w.get('[data-testid="mission-progress"]').text()).toBe('0/3');
    await markDone(free.id);
    await w.get('[data-testid="mission-play"]').trigger('click');
    expect(w.emitted('playReview')).toHaveLength(1);
    await markDone(review.id);
    await w.get('[data-testid="mission-play"]').trigger('click');
    expect(w.emitted('playLevel')).toEqual([[enL1.id]]);
    // Việc màn bị chặn chưa xong thật: thẻ gắn lại cũng không mở rương
    mount(MissionCard);
    expect(activeDoc.value!.claims).toBeUndefined();
  });

  it('big (Mầm): nút lớn mở đúng việc đổi món kế tiếp', async () => {
    await start('mam');
    settings.ageGroup = 'mam';
    settings.autoRead = false;
    const free = { id: 'free:en-match', kind: 'free' as const, subject: 'en' as const, game: 'match' as const };
    const typing = { id: 'typing:typing-l1', kind: 'typing' as const, levelId: 'typing-l1' };
    await setMission({ createdAt: '', tasks: [free, typing], done: [] });
    const w = mount(MissionCard, { props: { big: true } });
    await w.get('[data-testid="mission-play"]').trigger('click');
    await flushPromises();
    expect(w.emitted('playFree')).toEqual([['en', 'match']]);
    await markDone(free.id);
    await w.get('[data-testid="mission-play"]').trigger('click');
    await flushPromises();
    expect(w.emitted('playTyping')).toEqual([['typing-l1']]);
  });

  it('xong hết (Hạt, không rương): hiện "Đã xong hôm nay", Tomo khen một lần trong lần mở app, nút nghe đọc "đã xong"', async () => {
    await start('hat');
    settings.ageGroup = 'hat';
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
    expect(activeDoc.value!.claims).toBeUndefined();
  });

  it('xong hết (Chồi): gắn thẻ thì nhận rương ngày; lời khen gộp vào lời tặng quà của rương (không đọc hai lần)', async () => {
    await start();
    await setMission({
      createdAt: '',
      tasks: [{ id: `level:${enL1.id}`, kind: 'level', levelId: enL1.id }],
      done: [`level:${enL1.id}`],
    });
    const w = mount(MissionCard);
    expect(activeDoc.value!.claims).toEqual({
      [`day:${DAY}`]: { at: new Date(2026, 10, 19, 9, 0).toISOString(), hints: 1 },
    });
    expect(w.get('[data-testid="mission-finished"]').text()).toContain('Đã xong hôm nay');
    expect(texts(w)).toEqual([]);
    await w.vm.$nextTick();
    expect(w.get('[data-testid="mission"]').classes()).toContain('celebrate');
    // Mở lại app (rương đã mở trên máy này): không còn lời tặng quà nên Tomo khen như cũ
    resetMissionPraise();
    markChestSeen(activeDoc.value!.profileId, `day:${DAY}`, [`day:${DAY}`]);
    expect(texts(mount(MissionCard))).toEqual([phrases.missionAllDone]);
    // Rương tuần này chưa mở (đủ ngày nhờ đồng bộ): lời rương tuần thay lời khen
    resetMissionPraise();
    await updateActiveDoc((doc) => ({
      ...doc,
      claims: { ...doc.claims, 'week:2026-11-16': { at: '2026-11-19T02:00:00.000Z', hints: 3 } },
    }));
    expect(texts(mount(MissionCard))).toEqual([]);
    // Hạt (gói còn rương của nhóm cũ): không có màn mở rương nên vẫn khen
    resetMissionPraise();
    settings.ageGroup = 'hat';
    expect(texts(mount(MissionCard))).toEqual([phrases.missionAllDone]);
    localStorage.clear();
  });

  it('Hạt (trang chủ thường, không có rương): Tomo đọc nhiệm vụ không hứa quà (việc 10.1)', async () => {
    await start('hat');
    settings.ageGroup = 'hat';
    const w = mount(MissionCard);
    await flushProgress();
    const said = texts(w);
    expect(said[0]).toBe(phrases.missionIntro);
    expect(said).not.toContain(phrases.missionGift);
    w.unmount();
  });

  it('nhóm Mầm: Tomo tự đọc nhiệm vụ khi mở; Chồi chỉ đọc khi bấm nghe', async () => {
    await start('mam');
    settings.ageGroup = 'mam';
    const w = mount(MissionCard);
    await flushProgress();
    const count = String((activeDoc.value!.missions[DAY]!.tasks[3] as { itemIds: string[] }).itemIds.length);
    // Mầm nghe thêm tiến độ tuần (Yêu cầu 9.2)
    expect(texts(w)).toEqual([
      phrases.missionIntro,
      phrases.missionGift,
      phrases.missionLeft,
      '4',
      phrases.reviewCount,
      count,
      phrases.missionPlay,
      phrases.weekProgress,
      '0',
      phrases.weekProgressDays,
      '3',
      phrases.weekProgressLeft,
    ]);
    settings.autoRead = false;
    expect(texts(w)).toEqual([]);

    settings.ageGroup = 'choi';
    expect(texts(w)).toEqual([]);
    await w.get('[data-testid="mission-read"]').trigger('click');
    expect(audio.mock!.said.at(-1)!.map((s) => s.text)).toEqual([
      phrases.missionIntro,
      phrases.missionGift,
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

  it('big (Mầm, learning-loop 7.2): xong hết có rương thì hộp quà 🎁 thay 🎉, chạm thì Tomo đọc lại quà hôm nay', async () => {
    await start('mam');
    settings.ageGroup = 'mam';
    settings.autoRead = false;
    const level = { id: `level:${enL1.id}`, kind: 'level' as const, levelId: enL1.id };
    await setMission({ createdAt: '', tasks: [level], done: [level.id] });
    const w = mount(MissionCard, { props: { big: true } });
    // Rương nhận lúc thẻ gắn: giao diện đổi ở lượt vẽ sau
    await w.vm.$nextTick();
    const done = w.get('[data-testid="mission-finished"]');
    expect(done.element.tagName).toBe('BUTTON');
    expect(done.text()).toBe('🎁');
    expect(done.attributes('aria-label')).toBe(`Đã xong hôm nay. ${phrases.chestTitle}`);
    expect(texts(w)).toEqual([]);
    await done.trigger('click');
    expect(audio.mock!.said.at(-1)!.map((s) => s.text)).toEqual([phrases.chestOpen, '1', phrases.chestHints]);
  });

  it('chưa có hồ sơ thì không hiện gì', async () => {
    await start(null);
    const w = mount(MissionCard);
    expect(w.find('[data-testid="mission"]').exists()).toBe(false);
    expect(texts(w)).toEqual([]);
  });
});
