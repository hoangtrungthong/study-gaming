/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Web client ID của Google (nút Google trên web, plugin trên app). Trống thì không có đăng nhập Google. */
  readonly VITE_GOOGLE_WEB_CLIENT_ID?: string;
  /** Chỉ bản app (mvp-android): địa chỉ web thật để gọi API. */
  readonly VITE_WEB_ORIGIN?: string;
}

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
}
