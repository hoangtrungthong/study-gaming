/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Web client ID của Google (nút đăng nhập quản trị). Trống thì không đăng nhập được. */
  readonly VITE_GOOGLE_WEB_CLIENT_ID?: string;
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}
