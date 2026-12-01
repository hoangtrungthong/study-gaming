import { readonly, ref } from 'vue';
import { safeLocalStorage } from '../ads/storage';

/**
 * Chỗ nối tạm cho quyền "đã bỏ quảng cáo" của spec `mvp-purchases` (design §4.1, `billing/entitlement.ts`), để quảng cáo
 * đọc được ngay. Tên store, kiểu và khoá lưu theo đúng design đó; `mvp-purchases` thay phần thân (làm mới từ máy chủ,
 * Google Play, nguồn quyền) mà không phải sửa `ads/`. Hiện chỉ đọc `noAds` đã lưu trên máy, mặc định `false`.
 */
export interface EntitlementState {
  noAds: boolean;
}

/** Khoá lưu quyền trên máy (mvp-purchases CC-22): đọc được khi offline. */
export const ENTITLEMENT_KEY = 'tomo.entitlement.v1';

/** Quyền đã lưu; thiếu, hỏng hoặc không đọc được thì chưa có quyền. */
export function readStoredEntitlement(storage: Pick<Storage, 'getItem'> | null): EntitlementState {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(ENTITLEMENT_KEY) ?? 'null');
    return { noAds: (raw as { noAds?: unknown } | null)?.noAds === true };
  } catch {
    return { noAds: false };
  }
}

const state = ref<EntitlementState>(readStoredEntitlement(safeLocalStorage()));

/** mvp-ads đọc `entitlement.value.noAds`. */
export const entitlement = readonly(state);
