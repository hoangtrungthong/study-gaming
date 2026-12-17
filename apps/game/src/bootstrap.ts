import { setupDraftPreview } from './preview/draftPreview';

export interface BootDeps {
  /** Đang chạy trong app (`isNativeApp()`) */
  native: boolean;
  /** Mở kho tiến độ (`initProgressWithin`) */
  initProgress: () => Promise<void>;
  /** Gộp gói nội dung tải về đã cài (`bootPacks`, engagement design §8.6) */
  loadPacks: () => Promise<void>;
  /** Khởi động lỗi sau khi đã gộp gói (mở kho tiến độ): giữ cờ quay lui như khi màn đầu lỗi (`noteStartupError`) */
  startupFailed: () => void;
  /** Dựng và gắn Vue */
  mount: () => void;
  /** Bản web: đăng ký service worker (chơi không cần mạng, báo bản mới) */
  setupPwa: () => void;
  /** Bản app: nối plugin (nút Back, vào nền, splash); import động để bản web không tải plugin */
  setupNative: () => Promise<void>;
}

/**
 * Khởi động game (design §1, §8). Nạp hồ sơ trước khi dựng app để các màn đọc `settings` / Đèn Pin đồng bộ; không mở được
 * kho thì vẫn dựng app và chơi được (không lưu, có dải báo). Bản app không có service worker: không gọi `setupPwa`, nên banner
 * "Đã có bản mới" không bao giờ hiện (CC-12, Google Play lo cập nhật).
 */
export async function bootstrap(deps: BootDeps): Promise<void> {
  setupDraftPreview();
  // Gói nội dung gộp trước khi dựng màn. Bật gói lỗi thì `boot` đã tự tắt gói mới nhất; lỗi khác (đọc trạng thái, Cache
  // Storage) thì chơi tiếp với những gì đã bật. Cờ `tomo.packs.booting` chỉ xoá khi màn đầu dựng không lỗi (design §8.7)
  try {
    await deps.loadPacks();
  } catch (e) {
    console.warn('[packs] Không gộp được gói nội dung.', e);
  }
  try {
    await deps.initProgress();
  } catch (e) {
    console.warn('[progress] Không mở được kho tiến độ trên máy.', e);
    deps.startupFailed();
  }
  deps.mount();
  if (!deps.native) {
    deps.setupPwa();
    return;
  }
  try {
    await deps.setupNative();
  } catch (e) {
    // Nối plugin lỗi (nút Back, vào nền): game vẫn chơi được
    console.warn('[native] Không nối được plugin của app.', e);
  }
}
