import type { Db } from '../db';
import { copyEntitlementRow } from '../billing/entitlementDb';

/**
 * Lỗi đồng bộ gần nhất cho giao diện: cần đăng nhập lại, máy chủ có gói mới hơn bản game này, hoặc một hồ sơ quá lớn để đồng bộ
 * (413 `doc_too_large`, kể cả gói sau gộp).
 */
export type SyncError = 'reauth' | 'newer' | 'too_large';

/** Dòng `account_state` (design §10.2). Email chỉ ở dạng đã che; mã phiên không bao giờ nằm ở đây (CC-29). */
export interface AccountRow {
  userId: string | null;
  emailMasked: string | null;
  lastSyncAt: string | null;
  syncError: SyncError | null;
}

const SYNC_ERRORS: readonly SyncError[] = ['reauth', 'newer', 'too_large'];

export const EMPTY_ACCOUNT: AccountRow = { userId: null, emailMasked: null, lastSyncAt: null, syncError: null };

interface Raw {
  user_id: string | null;
  email_masked: string | null;
  last_sync_at: string | null;
  sync_error: string | null;
}

export async function readAccount(db: Db): Promise<AccountRow> {
  const row = await db.get<Raw>(
    'SELECT user_id, email_masked, last_sync_at, sync_error FROM account_state WHERE id = 1',
  );
  if (!row) return { ...EMPTY_ACCOUNT };
  const error = SYNC_ERRORS.includes(row.sync_error as SyncError) ? (row.sync_error as SyncError) : null;
  return { userId: row.user_id, emailMasked: row.email_masked, lastSyncAt: row.last_sync_at, syncError: error };
}

export async function writeAccount(db: Db, row: AccountRow, now: Date): Promise<void> {
  await db.run(
    'INSERT OR REPLACE INTO account_state (id, user_id, email_masked, last_sync_at, sync_error, updated_at) ' +
      'VALUES (1, ?, ?, ?, ?, ?)',
    [row.userId, row.emailMasked, row.lastSyncAt, row.syncError, now.toISOString()],
  );
}

/** Mã các hồ sơ đang chờ gửi yêu cầu xoá lên máy chủ, theo thứ tự xoá. */
export async function readOutbox(db: Db): Promise<string[]> {
  const rows = await db.all<{ profile_id: string }>(
    "SELECT profile_id FROM sync_outbox WHERE kind = 'delete_profile' ORDER BY id",
  );
  return rows.map((row) => row.profile_id);
}

export async function addOutbox(db: Db, profileId: string, now: Date): Promise<void> {
  await db.run("INSERT OR IGNORE INTO sync_outbox (kind, profile_id, created_at) VALUES ('delete_profile', ?, ?)", [
    profileId,
    now.toISOString(),
  ]);
}

export async function removeOutbox(db: Db, profileId: string): Promise<void> {
  await db.run("DELETE FROM sync_outbox WHERE kind = 'delete_profile' AND profile_id = ?", [profileId]);
}

export async function clearOutbox(db: Db): Promise<void> {
  await db.run('DELETE FROM sync_outbox');
}

/**
 * Chép bảng tài khoản từ file vừa đọc (của tab bất kỳ) sang DB của tab này. Mọi lần ghi tài khoản đều chạy dưới khoá chung
 * sau khi đọc file mới nhất (`persistAccount` trong `progress/store.ts`), nên file luôn là bản đúng nhất: tab này lấy theo.
 * File của bản game cũ chưa có bảng tài khoản thì giữ nguyên.
 */
export async function copyAccountTables(from: Db, to: Db): Promise<void> {
  const has = await from.get("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'account_state'");
  if (!has) return;
  // Quyền bỏ quảng cáo trên máy (mvp-purchases) đi cùng bảng tài khoản
  await copyEntitlementRow(from, to);
  // Không có gì khác thì không ghi: một lần ghi thừa làm lớp DB tưởng có thay đổi cần lưu cả file
  const theirs = await readAccount(from);
  if (JSON.stringify(theirs) !== JSON.stringify(await readAccount(to))) await writeAccount(to, theirs, new Date());
  const rows = await from.all<{ profile_id: string; created_at: string }>(
    "SELECT profile_id, created_at FROM sync_outbox WHERE kind = 'delete_profile' ORDER BY id",
  );
  if (JSON.stringify(rows.map((row) => row.profile_id)) === JSON.stringify(await readOutbox(to))) return;
  await to.run('DELETE FROM sync_outbox');
  for (const row of rows) await addOutbox(to, row.profile_id, new Date(row.created_at));
}
