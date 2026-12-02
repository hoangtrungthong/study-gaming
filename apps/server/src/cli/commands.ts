import { and, eq, lt } from 'drizzle-orm';
import { DAY } from '../common/clock.js';
import { maskEmail, normalizeEmail } from '../common/email.js';
import { openDb, runMigrations, type Database } from '../db/db.js';
import { auditLogs, sessions, users } from '../db/schema.js';

/** Nhật ký giữ 2 năm (CC-17). */
export const AUDIT_RETENTION_MS = 2 * 365 * DAY;

export interface CliIo {
  env: Record<string, string | undefined>;
  out: (line: string) => void;
  err: (line: string) => void;
  now?: () => Date;
}

const USAGE = [
  'Lệnh:',
  '  migrate                 áp migration (DATABASE_URL_MIGRATE) và cấp quyền cho tomo_app',
  '  admin:grant <email>     gán quyền quản trị (tài khoản phải đăng nhập ít nhất một lần)',
  '  admin:revoke <email>    bỏ quyền quản trị, thu hồi phiên quản trị',
  '  admin:list              danh sách quản trị viên (email đã che)',
  '  audit:prune             xoá audit_logs quá 2 năm (DATABASE_URL_MIGRATE)',
].join('\n');

const adminEmails = (env: CliIo['env']) =>
  (env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((email) => normalizeEmail(email))
    .filter(Boolean);

async function setRole(db: Database, io: CliIo, rawEmail: string, role: 'admin' | 'user'): Promise<number> {
  const email = normalizeEmail(rawEmail);
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user) {
    io.err('Không có tài khoản này. Tài khoản phải đăng nhập ít nhất một lần.');
    return 1;
  }
  await db.transaction(async (tx) => {
    await tx.update(users).set({ role }).where(eq(users.id, user.id));
    if (role === 'user') {
      await tx
        .update(sessions)
        .set({ revokedAt: io.now?.() ?? new Date() })
        .where(and(eq(sessions.userId, user.id), eq(sessions.client, 'admin')));
    }
    await tx.insert(auditLogs).values({
      actor: 'system:cli',
      action: role === 'admin' ? 'admin.role.grant' : 'admin.role.revoke',
      targetType: 'user',
      targetId: user.id,
      before: { role: user.role },
      after: { role },
    });
  });
  io.out(`${role === 'admin' ? 'Đã gán' : 'Đã bỏ'} quyền quản trị: ${maskEmail(email)}`);
  if (role === 'admin' && !adminEmails(io.env).includes(email)) {
    io.out('Lưu ý: email này chưa có trong ADMIN_EMAILS nên chưa đăng nhập quản trị được.');
  }
  return 0;
}

async function listAdmins(db: Database, io: CliIo): Promise<number> {
  const rows = await db.select({ email: users.email }).from(users).where(eq(users.role, 'admin'));
  if (rows.length === 0) io.out('Chưa có quản trị viên nào.');
  const allowed = adminEmails(io.env);
  for (const { email } of rows) {
    io.out(`${maskEmail(email)}${allowed.includes(email) ? '' : '  (chưa có trong ADMIN_EMAILS)'}`);
  }
  return 0;
}

/** Chạy một lệnh vận hành (design §2.4); trả mã thoát. Không bao giờ in email đầy đủ. */
export async function runCli(args: string[], io: CliIo): Promise<number> {
  const [command, arg] = args;
  const ownerUrl = io.env.DATABASE_URL_MIGRATE ?? io.env.DATABASE_URL;
  if (command === 'migrate' || command === 'audit:prune') {
    if (!ownerUrl) {
      io.err('Thiếu biến DATABASE_URL_MIGRATE.');
      return 2;
    }
    if (command === 'migrate') {
      await runMigrations(ownerUrl);
      io.out('Đã áp migration.');
      return 0;
    }
    const { db, pool } = openDb(ownerUrl, 1);
    try {
      const cutoff = new Date((io.now?.() ?? new Date()).getTime() - AUDIT_RETENTION_MS);
      const result = await db.delete(auditLogs).where(lt(auditLogs.createdAt, cutoff));
      io.out(`Đã xoá ${result.rowCount ?? 0} dòng audit_logs quá 2 năm.`);
      return 0;
    } finally {
      await pool.end();
    }
  }
  const admin = { 'admin:grant': 'admin', 'admin:revoke': 'user' } as const;
  if (command !== 'admin:list' && !(command && command in admin && arg)) {
    io.err(USAGE);
    return 2;
  }
  if (!io.env.DATABASE_URL) {
    io.err('Thiếu biến DATABASE_URL.');
    return 2;
  }
  const { db, pool } = openDb(io.env.DATABASE_URL, 1);
  try {
    if (command === 'admin:list') return await listAdmins(db, io);
    return await setRole(db, io, arg!, admin[command as keyof typeof admin]);
  } finally {
    await pool.end();
  }
}
