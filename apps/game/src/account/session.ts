import { reactive, ref } from 'vue';
import {
  accountDb,
  deleteProfile,
  forgetDeletedProfiles,
  onProfileDeleted,
  persistAccount,
  progress,
} from '../progress/store';
import { now } from '../progress/clock';
import { apiFetch, onSessionExpired, type ApiResult } from './api';
import { isNativeApp, isOnline } from '../platform';
import {
  EMPTY_ACCOUNT,
  addOutbox,
  clearOutbox,
  readAccount,
  writeAccount,
  type AccountRow,
  type SyncError,
} from './state';
import { scheduleSync, startAutoSync, syncNow } from './sync';
import { tokenStore } from './tokenStore';

/** Ô đồng ý của người lớn (CC-12). */
export interface Consent {
  version: string;
  adult: true;
}

/** Trạng thái tài khoản cho giao diện (design §10.1). */
export const account = reactive({
  status: 'guest' as 'guest' | 'signedIn',
  userId: null as string | null,
  emailMasked: null as string | null,
  lastSyncAt: null as string | null,
  syncError: null as SyncError | null,
  syncing: false,
  /** Hồ sơ trên máy này đã bị xoá ở máy khác, chờ người lớn chọn xoá hay giữ (CC-13). */
  deletedElsewhere: [] as string[],
  /** Phiên bản chính sách máy chủ đòi khi trả 409 `consent_required`. */
  consentVersion: null as string | null,
});

export type AuthEvent = { type: 'signedIn'; userId: string; isNewUser: boolean } | { type: 'signedOut' };

export type AuthOutcome =
  { ok: true; isNewUser: boolean } | { ok: false; code: string; attemptsLeft?: number; retryAfterSeconds?: number };

export type EmailStart =
  | { ok: true; challengeId: string; resendAfterSeconds: number }
  | { ok: false; code: string; retryAfterSeconds?: number };

/** Lý do mở màn Tài khoản (nút "Đăng nhập để giữ tiến độ", lời mời mua của mvp-purchases…). */
export type AccountReason = 'settings' | 'keep-progress' | 'purchase';

/** Yêu cầu mở màn Tài khoản; `App.vue` mở màn rồi quay lại màn gọi khi xong. */
export const accountRequest = ref<{ reason: AccountReason } | null>(null);

/** Mở màn Tài khoản từ bất kỳ đâu (Yêu cầu 12.7). */
export function openAccount(options: { reason: AccountReason }): void {
  accountRequest.value = { reason: options.reason };
}

/** `a***@gmail.com` (Yêu cầu 12.1): email đầy đủ không lưu trên máy. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  return at <= 0 ? '***' : `${email[0]}***${email.slice(at)}`;
}

const listeners = new Set<(event: AuthEvent) => void>();

/** Nghe đăng nhập / đăng xuất (mvp-purchases làm mới quyền, gửi `purchaseToken`). Trả hàm bỏ nghe. */
export function onAuthChange(listener: (event: AuthEvent) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(event: AuthEvent): void {
  for (const listener of listeners) listener(event);
}

function rowOf(): AccountRow {
  return {
    userId: account.userId,
    emailMasked: account.emailMasked,
    lastSyncAt: account.lastSyncAt,
    syncError: account.syncError,
  };
}

/** Ghi trạng thái tài khoản hiện tại xuống SQLite (cùng một lần lưu của kho tiến độ). */
export function saveAccount(
  extra?: (db: NonNullable<ReturnType<typeof accountDb>>) => Promise<void>,
): Promise<boolean> {
  const row = rowOf();
  return persistAccount(async (db) => {
    await writeAccount(db, row, now());
    await extra?.(db);
  });
}

const client = () => (isNativeApp() ? 'android' : 'web');

interface SignInData {
  user: { id: string; email: string };
  isNewUser: boolean;
  token?: string;
}

async function finishSignIn(res: ApiResult<SignInData>): Promise<AuthOutcome> {
  if (!res.ok) {
    if (res.kind === 'offline') return { ok: false, code: 'offline' };
    if (res.code === 'consent_required' && typeof res.body.consentVersion === 'string') {
      account.consentVersion = res.body.consentVersion;
    }
    const { attemptsLeft, retryAfterSeconds } = res.body as { attemptsLeft?: number; retryAfterSeconds?: number };
    return { ok: false, code: res.code, attemptsLeft, retryAfterSeconds };
  }
  const { user, isNewUser, token } = res.data;
  if (token) await tokenStore().set(token);
  Object.assign(account, {
    status: 'signedIn',
    userId: user.id,
    emailMasked: maskEmail(user.email),
    syncError: null,
  });
  await saveAccount();
  emit({ type: 'signedIn', userId: user.id, isNewUser });
  await forgetDeletedProfiles();
  // Gộp tiến độ khách: lần đồng bộ đầu gửi mọi hồ sơ trên máy (Yêu cầu 8.1)
  await syncNow();
  return { ok: true, isNewUser };
}

export async function signInWithGoogle(idToken: string, consent?: Consent): Promise<AuthOutcome> {
  return finishSignIn(
    await apiFetch<SignInData>('/auth/google', { method: 'POST', body: { idToken, client: client(), consent } }),
  );
}

export async function startEmail(email: string): Promise<EmailStart> {
  const res = await apiFetch<{ challengeId: string; resendAfterSeconds: number }>('/auth/email/start', {
    method: 'POST',
    body: { email },
  });
  if (res.ok) return { ok: true, challengeId: res.data.challengeId, resendAfterSeconds: res.data.resendAfterSeconds };
  if (res.kind === 'offline') return { ok: false, code: 'offline' };
  return { ok: false, code: res.code, retryAfterSeconds: res.body.retryAfterSeconds as number | undefined };
}

export async function verifyEmail(
  email: string,
  challengeId: string,
  code: string,
  consent?: Consent,
): Promise<AuthOutcome> {
  return finishSignIn(
    await apiFetch<SignInData>('/auth/email/verify', {
      method: 'POST',
      body: { email, challengeId, code, client: client(), consent },
    }),
  );
}

/** Về khách trên máy: bỏ mã phiên, trạng thái tài khoản, hàng chờ xoá; hồ sơ trên máy giữ nguyên (CC-15). */
async function becomeGuest(): Promise<void> {
  await tokenStore().clear();
  Object.assign(account, { ...EMPTY_ACCOUNT, status: 'guest', deletedElsewhere: [] });
  await saveAccount(clearOutbox);
  emit({ type: 'signedOut' });
}

/** Đăng xuất (design §10.5): báo máy chủ (mất mạng vẫn tiếp tục), rồi về khách. */
export async function signOut(): Promise<void> {
  await apiFetch('/auth/logout', { method: 'POST' });
  await becomeGuest();
}

/** Xoá tài khoản (CC-16). Phiên cũ hơn 15 phút: `reauth_required` (đăng nhập lại rồi xoá). */
export async function deleteAccount(): Promise<{ ok: true } | { ok: false; code: string }> {
  const res = await apiFetch('/me', { method: 'DELETE', body: { confirm: 'XOÁ' } });
  if (!res.ok) return { ok: false, code: res.kind === 'offline' ? 'offline' : res.code };
  await becomeGuest();
  return { ok: true };
}

/** "Xoá dữ liệu trên máy này" (CC-15): xoá mọi hồ sơ trên máy; chỉ dùng khi đã đăng xuất (không gửi yêu cầu xoá lên máy chủ). */
export async function clearLocalProfiles(): Promise<void> {
  for (const { id } of [...progress.profiles]) await deleteProfile(id);
}

/** Máy chủ trả 401: giữ dữ liệu, về khách, báo "Đăng nhập lại để đồng bộ" một lần (Yêu cầu 12.5). */
async function expire(): Promise<void> {
  if (account.status !== 'signedIn') return;
  await tokenStore().clear();
  Object.assign(account, { status: 'guest', userId: null, syncError: 'reauth' });
  await saveAccount();
  emit({ type: 'signedOut' });
}

let stop: (() => void) | null = null;

/**
 * Mở tài khoản khi mở app (design §10.3): đọc `account_state` (hiện "đã đăng nhập" ngay, offline được), gắn các lần tự đồng
 * bộ (CC-14), rồi khi có mạng hỏi `GET /api/me` để xác nhận và đồng bộ.
 */
export async function initAccount(): Promise<void> {
  stopAccount();
  const db = accountDb();
  if (!db) return;
  const row = await readAccount(db);
  Object.assign(account, { ...row, status: row.userId ? 'signedIn' : 'guest', deletedElsewhere: [], syncing: false });
  const offExpired = onSessionExpired(() => void expire());
  const offDeleted = onProfileDeleted(async (profileId) => {
    if (account.status !== 'signedIn') return;
    await persistAccount((d) => addOutbox(d, profileId, now()));
    void syncNow();
  });
  const offAuto = startAutoSync();
  stop = () => {
    offExpired();
    offDeleted();
    offAuto();
  };
  if (account.status === 'signedIn' && isOnline()) {
    const me = await apiFetch('/me');
    if (me.ok) await syncNow();
  }
}

/** Gỡ các lần nghe của `initAccount` (test; hoặc trước khi mở lại). */
export function stopAccount(): void {
  stop?.();
  stop = null;
}

/** Xong một màn: hẹn đồng bộ (gom nhiều màn thành một lần, CC-14). */
export function levelDone(): void {
  if (account.status === 'signedIn') scheduleSync();
}
