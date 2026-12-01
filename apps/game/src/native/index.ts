// Chỉ bản app tải module này (import động trong main.ts): bản web không kéo theo plugin của Capacitor.
import { App } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { handleBack, notifyVisibility } from '../lifecycle';
import { hideSplashAfterPaint, type SplashLike } from './splash';

/** Phần của plugin App dùng ở đây; test truyền bản giả. */
export interface AppPluginLike {
  addListener(event: 'pause' | 'resume' | 'backButton', listener: () => void): Promise<unknown>;
  exitApp(): Promise<void>;
}

export interface NativeDeps {
  app: AppPluginLike;
  splash: SplashLike;
}

/**
 * Nối plugin của app vào game: vào nền / ra nền (design §5), nút Back (CC-11, luật ở App.vue + `backButton.ts`), rồi ẩn
 * splash khi màn đầu đã vẽ (CC-13). Gọi sau khi Vue đã gắn app.
 */
export async function setupNative(
  deps: NativeDeps = { app: App as AppPluginLike, splash: SplashScreen },
): Promise<void> {
  const { app } = deps;
  try {
    await app.addListener('pause', () => notifyVisibility(false));
    await app.addListener('resume', () => notifyVisibility(true));
    await app.addListener('backButton', () => {
      if (!handleBack()) void app.exitApp();
    });
  } finally {
    // Splash không tự ẩn (launchAutoHide: false): nối plugin lỗi vẫn phải ẩn, không thì kẹt ở splash
    await hideSplashAfterPaint(deps.splash);
  }
}
