/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Web client ID của Google (nút Google trên web, plugin trên app). Trống thì không có đăng nhập Google. */
  readonly VITE_GOOGLE_WEB_CLIENT_ID?: string;
  /** Chỉ bản app (mvp-android): địa chỉ web thật để gọi API. */
  readonly VITE_WEB_ORIGIN?: string;
  /** Gốc URL nơi phát gói nội dung (`/packs/`, engagement design §8.8); thiếu thì bằng `VITE_WEB_ORIGIN`. */
  readonly VITE_PACKS_ORIGIN?: string;
}

/** Khoá thử cho E2E gói nội dung (`PACKS_E2E=1`, `src/packs/buildFlags.ts`); bản phát hành luôn `{}`. */
declare const __PACKS_TEST_KEYS__: Readonly<Record<string, import('@study/content').PackJwk>>;

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}

/** Tầng 1 của quảng cáo: `ADS_ENABLED=true` lúc build (CC-13: không đặt = tắt). Hằng thay thẳng để Rollup bỏ mã. */
declare const __ADS_ENABLED__: boolean;
/** Bản build cho E2E dùng nhà cung cấp giả (`ADS_PROVIDER=fake`). */
declare const __ADS_FAKE__: boolean;

interface ImportMetaEnv {
  /** Địa chỉ tuyệt đối của `ads-config.json` (CC-2). */
  readonly VITE_ADS_CONFIG_URL?: string;
  readonly VITE_ADSENSE_CLIENT?: string;
  readonly VITE_ADSENSE_SLOT_MAP?: string;
  readonly VITE_ADSENSE_SLOT_RESULT?: string;
  /** Mã đơn vị AdMob (app, CC-12); bản dev thiếu thì dùng mã thử của Google. */
  readonly VITE_ADMOB_UNIT_BANNER?: string;
  readonly VITE_ADMOB_UNIT_INTERSTITIAL?: string;
  readonly VITE_ADMOB_UNIT_REWARDED?: string;
}

/** Bản build cửa hàng (app Android): chỉ bán qua Google Play, không có mã chuyển khoản (mvp-purchases CC-17). */
declare const __STORE_BUILD__: boolean;

/** Bản xem trước vùng `draft` (`VITE_SHOW_DRAFTS=1` lúc build / dev, `src/preview/buildFlags.ts`); bản phát hành luôn tắt. */
declare const __SHOW_DRAFTS__: boolean;

interface ImportMetaEnv {
  /** Hộp thư hỗ trợ mua hàng (mvp-purchases CC-11); trống thì ẩn nút liên hệ. */
  readonly VITE_SUPPORT_EMAIL?: string;
  /** Mã sản phẩm "bỏ quảng cáo" trên Google Play (trùng `GOOGLE_PLAY_PRODUCT_ID` của máy chủ). */
  readonly VITE_PLAY_PRODUCT_ID?: string;
}
