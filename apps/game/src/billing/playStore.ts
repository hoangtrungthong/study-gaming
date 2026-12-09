import { reactive } from 'vue';
import { apiFetch } from '../account/api';
import { account } from '../account/session';
import { clearStoreOwned, forgetStoreToken, purchaseAccountId, refreshEntitlement, setStoreOwned } from './entitlement';

/** Mã sản phẩm "bỏ quảng cáo" một lần, không tiêu hao (Yêu cầu 4.1); trùng `GOOGLE_PLAY_PRODUCT_ID` của máy chủ. */
export const PLAY_PRODUCT_ID = import.meta.env.VITE_PLAY_PRODUCT_ID || 'no_ads';

// Phần dùng của `capacitor-plugin-cdv-purchase` (CC-12), khai riêng để test thay bằng bản giả.
export interface PlayTransaction {
  products: { id: string }[];
  purchaseId?: string;
  parentReceipt?: { purchaseToken?: string };
  finish(): Promise<void>;
}
export interface PlayProduct {
  id: string;
  owned: boolean;
  pricing?: { price: string };
  getOffer(): { order(data?: { applicationUsername?: string }): Promise<unknown> } | undefined;
}
export interface PlayChain {
  productUpdated(cb: (p: PlayProduct) => void): PlayChain;
  approved(cb: (t: PlayTransaction) => void): PlayChain;
  pending(cb: (t: PlayTransaction) => void): PlayChain;
}
export interface PlayStoreApi {
  register(products: { id: string; type: string; platform: string }[]): void;
  when(): PlayChain;
  initialize(platforms: string[]): Promise<unknown>;
  get(id: string): PlayProduct | undefined;
  restorePurchases(): Promise<unknown>;
  obfuscator?: unknown;
  applicationUsername?: () => string | undefined;
}
export interface PlayPlugin {
  store: PlayStoreApi;
  ProductType: { NON_CONSUMABLE: string };
  Platform: { GOOGLE_PLAY: string };
}

/** Trạng thái cho `GooglePlayPurchase.vue`. */
export const play = reactive({
  ready: false,
  /** Giá do Google Play trả về (Yêu cầu 4.2), không viết cứng. */
  price: null as string | null,
  pending: false,
  busy: false,
  /** Giao dịch đã gắn tài khoản khác (CC-15): email đã che, `''` khi không rõ; `null` khi không phải. */
  ownedByOther: null as string | null,
  error: false,
});

let plugin: PlayPlugin | null = null;

/* v8 ignore next 3 -- nạp plugin gốc chỉ chạy trong app Android; luồng mua có unit test với plugin giả, thử thật ở 12.4 */
async function loadPlugin(): Promise<PlayPlugin> {
  return (await import('capacitor-plugin-cdv-purchase')) as unknown as PlayPlugin;
}

const tokenOf = (t: PlayTransaction) => t.parentReceipt?.purchaseToken ?? t.purchaseId ?? '';

type VerifyBody = { status: 'granted' | 'owned_by_other' | 'pending'; maskedEmail?: string | null };

/**
 * Giao dịch đã duyệt ở máy: gửi máy chủ xác minh trước (Yêu cầu 4.4), máy chủ trả thành công mới `finish()`. Mất mạng / máy
 * chủ lỗi thì để nguyên, plugin trả lại giao dịch chưa xong ở lần mở sau (Yêu cầu 4.6).
 */
async function onApproved(t: PlayTransaction): Promise<void> {
  const purchaseToken = tokenOf(t);
  const productId = t.products[0]?.id;
  if (!purchaseToken || productId !== PLAY_PRODUCT_ID) return;
  const res = await apiFetch<VerifyBody>('/billing/google/verify', {
    method: 'POST',
    body: { productId, purchaseToken },
  });
  if (!res.ok) {
    if (res.kind === 'http' && res.status < 500 && res.status !== 429) play.error = true;
    // Google báo đã huỷ / hoàn: bỏ giao dịch này khỏi quyền trên máy (Yêu cầu 4.10)
    if (res.kind === 'http' && res.code === 'not_purchased') await forgetStoreToken(purchaseToken);
    return;
  }
  if (res.data.status === 'pending') {
    play.pending = true;
    return;
  }
  play.pending = false;
  play.error = false;
  play.ownedByOther = res.data.status === 'owned_by_other' ? (res.data.maskedEmail ?? '') : null;
  await setStoreOwned({ productId, purchaseToken });
  await t.finish();
  if (account.status === 'signedIn') await refreshEntitlement();
}

/** Nối plugin một lần (app mở): đăng ký sản phẩm, nghe sự kiện, `initialize` (gửi lại giao dịch dở — Yêu cầu 4.6). */
export async function startPlayStore(load: () => Promise<PlayPlugin> = loadPlugin): Promise<void> {
  if (plugin) return;
  const p = await load();
  plugin = p;
  const { store } = p;
  // Máy chủ đã băm sẵn `users.id` (HMAC, 64 hex): gửi nguyên làm `obfuscatedAccountId`, plugin không băm lại
  store.obfuscator = 'disabled';
  store.applicationUsername = () => purchaseAccountId.value ?? undefined;
  store.register([{ id: PLAY_PRODUCT_ID, type: p.ProductType.NON_CONSUMABLE, platform: p.Platform.GOOGLE_PLAY }]);
  store
    .when()
    .productUpdated((product) => {
      if (product.id === PLAY_PRODUCT_ID) play.price = product.pricing?.price ?? null;
    })
    .approved((t) => void onApproved(t))
    .pending(() => {
      play.pending = true;
    });
  await store.initialize([p.Platform.GOOGLE_PLAY]);
  play.ready = true;
  // Tài khoản Google Play trên máy không còn sở hữu sản phẩm (hoàn tiền, đổi tài khoản): bỏ quyền theo cửa hàng
  if (store.get(PLAY_PRODUCT_ID)?.owned === false) await clearStoreOwned();
}

/** Bấm "Mua": mở hộp mua của Google Play. Kết quả về qua `approved` / `pending`. */
export async function buyNoAds(): Promise<void> {
  const offer = plugin?.store.get(PLAY_PRODUCT_ID)?.getOffer();
  if (!offer) {
    play.error = true;
    return;
  }
  play.busy = true;
  play.error = false;
  try {
    const id = purchaseAccountId.value;
    await offer.order(id ? { applicationUsername: id } : undefined);
  } finally {
    play.busy = false;
  }
}

/** "Khôi phục giao dịch" (Yêu cầu 4.9): Google Play trả lại giao dịch của tài khoản trên máy, từng cái đi qua `approved`. */
export async function restorePlay(): Promise<'restored' | 'none'> {
  if (!plugin) return 'none';
  play.busy = true;
  try {
    await plugin.store.restorePurchases();
  } finally {
    play.busy = false;
  }
  return plugin.store.get(PLAY_PRODUCT_ID)?.owned ? 'restored' : 'none';
}

/** Test: quên plugin và trạng thái. */
export function resetPlayStore(): void {
  plugin = null;
  Object.assign(play, { ready: false, price: null, pending: false, busy: false, ownedByOther: null, error: false });
}
