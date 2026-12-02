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
