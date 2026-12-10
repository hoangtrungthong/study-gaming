import { computed, ref } from 'vue';
import { safeLocalStorage } from '../ads/storage';
import { apiFetch } from '../account/api';
import { account, onAuthChange } from '../account/session';
import { isNativeApp, isOnline } from '../platform';
import { now } from '../progress/clock';
import { accountDb, persistAccount } from '../progress/store';
import {
  EMPTY_ENTITLEMENT,
  readEntitlementRow,
  writeEntitlementRow,
  type GrantSource,
  type StoreToken,
  type StoredEntitlement,
} from './entitlementDb';

/** Quyền bỏ quảng cáo trên máy (design §4.1). `mvp-ads` chỉ đọc `entitlement.value.noAds`. */
export interface EntitlementState {
  noAds: boolean;
  sources: (GrantSource | 'store_local')[];
  userId: string | null;
  /** Android: có giao dịch Google Play trên máy (kể cả chưa đăng nhập). */
  storeOwned: boolean;
  checkedAt: string | null;
}

/** Khoá `localStorage` của chỗ nối tạm (mvp-ads): chỉ đọc một lần để chép sang SQLite rồi xoá. */
export const ENTITLEMENT_KEY = 'tomo.entitlement.v1';

/** Cờ `noAds` của chỗ nối tạm; thiếu, hỏng hoặc không đọc được thì chưa có quyền. */
export function readStoredEntitlement(storage: Pick<Storage, 'getItem'> | null): { noAds: boolean } {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(ENTITLEMENT_KEY) ?? 'null');
    return { noAds: (raw as { noAds?: unknown } | null)?.noAds === true };
  } catch {
    return { noAds: false };
  }
}

const stored = ref<StoredEntitlement>({ ...EMPTY_ENTITLEMENT });

/**
 * `noAds = quyền theo tài khoản đang đăng nhập || quyền theo tài khoản cửa hàng trên máy` (design §4.1). Quyền tài khoản
 * của người khác (đã đăng xuất / đổi tài khoản) không tính.
 */
export const entitlement = computed<EntitlementState>(() => {
  const { account: acc, storeOwned } = stored.value;
  const mine = acc && acc.userId === account.userId ? acc : null;
  const sources: EntitlementState['sources'] = [...(mine?.noAds ? mine.sources : [])];
  if (storeOwned) sources.push('store_local');
  return {
    noAds: (mine?.noAds ?? false) || storeOwned,
    sources,
    userId: account.userId,
    storeOwned,
    checkedAt: mine?.checkedAt ?? null,
  };
});

/** `obfuscatedAccountId` app truyền vào luồng mua Google Play (máy chủ cấp, app không tự băm). */
export const purchaseAccountId = computed(() => {
  const acc = stored.value.account;
  return acc && acc.userId === account.userId ? acc.purchaseAccountId : null;
});

function save(next: StoredEntitlement): Promise<boolean> {
  stored.value = next;
  return persistAccount((db) => writeEntitlementRow(db, next, now()));
}

/**
 * Nạp quyền đã lưu trong SQLite (chơi offline, Yêu cầu 8). Chưa có dòng mà chỗ nối tạm có cờ `noAds` thì chép sang (coi như
 * quyền lưu khi chưa đăng nhập) rồi xoá khoá cũ. Không bao giờ ném lỗi: lỗi đọc thì giữ trạng thái đang có.
 */
export async function loadEntitlement(): Promise<void> {
  const db = accountDb();
  try {
    const row = db ? await readEntitlementRow(db) : null;
    if (row) {
      stored.value = row;
      return;
    }
  } catch {
    return;
  }
  // Bản xem trước bản nháp dùng kho riêng: không chuyển (rồi xoá) cờ cũ của kho thật sang kho xem trước.
  const storage = __SHOW_DRAFTS__ ? null : safeLocalStorage();
  if (!readStoredEntitlement(storage).noAds) return;
  const legacy: StoredEntitlement = {
    ...EMPTY_ENTITLEMENT,
    account: { userId: null, noAds: true, sources: [], purchaseAccountId: null, checkedAt: null },
  };
  if (await save(legacy)) storage?.removeItem(ENTITLEMENT_KEY);
}

export interface ServerEntitlements {
  noAds: boolean;
  sources: { kind: GrantSource; grantedAt: string }[];
  purchaseAccountId: string | null;
  checkedAt: string;
}

/** Ghi quyền máy chủ vừa trả (làm mới, hoặc ngay sau khi mở khoá — Yêu cầu 8.6). */
export function applyServerEntitlement(e: ServerEntitlements, userId = account.userId): Promise<boolean> {
  return save({
    ...stored.value,
    account: {
      userId,
      noAds: e.noAds,
      sources: e.sources.map((s) => s.kind),
      purchaseAccountId: e.purchaseAccountId,
      checkedAt: e.checkedAt,
    },
  });
}

/**
 * Hỏi máy chủ quyền của tài khoản đang đăng nhập (Yêu cầu 8.2–8.4). Chưa đăng nhập / mất mạng / máy chủ lỗi → giữ nguyên
 * (không bao giờ tự tắt quyền vì không gọi được máy chủ). Máy chủ trả `noAds = false` → tắt quyền tài khoản.
 */
export async function refreshEntitlement(): Promise<void> {
  if (account.status !== 'signedIn' || !isOnline()) return;
  const userId = account.userId;
  const res = await apiFetch<ServerEntitlements>('/me/entitlements');
  if (res.ok && account.userId === userId) await applyServerEntitlement(res.data, userId);
}

/** Android: giao dịch Google Play đã được máy chủ xác minh — máy không quảng cáo theo tài khoản cửa hàng (Yêu cầu 8.5). */
export function setStoreOwned(token: StoreToken): Promise<boolean> {
  const have = stored.value.storeTokens.some((t) => t.purchaseToken === token.purchaseToken);
  const tokens = have ? stored.value.storeTokens : [...stored.value.storeTokens, token];
  return save({ ...stored.value, storeOwned: true, storeTokens: tokens });
}

/** Google Play báo tài khoản cửa hàng trên máy không còn sở hữu sản phẩm: bỏ quyền theo cửa hàng (Yêu cầu 4.10, 8.4). */
export function clearStoreOwned(): Promise<boolean> {
  return save({ ...stored.value, storeOwned: false, storeTokens: [] });
}

/** Bỏ một giao dịch đã bị huỷ / hoàn; hết giao dịch thì hết quyền theo cửa hàng. */
export function forgetStoreToken(purchaseToken: string): Promise<boolean> {
  const tokens = stored.value.storeTokens.filter((t) => t.purchaseToken !== purchaseToken);
  return save({ ...stored.value, storeTokens: tokens, storeOwned: stored.value.storeOwned && tokens.length > 0 });
}

/** Sau khi đăng nhập trên Android: gộp giao dịch trên máy vào tài khoản (Yêu cầu 4.8), tối đa 5 mỗi lượt. */
export async function claimStoreTokens(): Promise<void> {
  const tokens = stored.value.storeTokens.slice(0, 5);
  if (account.status !== 'signedIn' || tokens.length === 0) return;
  const res = await apiFetch('/billing/google/claim', { method: 'POST', body: { purchases: tokens } });
  if (res.ok) await refreshEntitlement();
}

let stop: (() => void) | null = null;

/**
 * Khởi động quyền (App gọi khi mở): nạp từ SQLite, nghe đăng nhập / đăng xuất (đăng xuất bỏ quyền nguồn tài khoản, giữ quyền
 * cửa hàng — Yêu cầu 8.5) và có mạng lại, rồi làm mới từ máy chủ. Bản cửa hàng trong app thì nối Google Play.
 */
export async function initEntitlement(startStore: () => Promise<void> = startPlayStoreIfApp): Promise<void> {
  stopEntitlement();
  await loadEntitlement();
  const offAuth = onAuthChange((event) => {
    if (event.type === 'signedOut') {
      if (stored.value.account) void save({ ...stored.value, account: null });
      return;
    }
    void refreshEntitlement().then(claimStoreTokens);
  });
  const onOnline = () => void refreshEntitlement();
  window.addEventListener('online', onOnline);
  stop = () => {
    offAuth();
    window.removeEventListener('online', onOnline);
  };
  void refreshEntitlement();
  try {
    await startStore();
  } catch (error) {
    console.warn('[billing] Không nối được Google Play.', error);
  }
}

/** Gỡ các lần nghe của `initEntitlement` (test; hoặc trước khi mở lại). */
export function stopEntitlement(): void {
  stop?.();
  stop = null;
}

/** Test: về trạng thái trống. */
export function resetEntitlement(): void {
  stopEntitlement();
  stored.value = { ...EMPTY_ENTITLEMENT };
}

async function startPlayStoreIfApp(): Promise<void> {
  // Hằng thay lúc build: bản web không chứa mã Google Play (design §4.3)
  if (__STORE_BUILD__ && isNativeApp()) await (await import('./playStore')).startPlayStore();
}
