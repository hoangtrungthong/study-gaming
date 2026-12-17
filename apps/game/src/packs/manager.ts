import { reactive, ref, type App } from 'vue';
import {
  PACK_KEYS,
  appContentKey,
  decks,
  defaultSubtle,
  installPacks,
  pendingBytes,
  phrases,
  viSegment,
  type PackContent,
  type PackJwk,
  type SpeechSegment,
} from '@study/content';
import { safeLocalStorage } from '../ads/storage';
import { setPackAudio } from '../audio';
import { requestPersistentStorage } from '../audio/offlineCache';
import { isNativeApp } from '../platform';
import { now } from '../progress/clock';
import { PackInstaller, type CheckResult, type PackDeps } from './installer';
import { connectionKind, type NetworkPlugin } from './network';
import type { InstalledPack, PacksState } from './state';

/** Trạng thái cho Góc phụ huynh: gói đang bật, cỡ gói chờ tải, lượt tải đang chạy và kết quả lượt bấm gần nhất. */
export const packsView = reactive({
  installed: [] as InstalledPack[],
  pendingBytes: 0,
  busy: false,
  result: null as CheckResult | null,
});

/** Đưa trạng thái gói ra giao diện (Góc phụ huynh). */
export function showState(state: PacksState): void {
  packsView.installed = state.packs.filter((p) => p.status === 'active');
  packsView.pendingBytes = pendingBytes(state.pending);
}

/**
 * Gốc URL máy phát gói (CP-Q1, design §8.8): `VITE_PACKS_ORIGIN`, mặc định `VITE_WEB_ORIGIN`. Bản web không đặt thì gọi cùng
 * origin (`''`); bản app không có gốc nào thì `null` (không tải gói).
 */
export function packsOrigin(
  native: boolean,
  env: { VITE_PACKS_ORIGIN?: string; VITE_WEB_ORIGIN?: string },
): string | null {
  const origin = (env.VITE_PACKS_ORIGIN || env.VITE_WEB_ORIGIN || '').replace(/\/$/, '');
  return native && origin === '' ? null : origin;
}

/** Khoá app tin: `PACK_KEYS`, cộng khoá thử chỉ có ở bản build cho E2E (`PACKS_E2E=1`, `src/packs/buildFlags.ts`). */
export function trustedKeys(test: Readonly<Record<string, PackJwk>> = __PACKS_TEST_KEYS__): Record<string, PackJwk> {
  return { ...PACK_KEYS, ...test };
}

/**
 * Tăng mỗi lần bật / tắt gói. Nội dung của `@study/content` không phản ứng: `computed` đọc nội dung (bộ từ của đảo, sao ở trang
 * chủ) đọc thêm số này để tính lại khi gói được cài lúc đang chơi.
 */
export const contentVersion = ref(0);

/** Bật gói cho cả app: luật nội dung (`installPacks`) và âm thanh (`setPackAudio`). */
export function applyPacks(packs: readonly PackContent[]): void {
  installPacks(packs);
  setPackAudio(packs);
  contentVersion.value++;
}

/* v8 ignore start -- nối các API thật của trình duyệt / app; từng phần có unit test riêng, luồng thật có E2E (packs.spec.ts) */
function realDeps(): PackDeps {
  const native = isNativeApp();
  return {
    storage: safeLocalStorage(),
    caches: globalThis.caches,
    subtle: defaultSubtle(),
    keys: trustedKeys(),
    origin: packsOrigin(native, import.meta.env),
    base: import.meta.env.BASE_URL,
    appKey: appContentKey(),
    fetch: (input, init) => globalThis.fetch(input, init),
    now,
    online: () => globalThis.navigator?.onLine !== false,
    connection: () =>
      connectionKind(native, async () => (await import('@capacitor/network')).Network as unknown as NetworkPlugin),
    estimate: async () => globalThis.navigator?.storage?.estimate?.(),
    persist: () => void requestPersistentStorage(globalThis.navigator?.storage),
    apply: applyPacks,
    log: (line) => console.info(line),
    changed: showState,
  };
}
/* v8 ignore stop */

let installer: PackInstaller | null = null;

/** Bộ cài gói dùng chung của app; test đặt bản có phụ thuộc giả bằng `usePackInstaller`. */
export function packInstaller(): PackInstaller {
  /* v8 ignore next -- chỉ chạy trong app thật (main.ts); test luôn đặt bộ cài giả */
  installer ??= new PackInstaller(realDeps());
  return installer;
}

export function usePackInstaller(next: PackInstaller | null): void {
  installer = next;
}

/** Gộp gói lúc khởi động (`bootstrap.ts`, trước khi dựng màn). */
export function bootPacks(): Promise<void> {
  return packInstaller().boot();
}

/** Màn đầu tiên đã hiện (`App.vue`, kể cả màn chọn hồ sơ): xoá cờ quay lui (chủ sản phẩm chốt 2026-12-17). */
export function onFirstScreenShown(): void {
  if (!renderFailed) packInstaller().markScreenShown();
}

/** Có lỗi khi khởi động (mở kho tiến độ) hoặc khi dựng màn: giữ cờ quay lui, lần mở sau tắt gói mới nhất (design §8.7). */
let renderFailed = false;

/**
 * Bắt lỗi của mọi component (`app.config.errorHandler`) để biết màn đầu có dựng trọn không; vẫn in lỗi ra console như mặc
 * định. Gọi trước `app.mount`.
 */
/**
 * Khởi động lỗi sau khi đã gộp gói (vd. không mở được kho tiến độ): như lỗi dựng màn, giữ cờ quay lui để lần mở sau tắt gói mới
 * nhất. Lỗi không do gói mà lặp lại thì mỗi lần mở tắt thêm một gói (design §8.7, §8.12).
 */
export function noteStartupError(): void {
  renderFailed = true;
}

export function trackRenderErrors(app: App): void {
  app.config.errorHandler = (error) => {
    noteStartupError();
    console.error(error);
  };
}

/** Trang chủ (hoặc góc chữ cái) hiện: chạy lượt kiểm tự động (tối đa một lần mỗi ngày, chỉ tải khi Wi-Fi). */
export function onHomeShown(): void {
  packInstaller()
    .check(false)
    .catch((e: unknown) => console.warn('[packs] Lượt kiểm gói tự động lỗi.', e));
}

/** Bố mẹ bấm "Tải" ở Góc phụ huynh: kiểm lại danh mục, tải trên mọi mạng. */
export async function downloadPacksNow(): Promise<CheckResult> {
  packsView.busy = true;
  packsView.result = null;
  try {
    packsView.result = await packInstaller().check(true);
  } finally {
    packsView.busy = false;
  }
  return packsView.result;
}

/**
 * Lời Tomo ở trang chủ và góc chữ cái của Hạt (chủ sản phẩm chốt 2026-12-17) sau khi gói được bật (CP-Q12): "Có vùng mới trên đảo <tên đảo> rồi đấy!", mỗi đảo một câu, mỗi gói nói
 * một lần. Không có gói mới thì rỗng.
 */
export function newContentSegments(): SpeechSegment[] {
  return packInstaller()
    .takeAnnouncement()
    .flatMap((s) => [viSegment(phrases.newContent), viSegment(decks[s].titleVi), viSegment(phrases.newContentEnd)]);
}
