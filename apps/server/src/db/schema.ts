import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
  text,
} from 'drizzle-orm/pg-core';

/** Cột `citext` (so sánh không phân biệt hoa thường) cho email. */
const citext = customType<{ data: string }>({ dataType: () => 'citext' });
const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });
const at = (name: string) => timestamp(name, { withTimezone: true });

/** Tài khoản (design §4). Không lưu tên, ảnh, số điện thoại (CC-10). */
export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: citext('email').notNull(),
    role: varchar('role', { length: 16 }).notNull().default('user'),
    consentAt: at('consent_at'),
    consentVersion: varchar('consent_version', { length: 16 }),
    createdAt: at('created_at').notNull().defaultNow(),
    lastLoginAt: at('last_login_at'),
  },
  (t) => [unique('users_email_key').on(t.email), check('users_role_check', sql`${t.role} in ('user', 'admin')`)],
);

/** Cách đăng nhập gắn với tài khoản: Google / Apple (`sub`) hoặc email đã chuẩn hoá. */
export const authIdentities = pgTable(
  'auth_identities',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: varchar('provider', { length: 16 }).notNull(),
    subject: varchar('subject', { length: 255 }).notNull(),
    createdAt: at('created_at').notNull().defaultNow(),
    lastUsedAt: at('last_used_at'),
  },
  (t) => [
    unique('auth_identities_provider_subject_key').on(t.provider, t.subject),
    index('auth_identities_user_id_idx').on(t.userId),
    check('auth_identities_provider_check', sql`${t.provider} in ('google', 'apple', 'email')`),
  ],
);

/** Thử thách OTP email (CC-8): chỉ lưu HMAC của email, mã, IP. `id` là `challengeId`. */
export const emailOtps = pgTable(
  'email_otps',
  {
    id: uuid('id').primaryKey(),
    emailHmac: bytea('email_hmac').notNull(),
    codeHmac: bytea('code_hmac').notNull(),
    ipHmac: bytea('ip_hmac').notNull(),
    attempts: smallint('attempts').notNull().default(0),
    expiresAt: at('expires_at').notNull(),
    consumedAt: at('consumed_at'),
    createdAt: at('created_at').notNull(),
  },
  (t) => [
    index('email_otps_email_created_idx').on(t.emailHmac, t.createdAt),
    index('email_otps_created_idx').on(t.createdAt),
  ],
);

/** Phiên đăng nhập (CC-6, CC-7): chỉ lưu SHA-256 của mã phiên. */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: bytea('token_hash').notNull(),
    client: varchar('client', { length: 16 }).notNull(),
    createdAt: at('created_at').notNull(),
    lastSeenAt: at('last_seen_at').notNull(),
    idleExpiresAt: at('idle_expires_at').notNull(),
    absoluteExpiresAt: at('absolute_expires_at').notNull(),
    revokedAt: at('revoked_at'),
  },
  (t) => [
    unique('sessions_token_hash_key').on(t.tokenHash),
    index('sessions_user_id_idx').on(t.userId),
    check('sessions_client_check', sql`${t.client} in ('web', 'android', 'admin')`),
  ],
);

/** Gói tiến độ: một dòng jsonb mỗi cặp tài khoản + hồ sơ (mvp-progress §5.1); dòng đã xoá giữ làm tombstone (CC-13). */
export const progressDocs = pgTable(
  'progress_docs',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id').notNull(),
    schema: integer('schema').notNull(),
    doc: jsonb('doc'),
    docBytes: integer('doc_bytes').notNull().default(0),
    updatedAt: at('updated_at').notNull(),
    deletedAt: at('deleted_at'),
  },
  (t) => [
    primaryKey({ name: 'progress_docs_pkey', columns: [t.userId, t.profileId] }),
    check('progress_docs_deleted_check', sql`(${t.deletedAt} is null) = (${t.doc} is not null)`),
  ],
);

/** Nhật ký thao tác quan trọng, dùng chung với mvp-purchases (CC-18). Người dùng của app chỉ INSERT / SELECT. */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    actor: varchar('actor', { length: 64 }).notNull(),
    action: varchar('action', { length: 64 }).notNull(),
    targetType: varchar('target_type', { length: 32 }).notNull(),
    targetId: varchar('target_id', { length: 64 }).notNull(),
    before: jsonb('before'),
    after: jsonb('after'),
    reason: text('reason'),
    createdAt: at('created_at').notNull().defaultNow(),
  },
  (t) => [index('audit_logs_created_idx').on(t.createdAt)],
);

// ---- Gói bỏ quảng cáo (mvp-purchases design §2) ----------------------------------------------------------------------
// Tiền là số nguyên đồng VND. `user_id` không xoá dây chuyền: khi xoá tài khoản, hook `BillingDeletionHook` đặt về null để
// giữ số liệu cho kế toán (mvp-accounts CC-16).

/** Đơn chuyển khoản trên web. Mỗi tài khoản tối đa một đơn đang chờ (CC-7). */
export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 16 }).notNull(),
    userId: uuid('user_id').references(() => users.id),
    product: varchar('product', { length: 32 }).notNull().default('no_ads'),
    listPrice: integer('list_price').notNull(),
    amount: integer('amount').notNull(),
    priceKind: varchar('price_kind', { length: 16 }).notNull(),
    paidAmount: integer('paid_amount').notNull().default(0),
    status: varchar('status', { length: 16 }).notNull().default('pending'),
    overpaid: boolean('overpaid').notNull().default(false),
    expiresAt: at('expires_at').notNull(),
    paidAt: at('paid_at'),
    decidedBy: uuid('decided_by'),
    decisionNote: text('decision_note'),
    createdAt: at('created_at').notNull(),
    updatedAt: at('updated_at').notNull(),
  },
  (t) => [
    unique('orders_code_key').on(t.code),
    uniqueIndex('orders_one_open_per_user')
      .on(t.userId)
      .where(sql`${t.status} in ('pending', 'underpaid')`),
    index('orders_status_expires_idx').on(t.status, t.expiresAt),
    index('orders_user_id_idx').on(t.userId),
    check(
      'orders_status_check',
      sql`${t.status} in ('pending', 'underpaid', 'paid', 'expired', 'rejected', 'refunded', 'cancelled')`,
    ),
    check('orders_price_kind_check', sql`${t.priceKind} in ('standard', 'launch')`),
    check('orders_amount_check', sql`${t.amount} > 0 and ${t.paidAmount} >= 0`),
  ],
);

/** Tiền vào do dịch vụ đọc biến động số dư báo (CC-23): không có tên / số tài khoản người chuyển, số dư. */
export const bankTransactions = pgTable(
  'bank_transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    provider: varchar('provider', { length: 16 }).notNull(),
    externalId: varchar('external_id', { length: 64 }).notNull(),
    amount: integer('amount').notNull(),
    content: varchar('content', { length: 140 }),
    matchedCode: varchar('matched_code', { length: 16 }),
    orderId: uuid('order_id').references(() => orders.id),
    status: varchar('status', { length: 16 }).notNull(),
    bankRef: varchar('bank_ref', { length: 64 }),
    transactionAt: at('transaction_at').notNull(),
    receivedAt: at('received_at').notNull(),
    assignedBy: uuid('assigned_by'),
  },
  (t) => [
    unique('bank_transactions_provider_external_key').on(t.provider, t.externalId),
    index('bank_transactions_status_idx').on(t.status),
    index('bank_transactions_order_id_idx').on(t.orderId),
    check('bank_transactions_status_check', sql`${t.status} in ('applied', 'unmatched', 'extra', 'ignored')`),
  ],
);

/** Nhật ký webhook tối thiểu (Yêu cầu 3.7): không lưu thân yêu cầu. Giữ 90 ngày. */
export const webhookEvents = pgTable(
  'webhook_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    provider: varchar('provider', { length: 16 }).notNull(),
    receivedAt: at('received_at').notNull(),
    authOk: boolean('auth_ok').notNull(),
    externalId: varchar('external_id', { length: 64 }),
    result: varchar('result', { length: 16 }).notNull(),
    httpStatus: smallint('http_status').notNull(),
  },
  (t) => [index('webhook_events_received_idx').on(t.receivedAt)],
);

/**
 * Giao dịch cửa hàng. Google Play: `purchase_token` là token mua (không dùng `orderId`). App Store (phase-2 §9.4):
 * `purchase_token` là `originalTransactionId`, `order_id_store` là `transactionId`, `obfuscated_account_id` là
 * `appAccountToken`. Khoá chống trùng là `(store, purchase_token)`.
 */
export const storePurchases = pgTable(
  'store_purchases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    store: varchar('store', { length: 16 }).notNull().default('google_play'),
    purchaseToken: text('purchase_token').notNull(),
    productId: varchar('product_id', { length: 64 }).notNull(),
    orderIdStore: varchar('order_id_store', { length: 64 }),
    userId: uuid('user_id').references(() => users.id),
    obfuscatedAccountId: varchar('obfuscated_account_id', { length: 64 }),
    state: varchar('state', { length: 16 }).notNull(),
    acknowledged: boolean('acknowledged').notNull().default(false),
    purchaseTime: at('purchase_time'),
    regionCode: varchar('region_code', { length: 4 }),
    voidedAt: at('voided_at'),
    voidedReason: smallint('voided_reason'),
    /** Môi trường App Store (`Production` / `Sandbox`); `null` với Google Play. */
    environment: varchar('environment', { length: 16 }),
    createdAt: at('created_at').notNull(),
  },
  (t) => [
    unique('store_purchases_store_purchase_token_key').on(t.store, t.purchaseToken),
    index('store_purchases_user_id_idx').on(t.userId),
    check('store_purchases_state_check', sql`${t.state} in ('purchased', 'pending', 'voided')`),
    check('store_purchases_store_check', sql`${t.store} in ('google_play', 'app_store')`),
  ],
);

/** Nguồn cấp quyền: `unique` trên đơn / giao dịch cửa hàng nên cấp quyền idempotent (Yêu cầu 1.4). */
export const entitlementGrants = pgTable(
  'entitlement_grants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entitlement: varchar('entitlement', { length: 32 }).notNull().default('no_ads'),
    userId: uuid('user_id').references(() => users.id),
    source: varchar('source', { length: 16 }).notNull(),
    orderId: uuid('order_id').references(() => orders.id),
    storePurchaseId: uuid('store_purchase_id').references(() => storePurchases.id),
    status: varchar('status', { length: 16 }).notNull().default('active'),
    grantedAt: at('granted_at').notNull(),
    revokedAt: at('revoked_at'),
    revokeReason: text('revoke_reason'),
  },
  (t) => [
    unique('entitlement_grants_order_id_key').on(t.orderId),
    unique('entitlement_grants_store_purchase_id_key').on(t.storePurchaseId),
    index('entitlement_grants_user_idx').on(t.userId, t.entitlement, t.status),
    check('entitlement_grants_source_check', sql`${t.source} in ('web_transfer', 'google_play', 'app_store', 'admin')`),
    check('entitlement_grants_status_check', sql`${t.status} in ('active', 'revoked')`),
  ],
);
