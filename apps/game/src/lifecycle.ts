/**
 * Sự kiện vòng đời dùng chung cho bản web và bản app (design §5, §7). Bản web báo ẩn / hiện qua `visibilitychange`; bản app
 * báo thêm từ plugin `@capacitor/app` (`src/native/`) và chuyển nút Back của Android vào `handleBack`.
 */

type VisibilityListener = (visible: boolean) => void;

const visibilityListeners = new Set<VisibilityListener>();
let backHandler: (() => boolean) | null = null;

/** Nghe app / tab bị ẩn (`false`: bấm Home, khoá màn, có cuộc gọi, chuyển tab) và hiện lại (`true`). Trả hàm bỏ nghe. */
export function onAppVisibility(listener: VisibilityListener): () => void {
  visibilityListeners.add(listener);
  return () => visibilityListeners.delete(listener);
}

/** Báo app ẩn / hiện. Cùng một lần ẩn có thể được báo hai lần (WebView và plugin): người nghe phải chịu được. */
export function notifyVisibility(visible: boolean): void {
  for (const listener of visibilityListeners) listener(visible);
}

/** Báo ẩn / hiện theo `visibilitychange` của trang; trả hàm bỏ nghe. */
export function watchDocumentVisibility(doc: Document = document): () => void {
  const onChange = () => notifyVisibility(doc.visibilityState !== 'hidden');
  doc.addEventListener('visibilitychange', onChange);
  return () => doc.removeEventListener('visibilitychange', onChange);
}

/**
 * Gắn hàm xử lý nút Back (App.vue). Hàm trả `false` khi màn hiện tại không còn gì để lùi: app thoát. Trả hàm gỡ (chỉ gỡ khi
 * vẫn là hàm của mình).
 */
export function setBackHandler(handler: () => boolean): () => void {
  backHandler = handler;
  return () => {
    if (backHandler === handler) backHandler = null;
  };
}

/** Nút Back được bấm: `true` khi đã xử lý trong game, `false` khi nên thoát app (chưa có màn nào gắn cũng là thoát). */
export function handleBack(): boolean {
  return backHandler?.() ?? false;
}
