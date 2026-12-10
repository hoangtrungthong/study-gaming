import { defineAsyncComponent } from 'vue';
import { showDraftRegions } from '@study/content';

/**
 * Đuôi tên kho tiến độ khi xem trước bản nháp: DB (IndexedDB / SQLite), kênh và khoá giữa các tab tách khỏi kho thật, để
 * tiến độ chơi thử vùng `draft` không lẫn vào tiến độ thật của máy.
 */
export const DRAFT_STORAGE_SUFFIX = '-draft-preview';

/** Tên kho theo chế độ: bản thường giữ nguyên tên, bản xem trước thêm `DRAFT_STORAGE_SUFFIX`. */
export function storageName(name: string): string {
  return __SHOW_DRAFTS__ ? `${name}${DRAFT_STORAGE_SUFFIX}` : name;
}

/** Gọi một lần khi khởi động (`bootstrap`): bản xem trước cho các hàm nội dung thấy vùng `draft`. */
export function setupDraftPreview(): void {
  if (__SHOW_DRAFTS__) showDraftRegions(true);
}

/**
 * Nhãn "Bản nháp" (vùng trên bản đồ, dải trên màn trò). Bản thường là `null`: `import()` nằm sau hằng nên Rollup bỏ hẳn
 * component và chữ của nó khỏi bản build. Hằng đọc lúc nạp module: test đổi `globalThis.__SHOW_DRAFTS__` rồi nạp lại.
 */
export const DraftBadge = __SHOW_DRAFTS__ ? defineAsyncComponent(() => import('./DraftBadge.vue')) : null;
