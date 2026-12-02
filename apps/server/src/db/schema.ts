import { sql } from 'drizzle-orm';
import {
  bigserial,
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

/** Cách đăng nhập gắn với tài khoản: Google (`sub`) hoặc email đã chuẩn hoá. */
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
    check('auth_identities_provider_check', sql`${t.provider} in ('google', 'email')`),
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
