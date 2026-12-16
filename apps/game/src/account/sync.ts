import type { SyncResponseV1 } from '@study/content';
import {
  accountDb,
  deleteProfile,
  detachProfile,
  docsForSync,
  persistAccount,
  progress,
  receiveSyncedDocs,
} from '../progress/store';
import { now } from '../progress/clock';
import { apiFetch } from './api';
import { isOnline } from '../platform';
import { account, saveAccount } from './session';
import { readOutbox, removeOutbox } from './state';

/** Xong một màn thì chờ chừng này mới đồng bộ, gom nhiều màn thành một lần (CC-14). */
export const SYNC_DELAY_MS = 30_000;

/** Lỗi tạm (cần đăng nhập lại, bị chặn, quá tần suất): giữ yêu cầu xoá hồ sơ trong hàng chờ, gửi lại lần sau. */
const KEEP_QUEUED = new Set([401, 403, 408, 429]);

let running: Promise<void> | null = null;
let again: { keepalive?: boolean } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/**
 * Đồng bộ ngay (design §10.1): gửi các yêu cầu xoá hồ sơ đang chờ, rồi `POST /api/sync/progress` với mọi hồ sơ trên máy và
 * ghi các gói đã gộp về máy. Mỗi lúc chỉ một lượt; gọi khi đang chạy thì chạy thêm một lượt sau. Chưa đăng nhập / mất
 * mạng thì thôi (dữ liệu vẫn trên máy, lần sau gửi).
 */
export function syncNow(options: { keepalive?: boolean } = {}): Promise<void> {
  if (running) {
    again = options;
    return running;
  }
  clearTimeout(timer);
  running = run(options).finally(() => {
    running = null;
    const next = again;
    again = null;
    if (next) void syncNow(next);
  });
  return running;
}

async function run(options: { keepalive?: boolean }): Promise<void> {
  const db = accountDb();
  // Bản xem trước bản nháp không bao giờ gửi tiến độ chơi thử (màn chưa duyệt) lên tài khoản thật.
  if (__SHOW_DRAFTS__ || account.status !== 'signedIn' || !db || !isOnline()) return;
  account.syncing = true;
  try {
    for (const profileId of await readOutbox(db)) {
      const res = await apiFetch(`/sync/profiles/${encodeURIComponent(profileId)}`, { method: 'DELETE' });
      if (!res.ok && (res.kind === 'offline' || KEEP_QUEUED.has(res.status) || res.status >= 500)) return;
      // 204, hoặc yêu cầu hỏng không bao giờ được nhận (400 mã sai, 404): bỏ khỏi hàng chờ
      await persistAccount((d) => removeOutbox(d, profileId));
    }
    // Giờ máy lúc gửi: so với `serverNow` để biết máy chạy trước bao nhiêu (engagement design §2.1)
    const sentAt = now();
    const res = await apiFetch<SyncResponseV1>('/sync/progress', {
      method: 'POST',
      body: { schema: 1, deviceId: progress.deviceId, docs: docsForSync() },
      keepalive: options.keepalive,
    });
    if (account.status !== 'signedIn') return;
    if (!res.ok) {
      // Hồ sơ quá lớn (kể cả sau gộp): máy chủ không ghi gì; báo để người lớn biết đồng bộ đang dừng
      if (res.kind === 'http' && res.status === 413) {
        account.syncError = 'too_large';
        await saveAccount();
      }
      return;
    }
    const { newer } = await receiveSyncedDocs(res.data.docs, { serverNow: res.data.serverNow, sentAt });
    const here = new Set(progress.profiles.map((p) => p.id));
    account.deletedElsewhere = (res.data.deletedProfileIds ?? []).filter((id) => here.has(id));
    account.lastSyncAt = now().toISOString();
    account.syncError = newer ? 'newer' : null;
    await saveAccount();
  } finally {
    account.syncing = false;
  }
}

/** Hẹn đồng bộ sau `delay` (gom các lần gọi gần nhau thành một). */
export function scheduleSync(delay = SYNC_DELAY_MS): void {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

/** Tự đồng bộ khi có mạng lại và khi app chuyển nền (CC-14). Trả hàm gỡ. */
export function startAutoSync(win: Window = window, doc: Document = document): () => void {
  const onOnline = () => void syncNow();
  const onHidden = () => {
    if (doc.visibilityState === 'hidden') void syncNow({ keepalive: true });
  };
  win.addEventListener('online', onOnline);
  doc.addEventListener('visibilitychange', onHidden);
  return () => {
    clearTimeout(timer);
    win.removeEventListener('online', onOnline);
    doc.removeEventListener('visibilitychange', onHidden);
  };
}

/**
 * Người lớn (qua cổng phụ huynh) chọn cho hồ sơ đã bị xoá ở máy khác (CC-13): `delete` xoá trên máy này; `keep` giữ thành
 * hồ sơ chỉ trên máy với mã mới.
 */
export async function resolveDeletedElsewhere(profileId: string, choice: 'delete' | 'keep'): Promise<void> {
  account.deletedElsewhere = account.deletedElsewhere.filter((id) => id !== profileId);
  if (choice === 'delete') await deleteProfile(profileId);
  else await detachProfile(profileId);
}

/** Test: quên lượt đang chạy / hẹn. */
export function resetSync(): void {
  clearTimeout(timer);
  running = null;
  again = null;
}
