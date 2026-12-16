import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { emptyProgress } from '@study/content';
import { memoryDb } from '../test/progress';
import { setClock } from '../progress/clock';
import { accountDb, createProfile, deleteProfile, disposeProgress, initProgress, progress } from '../progress/store';
import { addOutbox, readAccount, readOutbox, writeAccount } from './state';
import {
  account,
  accountRequest,
  clearLocalProfiles,
  deleteAccount,
  initAccount,
  levelDone,
  maskEmail,
  onAuthChange,
  openAccount,
  saveAccount,
  signInWithGoogle,
  signOut,
  startEmail,
  stopAccount,
  verifyEmail,
  type AuthEvent,
} from './session';
import { SYNC_DELAY_MS, resetSync, resolveDeletedElsewhere, startAutoSync, syncNow } from './sync';
import { useTokenStore, type TokenStore } from './tokenStore';

const NOW = new Date('2026-11-20T08:00:00Z');
const USER = { id: 'u1', email: 'an@gmail.com' };

type Reply = { status: number; body?: unknown } | 'offline';
type Route = (body: Record<string, unknown> | null, init: RequestInit) => Reply;

/** Máy chủ giả: `METHOD /đường-dẫn` → trả lời; ghi lại mọi yêu cầu. */
function server(routes: Record<string, Route>) {
  const calls: { key: string; body: Record<string, unknown> | null; init: RequestInit }[] = [];
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    const key = `${init.method} ${url.replace(/^.*\/api/, '')}`;
    const body = typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    calls.push({ key, body, init });
    const route = routes[key];
    const reply: Reply = route ? route(body, init) : { status: 404, body: { code: 'not_found' } };
    if (reply === 'offline') throw new TypeError('Failed to fetch');
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), { status: reply.status });
  });
  vi.stubGlobal('fetch', fetch);
  return { calls, keys: () => calls.map((c) => c.key) };
}

const ok =
  (body: unknown = {}): Route =>
  () => ({ status: 200, body });
const synced =
  (extra: Record<string, unknown> = {}): Route =>
  () => ({
    status: 200,
    body: { schema: 1, docs: [], ...extra },
  });
const signedIn =
  (extra: Record<string, unknown> = {}): Route =>
  () => ({
    status: 200,
    body: { user: USER, isNewUser: true, ...extra },
  });

async function openStore() {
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

const online = (on: boolean) => Object.defineProperty(navigator, 'onLine', { value: on, configurable: true });
const native = (on: boolean) => vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(on);

function memoryTokens(): TokenStore & { value: string | null } {
  const store = {
    value: null as string | null,
    get: async () => store.value,
    set: async (token: string) => {
      store.value = token;
    },
    clear: async () => {
      store.value = null;
    },
  };
  return store;
}

/** Đã đăng nhập sẵn (dòng `account_state` có user) rồi mở tài khoản. */
async function savedSignIn() {
  await saveAccountRow('u1');
  await initAccount();
}

async function saveAccountRow(userId: string | null) {
  await writeAccount(accountDb()!, { userId, emailMasked: 'a***@gmail.com', lastSyncAt: null, syncError: null }, NOW);
}

const events: AuthEvent[] = [];
let offEvents: () => void;

beforeEach(async () => {
  setClock(() => NOW);
  online(true);
  events.length = 0;
  offEvents = onAuthChange((e) => events.push(e));
  await openStore();
});

afterEach(() => {
  offEvents();
  stopAccount();
  resetSync();
  disposeProgress();
  setClock(null);
  native(false);
  online(true);
  useTokenStore(null);
  accountRequest.value = null;
  Object.assign(account, {
    status: 'guest',
    userId: null,
    emailMasked: null,
    lastSyncAt: null,
    syncError: null,
    syncing: false,
    deletedElsewhere: [],
    consentVersion: null,
  });
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('tiện ích', () => {
  it('che email; mở màn Tài khoản với lý do', () => {
    expect(maskEmail('an@gmail.com')).toBe('a***@gmail.com');
    expect(maskEmail('@x')).toBe('***');
    expect(maskEmail('khong-co')).toBe('***');
    openAccount({ reason: 'keep-progress' });
    expect(accountRequest.value).toEqual({ reason: 'keep-progress' });
  });

  it('chưa mở kho: initAccount không làm gì, ghi tài khoản trả false', async () => {
    disposeProgress();
    await initAccount();
    expect(account.status).toBe('guest');
    expect(await saveAccount()).toBe(false);
  });
});

describe('đăng nhập', () => {
  it('Google trên web: đăng nhập, lưu SQLite, báo sự kiện, gửi mọi hồ sơ trên máy để gộp', async () => {
    const profileId = await createProfile({ ageGroup: 'choi', avatar: 'cat', nickname: 'Bin' });
    const api = server({ 'POST /auth/google': signedIn(), 'POST /sync/progress': synced() });
    expect(await signInWithGoogle('id-token', { version: '2026-11', adult: true })).toEqual({
      ok: true,
      isNewUser: true,
    });
    expect(api.calls[0]!.body).toEqual({
      idToken: 'id-token',
      client: 'web',
      consent: { version: '2026-11', adult: true },
    });
    expect(api.calls[0]!.init.credentials).toBe('same-origin');
    expect(account).toMatchObject({ status: 'signedIn', userId: 'u1', emailMasked: 'a***@gmail.com' });
    expect(events).toEqual([{ type: 'signedIn', userId: 'u1', isNewUser: true }]);
    const sync = api.calls[1]!;
    expect(sync.key).toBe('POST /sync/progress');
    expect((sync.body!.docs as { profileId: string }[]).map((d) => d.profileId)).toEqual([profileId]);
    expect(JSON.stringify(sync.body)).not.toContain('Bin');
    const row = await readAccount(accountDb()!);
    expect(row).toMatchObject({ userId: 'u1', emailMasked: 'a***@gmail.com', lastSyncAt: NOW.toISOString() });
    expect(JSON.stringify(row)).not.toContain('an@gmail.com');
  });

  it('app: client android, mã phiên vào kho bảo mật, gửi Bearer', async () => {
    native(true);
    const tokens = memoryTokens();
    useTokenStore(tokens);
    const api = server({ 'POST /auth/google': signedIn({ token: 'sess' }), 'POST /sync/progress': synced() });
    await signInWithGoogle('id-token');
    expect(api.calls[0]!.body).toMatchObject({ client: 'android' });
    expect(tokens.value).toBe('sess');
    expect(api.calls[1]!.init.headers).toMatchObject({ Authorization: 'Bearer sess' });
    expect(api.calls[1]!.init.credentials).toBe('omit');
  });

  it('lỗi: mất mạng, cần đồng ý (nhớ phiên bản chính sách), quá số lần', async () => {
    server({ 'POST /auth/google': () => 'offline' });
    expect(await signInWithGoogle('t')).toEqual({ ok: false, code: 'offline' });
    server({
      'POST /auth/google': () => ({ status: 409, body: { code: 'consent_required', consentVersion: '2026-11' } }),
    });
    expect(await signInWithGoogle('t')).toMatchObject({ ok: false, code: 'consent_required' });
    expect(account.consentVersion).toBe('2026-11');
    server({ 'POST /auth/google': () => ({ status: 409, body: { code: 'consent_required' } }) });
    account.consentVersion = null;
    await signInWithGoogle('t');
    expect(account.consentVersion).toBeNull();
    server({
      'POST /auth/email/verify': () => ({ status: 400, body: { code: 'otp_invalid', attemptsLeft: 2 } }),
    });
    expect(await verifyEmail('an@gmail.com', 'c1', '000000')).toEqual({
      ok: false,
      code: 'otp_invalid',
      attemptsLeft: 2,
      retryAfterSeconds: undefined,
    });
    expect(account.status).toBe('guest');
    expect(events).toEqual([]);
  });

  it('email: gửi mã (được / mất mạng / 429) rồi nhập mã', async () => {
    const api = server({
      'POST /auth/email/start': ok({ challengeId: 'c1', resendAfterSeconds: 60 }),
      'POST /auth/email/verify': signedIn({ isNewUser: false }),
      'POST /sync/progress': synced(),
    });
    expect(await startEmail('an@gmail.com')).toEqual({ ok: true, challengeId: 'c1', resendAfterSeconds: 60 });
    expect(await verifyEmail('an@gmail.com', 'c1', '123456')).toEqual({ ok: true, isNewUser: false });
    expect(api.calls[1]!.body).toEqual({ email: 'an@gmail.com', challengeId: 'c1', code: '123456', client: 'web' });
    server({ 'POST /auth/email/start': () => 'offline' });
    expect(await startEmail('an@gmail.com')).toEqual({ ok: false, code: 'offline' });
    server({
      'POST /auth/email/start': () => ({ status: 429, body: { code: 'rate_limited', retryAfterSeconds: 30 } }),
    });
    expect(await startEmail('an@gmail.com')).toEqual({ ok: false, code: 'rate_limited', retryAfterSeconds: 30 });
  });
});

describe('đăng xuất, xoá', () => {
  it('xoá dữ liệu trên máy rồi đăng nhập lại cùng tài khoản: hồ sơ trên máy chủ về lại máy', async () => {
    const id = await createProfile({ ageGroup: 'cay', avatar: 'cat', nickname: 'A' });
    const doc = emptyProgress({ profileId: id, deviceId: 'x', now: NOW, ageGroup: 'cay', avatar: 'cat', settings: {} });
    server({ 'GET /me': ok(), 'POST /sync/progress': synced(), 'POST /auth/logout': () => ({ status: 204 }) });
    await savedSignIn();
    await signOut();
    await clearLocalProfiles();
    expect(progress.profiles).toEqual([]);
    server({ 'POST /auth/google': signedIn({ isNewUser: false }), 'POST /sync/progress': synced({ docs: [doc] }) });
    await signInWithGoogle('t');
    expect(progress.profiles.map((p) => p.id)).toEqual([id]);
  });

  it('đăng xuất: báo máy chủ (mất mạng vẫn xong), về khách, giữ hồ sơ, bỏ hàng chờ xoá, xoá mã phiên', async () => {
    const tokens = memoryTokens();
    tokens.value = 'sess';
    useTokenStore(tokens);
    await createProfile({ ageGroup: 'choi', avatar: 'cat', nickname: 'Bin' });
    server({ 'GET /me': ok(), 'POST /sync/progress': synced() });
    await savedSignIn();
    await addOutbox(accountDb()!, 'gone', NOW);
    const api = server({ 'POST /auth/logout': () => 'offline' });
    await signOut();
    expect(api.keys()).toEqual(['POST /auth/logout']);
    expect(account).toMatchObject({ status: 'guest', userId: null, emailMasked: null });
    expect(events.at(-1)).toEqual({ type: 'signedOut' });
    expect(progress.profiles).toHaveLength(1);
    expect(await readOutbox(accountDb()!)).toEqual([]);
    expect((await readAccount(accountDb()!)).userId).toBeNull();
    expect(tokens.value).toBeNull();
  });

  it('xoá tài khoản: được → về khách; cần đăng nhập lại; mất mạng', async () => {
    server({ 'GET /me': ok(), 'POST /sync/progress': synced() });
    await savedSignIn();
    server({ 'DELETE /me': () => ({ status: 403, body: { code: 'reauth_required' } }) });
    expect(await deleteAccount()).toEqual({ ok: false, code: 'reauth_required' });
    expect(account.status).toBe('signedIn');
    server({ 'DELETE /me': () => 'offline' });
    expect(await deleteAccount()).toEqual({ ok: false, code: 'offline' });
    const api = server({ 'DELETE /me': () => ({ status: 204 }) });
    expect(await deleteAccount()).toEqual({ ok: true });
    expect(api.calls[0]!.body).toEqual({ confirm: 'XOÁ' });
    expect(account.status).toBe('guest');
  });

  it('xoá dữ liệu trên máy: xoá mọi hồ sơ, không gửi gì', async () => {
    const api = server({});
    await createProfile({ ageGroup: 'choi', avatar: 'cat', nickname: 'A' });
    await createProfile({ ageGroup: 'cay', avatar: 'dog', nickname: 'B' });
    await clearLocalProfiles();
    expect(progress.profiles).toEqual([]);
    expect(api.calls).toEqual([]);
  });
});

describe('mở app', () => {
  it('đã đăng nhập + có mạng: hiện ngay từ SQLite, hỏi /me rồi đồng bộ', async () => {
    const api = server({ 'GET /me': ok(), 'POST /sync/progress': synced() });
    await savedSignIn();
    expect(account).toMatchObject({ status: 'signedIn', userId: 'u1', emailMasked: 'a***@gmail.com' });
    expect(api.keys()).toEqual(['GET /me', 'POST /sync/progress']);
  });

  it('/me lỗi: không đồng bộ; mất mạng: không gọi gì', async () => {
    let api = server({ 'GET /me': () => ({ status: 500 }) });
    await savedSignIn();
    expect(api.keys()).toEqual(['GET /me']);
    online(false);
    api = server({});
    await initAccount();
    expect(account.status).toBe('signedIn');
    expect(api.calls).toEqual([]);
    await syncNow();
    expect(api.calls).toEqual([]);
  });

  it('khách: không gọi máy chủ, không hẹn đồng bộ', async () => {
    vi.useFakeTimers();
    const api = server({});
    await initAccount();
    levelDone();
    await vi.advanceTimersByTimeAsync(SYNC_DELAY_MS);
    expect(account.status).toBe('guest');
    expect(api.calls).toEqual([]);
  });

  it('máy chủ trả 401: về khách, giữ dữ liệu, báo đăng nhập lại; lần 401 sau không báo thêm', async () => {
    const tokens = memoryTokens();
    tokens.value = 'sess';
    useTokenStore(tokens);
    server({ 'GET /me': () => ({ status: 401, body: { code: 'unauthorized' } }) });
    await savedSignIn();
    await vi.waitFor(() => expect(account.status).toBe('guest'));
    await vi.waitFor(async () => expect((await readAccount(accountDb()!)).syncError).toBe('reauth'));
    expect(account).toMatchObject({ userId: null, syncError: 'reauth', emailMasked: 'a***@gmail.com' });
    expect(tokens.value).toBeNull();
    await vi.waitFor(() => expect(events).toEqual([{ type: 'signedOut' }]));
    server({ 'GET /me': () => ({ status: 401, body: {} }) });
    await initAccount();
    expect(events).toHaveLength(1);
  });

  it('xoá hồ sơ khi đã đăng nhập: vào hàng chờ rồi gửi DELETE; khách thì không', async () => {
    const id = await createProfile({ ageGroup: 'choi', avatar: 'cat', nickname: 'A' });
    const guest = await createProfile({ ageGroup: 'choi', avatar: 'cat', nickname: 'B' });
    const api = server({
      'GET /me': ok(),
      'POST /sync/progress': synced(),
      [`DELETE /sync/profiles/${id}`]: () => ({ status: 204 }),
    });
    await savedSignIn();
    await deleteProfile(id);
    await vi.waitFor(() => expect(api.keys()).toContain(`DELETE /sync/profiles/${id}`));
    await vi.waitFor(async () => expect(await readOutbox(accountDb()!)).toEqual([]));
    account.status = 'guest';
    await deleteProfile(guest);
    expect(await readOutbox(accountDb()!)).toEqual([]);
    expect(api.keys()).not.toContain(`DELETE /sync/profiles/${guest}`);
  });
});

describe('đồng bộ', () => {
  async function signedInQuiet() {
    server({ 'GET /me': () => ({ status: 500 }) });
    await savedSignIn();
  }

  it('bản xem trước bản nháp: không gửi gì lên tài khoản (tiến độ chơi thử không lẫn vào tiến độ thật)', async () => {
    await signedInQuiet();
    const api = server({ 'POST /sync/progress': synced() });
    (globalThis as { __SHOW_DRAFTS__?: boolean }).__SHOW_DRAFTS__ = true;
    try {
      await syncNow();
    } finally {
      (globalThis as { __SHOW_DRAFTS__?: boolean }).__SHOW_DRAFTS__ = false;
    }
    expect(api.calls).toEqual([]);
    await syncNow();
    expect(api.keys()).toEqual(['POST /sync/progress']);
  });

  it('xong màn: gom thành một lần sau 30 giây', async () => {
    await signedInQuiet();
    vi.useFakeTimers();
    const api = server({ 'POST /sync/progress': synced() });
    levelDone();
    levelDone();
    await vi.advanceTimersByTimeAsync(SYNC_DELAY_MS - 1);
    expect(api.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(api.keys()).toEqual(['POST /sync/progress']);
  });

  it('hàng chờ xoá: mất mạng / 429 / 403 / 401 / 5xx thì dừng, giữ hàng chờ; 400 thì bỏ khỏi hàng chờ', async () => {
    await signedInQuiet();
    await addOutbox(accountDb()!, 'p1', NOW);
    for (const reply of ['offline', { status: 503 }, { status: 429 }, { status: 403 }, { status: 401 }] as const) {
      Object.assign(account, { status: 'signedIn', userId: 'u1' });
      const api = server({ 'DELETE /sync/profiles/p1': () => reply });
      await syncNow();
      expect(api.keys()).toEqual(['DELETE /sync/profiles/p1']);
      expect(await readOutbox(accountDb()!)).toEqual(['p1']);
    }
    await vi.waitFor(() => expect(account.status).toBe('guest'));
    Object.assign(account, { status: 'signedIn', userId: 'u1' });
    const api = server({ 'DELETE /sync/profiles/p1': () => ({ status: 400 }), 'POST /sync/progress': synced() });
    await syncNow();
    expect(api.keys()).toEqual(['DELETE /sync/profiles/p1', 'POST /sync/progress']);
    expect(await readOutbox(accountDb()!)).toEqual([]);
  });

  it('nhận gói: ghi hồ sơ máy khác, báo hồ sơ bị xoá ở máy khác, gói mới hơn bản game → lỗi newer', async () => {
    await signedInQuiet();
    const here = await createProfile({ ageGroup: 'choi', avatar: 'cat', nickname: 'A' });
    const other = emptyProgress({
      profileId: 'remote',
      deviceId: 'x',
      now: NOW,
      ageGroup: 'cay',
      avatar: 'tomo',
      settings: {},
    });
    server({
      'POST /sync/progress': synced({ docs: [other, { schema: 99 }], deletedProfileIds: [here, 'not-here'] }),
    });
    await syncNow();
    expect(progress.profiles.map((p) => p.id)).toContain('remote');
    expect(account.deletedElsewhere).toEqual([here]);
    expect(account.syncError).toBe('newer');
    expect(account.syncing).toBe(false);
    server({ 'POST /sync/progress': synced() });
    await syncNow();
    expect(account.syncError).toBeNull();
    expect(account.deletedElsewhere).toEqual([]);
  });

  it('quá lớn (413): báo lỗi too_large; lỗi khác / đăng xuất giữa chừng: không ghi kết quả', async () => {
    await signedInQuiet();
    server({ 'POST /sync/progress': () => ({ status: 413, body: { code: 'doc_too_large' } }) });
    await syncNow();
    expect(account.lastSyncAt).toBeNull();
    // Hồ sơ quá lớn: báo lỗi, lưu lại; lỗi khác (500) không đổi lỗi đã báo
    expect(account.syncError).toBe('too_large');
    expect((await readAccount(accountDb()!)).syncError).toBe('too_large');
    server({ 'POST /sync/progress': () => ({ status: 500 }) });
    await syncNow();
    expect(account.syncError).toBe('too_large');
    server({
      'POST /sync/progress': () => {
        account.status = 'guest';
        return { status: 200, body: { schema: 1, docs: [] } };
      },
    });
    await syncNow();
    expect(account.lastSyncAt).toBeNull();
  });

  it('mỗi lúc một lượt: gọi khi đang chạy thì chạy thêm đúng một lượt sau', async () => {
    await signedInQuiet();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let n = 0;
    const fetch = vi.fn(async () => {
      n++;
      if (n === 1) await gate;
      return new Response(JSON.stringify({ schema: 1, docs: [] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetch);
    const first = syncNow();
    const second = syncNow();
    void syncNow({ keepalive: true });
    expect(second).toBe(first);
    release();
    await first;
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    const [, init] = fetch.mock.calls[1] as unknown as [string, RequestInit];
    expect(init.keepalive).toBe(true);
  });

  it('tự đồng bộ khi có mạng lại và khi chuyển nền (keepalive); gỡ thì thôi', async () => {
    await signedInQuiet();
    stopAccount();
    const api = server({ 'POST /sync/progress': synced() });
    const off = startAutoSync();
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(api.calls).toHaveLength(1));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(api.calls).toHaveLength(2));
    expect(api.calls[1]!.init.keepalive).toBe(true);
    off();
    window.dispatchEvent(new Event('online'));
    await Promise.resolve();
    expect(api.calls).toHaveLength(2);
    Reflect.deleteProperty(document, 'visibilityState');
  });

  it('hồ sơ bị xoá ở máy khác: người lớn chọn xoá hoặc giữ thành hồ sơ chỉ trên máy', async () => {
    const a = await createProfile({ ageGroup: 'choi', avatar: 'cat', nickname: 'A' });
    const b = await createProfile({ ageGroup: 'choi', avatar: 'cat', nickname: 'B' });
    account.deletedElsewhere = [a, b];
    await resolveDeletedElsewhere(a, 'delete');
    await resolveDeletedElsewhere(b, 'keep');
    expect(account.deletedElsewhere).toEqual([]);
    const ids = progress.profiles.map((p) => p.id);
    expect(ids).not.toContain(a);
    expect(ids).not.toContain(b);
    expect(progress.profiles.map((p) => p.nickname)).toEqual(['B']);
  });
});
