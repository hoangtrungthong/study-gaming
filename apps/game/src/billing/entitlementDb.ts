import type { Db } from '../db';

/** Nguồn cấp quyền máy chủ trả về (`GET /me/entitlements`). */
export type GrantSource = 'web_transfer' | 'google_play' | 'admin';

/** Một giao dịch Google Play trên máy, chờ gộp vào tài khoản sau khi đăng nhập (Yêu cầu 4.8). */
export interface StoreToken {
  productId: string;
  purchaseToken: string;
}

/**
 * Dòng `entitlement_state` (design §4.1, CC-22): phần theo tài khoản (lần làm mới gần nhất từ máy chủ) và phần theo tài khoản
 * cửa hàng trên máy (Android). Cờ thường, không ký số (CC-22).
 */
export interface StoredEntitlement {
  /** `userId = null`: quyền đã lưu khi chưa đăng nhập (bản cũ chỉ có cờ `noAds`). */
  account: {
    userId: string | null;
    noAds: boolean;
    sources: GrantSource[];
    purchaseAccountId: string | null;
    checkedAt: string | null;
  } | null;
  storeOwned: boolean;
  storeTokens: StoreToken[];
}

export const EMPTY_ENTITLEMENT: StoredEntitlement = { account: null, storeOwned: false, storeTokens: [] };

const SOURCES: readonly GrantSource[] = ['web_transfer', 'google_play', 'admin'];
const str = (v: unknown) => (typeof v === 'string' ? v : null);

/** Đọc JSON đã lưu; hỏng / thiếu trường thì lấy giá trị an toàn (chưa có quyền). */
export function parseEntitlement(raw: string | null | undefined): StoredEntitlement {
  let doc: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw ?? 'null');
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_ENTITLEMENT };
    doc = parsed as Record<string, unknown>;
  } catch {
    return { ...EMPTY_ENTITLEMENT };
  }
  const acc = doc.account && typeof doc.account === 'object' ? (doc.account as Record<string, unknown>) : null;
  const tokens = Array.isArray(doc.storeTokens) ? doc.storeTokens : [];
  return {
    account: acc
      ? {
          userId: str(acc.userId),
          noAds: acc.noAds === true,
          sources: Array.isArray(acc.sources)
            ? acc.sources.filter((s): s is GrantSource => SOURCES.includes(s as GrantSource))
            : [],
          purchaseAccountId: str(acc.purchaseAccountId),
          checkedAt: str(acc.checkedAt),
        }
      : null,
    storeOwned: doc.storeOwned === true,
    storeTokens: tokens.filter(
      (t): t is StoreToken =>
        !!t && typeof (t as StoreToken).productId === 'string' && typeof (t as StoreToken).purchaseToken === 'string',
    ),
  };
}

/** Dòng đã lưu; chưa có dòng / DB bản cũ chưa có bảng thì `null`. */
export async function readEntitlementRow(db: Db): Promise<StoredEntitlement | null> {
  const has = await db.get("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'entitlement_state'");
  if (!has) return null;
  const row = await db.get<{ doc: string }>('SELECT doc FROM entitlement_state WHERE id = 1');
  return row ? parseEntitlement(row.doc) : null;
}

export async function writeEntitlementRow(db: Db, doc: StoredEntitlement, now: Date): Promise<void> {
  await db.run('INSERT OR REPLACE INTO entitlement_state (id, doc, updated_at) VALUES (1, ?, ?)', [
    JSON.stringify(doc),
    now.toISOString(),
  ]);
}

/** Chép dòng quyền từ file mới nhất sang DB của tab (cùng cơ chế với bảng tài khoản, `copyAccountTables`). */
export async function copyEntitlementRow(from: Db, to: Db): Promise<void> {
  const theirs = await readEntitlementRow(from);
  if (!theirs) return;
  if (JSON.stringify(theirs) === JSON.stringify(await readEntitlementRow(to))) return;
  await writeEntitlementRow(to, theirs, new Date());
}
