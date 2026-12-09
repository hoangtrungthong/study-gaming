import { androidpublisher, auth } from '@googleapis/androidpublisher';
import { AppError } from '../common/errors.js';
import type { GooglePlayConfig } from './config.js';

/** Phần cần dùng của `ProductPurchase` (purchases.products.get). */
export interface ProductPurchase {
  /** 0 đã mua, 1 đã huỷ, 2 đang chờ thanh toán. */
  purchaseState?: number | null;
  /** 0 chưa xác nhận, 1 đã xác nhận. */
  acknowledgementState?: number | null;
  orderId?: string | null;
  purchaseTimeMillis?: string | null;
  regionCode?: string | null;
  obfuscatedExternalAccountId?: string | null;
}

export interface VoidedPurchase {
  purchaseToken?: string | null;
  voidedTimeMillis?: string | null;
  voidedReason?: number | null;
}

/** Lớp mỏng quanh Google Play Developer API (CC-13); test thay bằng bản giả. */
export interface GooglePlayClient {
  /** `null` khi Google không nhận token (400 / 404 / 410). */
  getProduct(productId: string, token: string): Promise<ProductPurchase | null>;
  acknowledge(productId: string, token: string): Promise<void>;
  listVoided(
    startTimeMs: number,
    pageToken?: string,
  ): Promise<{ items: VoidedPurchase[]; nextPageToken: string | null }>;
}

/**
 * Lỗi khác của Google (401 / 403 do quyền tài khoản dịch vụ, 5xx, mạng): báo 503 cho app, không chuyển mã HTTP của Google
 * sang app (401 sẽ làm app tưởng phiên đăng nhập hết hạn).
 */
function unavailable(_error: unknown): AppError {
  return new AppError('google_play_unavailable', 'Chưa kiểm tra được với Google Play. Thử lại sau.', 503);
}

const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';

const statusOf = (error: unknown): number | undefined => {
  const e = error as { status?: unknown; response?: { status?: unknown } };
  const status = e.status ?? e.response?.status;
  return typeof status === 'number' ? status : undefined;
};

/** Client thật: xác thực bằng tài khoản dịch vụ (quyền "Xem dữ liệu tài chính, quản lý đơn hàng"). */
export function createGooglePlayClient(config: GooglePlayConfig): GooglePlayClient {
  const api = androidpublisher({
    version: 'v3',
    auth: new auth.GoogleAuth({ credentials: config.credentials, scopes: [SCOPE] }),
  });
  const packageName = config.packageName;
  return {
    async getProduct(productId, token) {
      try {
        return (await api.purchases.products.get({ packageName, productId, token })).data;
      } catch (error) {
        if ([400, 404, 410].includes(statusOf(error) ?? 0)) return null;
        throw unavailable(error);
      }
    },
    async acknowledge(productId, token) {
      await api.purchases.products.acknowledge({ packageName, productId, token, requestBody: {} });
    },
    async listVoided(startTimeMs, pageToken) {
      const res = await api.purchases.voidedpurchases.list({
        packageName,
        startTime: String(startTimeMs),
        type: 0,
        maxResults: 1000,
        ...(pageToken ? { token: pageToken } : {}),
      });
      return { items: res.data.voidedPurchases ?? [], nextPageToken: res.data.tokenPagination?.nextPageToken ?? null };
    },
  };
}
