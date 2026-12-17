import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dayKey, emptyProgress, hintCount, regions, type Mission } from '@study/content';
import { addOutbox, readAccount, readOutbox, writeAccount } from '../account/state';
import { fakeDevice, memoryDb } from '../test/progress';
import { setClock } from './clock';
import {
  MAX_PROFILES,
  accountDb,
  activeDoc,
  createProfile,
  deleteProfile,
  detachProfile,
  disposeProgress,
  docsForSync,
  flushProgress,
  initProgress,
  onProfileDeleted,
  persistAccount,
  profileDoc,
  progress,
  receiveSyncedDocs,
  selectProfile,
  setTypingClock,
  updateProfile,
} from './store';

const NOW = new Date('2026-11-20T08:00:00Z');

function serverDoc(profileId: string, levelId = 'en-r1-l1') {
  const doc = emptyProgress({ profileId, deviceId: 'other', now: NOW, ageGroup: 'cay', avatar: 'tomo', settings: {} });
  return { ...doc, levels: { [levelId]: { bestStars: 3 as const, firstDoneAt: NOW.toISOString() } } };
}

async function open() {
  let n = 0;
  await initProgress({
    db: await memoryDb(),
    flush: async () => {},
    storage: null,
    channel: null,
    openSavedFile: async () => null,
    persist: async () => {},
    newId: () => `id-${++n}`,
  });
}

beforeEach(() => setClock(() => NOW));
afterEach(() => {
  disposeProgress();
  setClock(null);
});

describe('kho tiến độ cho đồng bộ tài khoản', () => {
  it('chưa mở kho: không có DB, không có gói, ghi tài khoản trả false', async () => {
    expect(accountDb()).toBeNull();
    expect(docsForSync()).toEqual([]);
    expect(await persistAccount(async () => {})).toBe(false);
  });

  it('gói của một hồ sơ cho Bảng tuần (engagement design §7): chưa mở kho / không có hồ sơ thì null; gói đồng bộ về cũng đọc được', async () => {
    expect(profileDoc('x')).toBeNull();
    await open();
    const a = await createProfile({ ageGroup: 'choi', avatar: 'cat', nickname: 'Bin' });
    expect(profileDoc(a)?.profileId).toBe(a);
    const doc = profileDoc(a)!;
    // Kiểm lúc typecheck, không chạy: gói trả ra là chỉ đọc
    const mutate = () => {
      // @ts-expect-error profileId chỉ đọc
      doc.profileId = 'x';
    };
    expect(mutate).toBeTypeOf('function');
    expect(profileDoc('srv-1')).toBeNull();
    await receiveSyncedDocs([serverDoc('srv-1')]);
    expect(profileDoc('srv-1')?.profileId).toBe('srv-1');
  });

  it('gói gửi lên là mọi hồ sơ trên máy; ghi tài khoản cùng một lần lưu', async () => {
    await open();
    const a = await createProfile({ ageGroup: 'choi', avatar: 'cat', nickname: 'Bin' });
    expect(docsForSync().map((d) => d.profileId)).toEqual([a]);
    expect(JSON.stringify(docsForSync())).not.toContain('Bin');
    expect(
      await persistAccount((db) =>
        writeAccount(db, { userId: 'u1', emailMasked: 'a***@b.vn', lastSyncAt: null, syncError: null }, NOW),
      ),
    ).toBe(true);
    expect((await readAccount(accountDb()!)).userId).toBe('u1');
  });

  it('nhận gói từ máy chủ: gộp hồ sơ đã có, thêm hồ sơ máy khác, bỏ hồ sơ đã xoá, báo gói mới hơn', async () => {
    await open();
    const mine = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    const gone = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await deleteProfile(gone);
    await selectProfile(mine);
    const res = await receiveSyncedDocs([
      serverDoc(mine, 'en-r1-l2'),
      serverDoc('from-other'),
      serverDoc(gone),
      { ...serverDoc('newer'), schema: 99 },
      'hỏng',
    ]);
    expect(res).toEqual({ newer: true });
    expect(Object.keys(activeDoc.value!.levels)).toEqual(['en-r1-l2']);
    expect(progress.profiles.map((p) => p.id)).toEqual([mine, 'from-other']);
    expect(progress.activeProfileId).toBe(mine);
    expect((await receiveSyncedDocs([])).newer).toBe(false);
  });

  it('nhận gói Hạt (schema 3 của bản trước): thêm hồ sơ Hạt; gộp vào hồ sơ Mầm theo hồ sơ sửa sau; ghi ra gói 6', async () => {
    await open();
    const mine = await createProfile({ ageGroup: 'mam', avatar: 'cat' });
    const hat = (profileId: string, at: string) => {
      const doc = serverDoc(profileId);
      return { ...doc, schema: 3, profile: { ...doc.profile, ageGroup: 'hat', updatedAt: at } };
    };
    const res = await receiveSyncedDocs([hat('from-other', NOW.toISOString()), hat(mine, '2026-11-21T00:00:00.000Z')]);
    expect(res).toEqual({ newer: false });
    expect(progress.profiles.map((p) => [p.id, p.ageGroup, p.readOnly])).toEqual([
      [mine, 'hat', false],
      ['from-other', 'hat', false],
    ]);
    expect(docsForSync().map((d) => d.schema)).toEqual([6, 6]);
  });

  it('máy chạy giờ trước: dời gói của mình theo độ lệch với serverNow và lưu lại; bản sửa sau đó của máy khác giữ ở lần sau', async () => {
    const fast = new Date('2027-06-01T00:00:00.000Z');
    setClock(() => fast);
    await open();
    const mine = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    expect(docsForSync()[0]!.settings.updatedAt).toBe(fast.toISOString());
    // Máy chủ cũ (không có serverNow): giữ cách cũ, không kẹp
    await receiveSyncedDocs([]);
    expect(docsForSync()[0]!.settings.updatedAt).toBe(fast.toISOString());
    // Lần 1: máy chủ đã kẹp gói về giờ của nó và trả serverNow
    const s1 = NOW.toISOString();
    const stored = { ...docsForSync()[0]! };
    const clamped = {
      ...stored,
      profile: { ...stored.profile, updatedAt: s1 },
      settings: { ...stored.settings, updatedAt: s1 },
    };
    await receiveSyncedDocs([clamped], { serverNow: s1, sentAt: fast });
    await flushProgress();
    expect(docsForSync()[0]!.profile.updatedAt).toBe(s1);
    expect(docsForSync()[0]!.settings.updatedAt).toBe(s1);
    // Máy khác đổi ảnh đại diện một giờ sau; lần 2 gói của máy này (không đổi) không còn mốc tương lai để thắng
    const later = new Date(NOW.getTime() + 60 * 60_000).toISOString();
    const theirs = { ...clamped, profile: { ...clamped.profile, avatar: 'dog', updatedAt: later, updatedBy: 'dev-2' } };
    const twoHours = 2 * 60 * 60_000;
    await receiveSyncedDocs([theirs], {
      serverNow: new Date(NOW.getTime() + twoHours).toISOString(),
      sentAt: new Date(fast.getTime() + twoHours),
    });
    expect(docsForSync()[0]!.profile).toMatchObject({ avatar: 'dog', updatedBy: 'dev-2' });
    expect(progress.profiles.find((p) => p.id === mine)!.avatar).toBe('dog');
  });

  it('máy đã đủ hồ sơ thì không thêm hồ sơ từ máy chủ', async () => {
    await open();
    for (let i = 0; i < MAX_PROFILES; i++) await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await receiveSyncedDocs([serverDoc('extra')]);
    expect(progress.profiles).toHaveLength(MAX_PROFILES);
  });

  it('giữ hồ sơ đã xoá ở máy khác: chép sang mã mới, giữ biệt danh và hồ sơ đang chơi', async () => {
    await open();
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat', nickname: 'Na' });
    setTypingClock(true);
    const fresh = await detachProfile(id);
    expect(fresh).not.toBe(id);
    // Đồng hồ Luyện gõ (chỉ trên máy) đi theo mã mới
    expect(progress.typingClock.on).toBe(true);
    expect(progress.profiles).toEqual([expect.objectContaining({ id: fresh, nickname: 'Na' })]);
    expect(progress.activeProfileId).toBe(fresh);
    expect(activeDoc.value!.profileId).toBe(fresh);
    expect(await detachProfile('khong-co')).toBeNull();
    // Hồ sơ khác không đang chơi: hồ sơ đang chơi giữ nguyên
    const other = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await updateProfile(other, { nickname: 'X' });
    await selectProfile(fresh!);
    await detachProfile(other);
    expect(progress.activeProfileId).toBe(fresh);
    await flushProgress();
  });

  it('báo người nghe khi xoá hồ sơ; bỏ nghe thì thôi', async () => {
    await open();
    const heard = vi.fn();
    const off = onProfileDeleted(heard);
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await deleteProfile(id);
    expect(heard).toHaveBeenCalledWith(id);
    off();
    await deleteProfile(await createProfile({ ageGroup: 'cay', avatar: 'cat' }));
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe('bảng tài khoản giữa các tab', () => {
  it('tab sau lưu không ghi đè trạng thái tài khoản tab trước vừa ghi; tab trước đọc được hàng chờ của tab sau', async () => {
    const device = fakeDevice();
    const a = await device.tab('a');
    const b = await device.tab('b');
    await initProgress(a);
    await persistAccount(async (db) => {
      await writeAccount(db, { userId: 'u1', emailMasked: null, lastSyncAt: null, syncError: null }, NOW);
      await addOutbox(db, 'p1', NOW);
    });
    disposeProgress();
    await initProgress(b);
    await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await flushProgress();
    expect(await device.read((db) => readAccount(db))).toMatchObject({ userId: 'u1' });
    expect(await device.read((db) => readOutbox(db))).toEqual(['p1']);
    expect(await readOutbox(accountDb()!)).toEqual(['p1']);
  });
});

describe('rương ngày sau đồng bộ (learning-loop việc 6.3)', () => {
  const DAY = dayKey(NOW);
  const [l1, l2] = regions.en[0]!.levels.map((l) => l.id);
  const task = (levelId: string) => ({ id: `level:${levelId}`, kind: 'level' as const, levelId });
  const mission = (done: string[]): Mission => ({ createdAt: NOW.toISOString(), tasks: [task(l1!), task(l2!)], done });
  const withMission = (doc: ReturnType<typeof serverDoc>, done: string[], claims?: object) => ({
    ...doc,
    missions: { [DAY]: mission(done) },
    ...(claims && { claims }),
  });

  it('mỗi máy làm một nửa nhiệm vụ: gộp xong thì nhận một rương; hồ sơ mới từ máy khác cũng nhận', async () => {
    await open();
    const mine = await createProfile({ ageGroup: 'cay', avatar: 'cat' });
    await receiveSyncedDocs([withMission(serverDoc(mine), [`level:${l1}`])]);
    expect(activeDoc.value!.claims).toBeUndefined();
    const before = hintCount(activeDoc.value!);
    await receiveSyncedDocs([
      withMission(serverDoc(mine), [`level:${l2}`]),
      withMission(serverDoc('from-other'), [`level:${l1}`, `level:${l2}`]),
    ]);
    expect(activeDoc.value!.claims).toEqual({ [`day:${DAY}`]: { at: NOW.toISOString(), hints: 1 } });
    expect(hintCount(activeDoc.value!)).toBe(before + 1);
    const other = docsForSync().find((d) => d.profileId === 'from-other')!;
    expect(Object.keys(other.claims!)).toEqual([`day:${DAY}`]);
  });

  it('nhiệm vụ tuần: mỗi máy nhận rương ngày của hai ngày, gộp đủ 4 ngày thì Chồi nhận một rương tuần (learning-loop 8.2)', async () => {
    await open();
    const mine = await createProfile({ ageGroup: 'choi', avatar: 'cat' });
    const day = { at: '2026-11-16T07:00:00.000Z', hints: 1 };
    await receiveSyncedDocs([{ ...serverDoc(mine), claims: { 'day:2026-11-16': day, 'day:2026-11-17': day } }]);
    expect(Object.keys(activeDoc.value!.claims!)).toEqual(['day:2026-11-16', 'day:2026-11-17']);
    await receiveSyncedDocs([{ ...serverDoc(mine), claims: { 'day:2026-11-18': day, 'day:2026-11-19': day } }]);
    const { 'week:2026-11-16': week, ...days } = activeDoc.value!.claims!;
    expect(week).toEqual({ at: NOW.toISOString(), hints: 3, decor: ['week-1'] });
    expect(Object.keys(days)).toHaveLength(4);
    expect(hintCount(activeDoc.value!)).toBe(hintCount({ ...activeDoc.value!, claims: days }) + 3);
  });

  it('hai máy cùng nhận rương khi chưa đồng bộ: gộp còn một (lần nhận sớm hơn), kho chỉ +1', async () => {
    await open();
    const mine = await createProfile({ ageGroup: 'choi', avatar: 'cat' });
    const both = [`level:${l1}`, `level:${l2}`];
    await receiveSyncedDocs([withMission(serverDoc(mine), both)]);
    const mineClaim = activeDoc.value!.claims![`day:${DAY}`]!;
    expect(mineClaim.at).toBe(NOW.toISOString());
    const before = hintCount(activeDoc.value!);
    const earlier = { at: '2026-11-20T07:00:00.000Z', hints: 1 };
    await receiveSyncedDocs([withMission(serverDoc(mine), both, { [`day:${DAY}`]: earlier })]);
    expect(activeDoc.value!.claims).toEqual({ [`day:${DAY}`]: earlier });
    expect(hintCount(activeDoc.value!)).toBe(before);
  });
});
