import type { Db } from './types';

/**
 * Các bước chuyển phiên bản DB, theo thứ tự; phần tử thứ n đưa DB lên phiên bản n + 1 (design §3.3).
 * Đã phát hành thì không sửa bước cũ (máy người chơi đã chạy), chỉ thêm bước mới ở cuối.
 */
const MIGRATIONS: readonly (readonly string[])[] = [
  [
    // Trạng thái riêng của máy (DeviceStateV1, JSON): luôn đúng một dòng
    'CREATE TABLE device_state (id INTEGER PRIMARY KEY CHECK (id = 1), doc TEXT NOT NULL)',
    // Gói tiến độ (ProgressDocV1, JSON) — một dòng mỗi hồ sơ, lưu nguyên gói vì là đơn vị đồng bộ với máy chủ
    'CREATE TABLE progress (profile_id TEXT PRIMARY KEY, doc TEXT NOT NULL, updated_at TEXT NOT NULL)',
    // Bản gốc không đọc được, giữ lại để không mất dữ liệu (Yêu cầu 8.2); một hồ sơ có thể hỏng nhiều lần
    'CREATE TABLE progress_corrupt (profile_id TEXT NOT NULL, raw TEXT NOT NULL, saved_at TEXT NOT NULL)',
  ],
];

export const SCHEMA_VERSION = MIGRATIONS.length;

/** Phiên bản DB hiện tại; 0 khi DB trống */
export async function schemaVersion(db: Db): Promise<number> {
  return (await db.get<{ version: number }>('SELECT version FROM schema_version'))?.version ?? 0;
}

/**
 * Đưa DB lên phiên bản mới nhất; chạy mỗi lần mở DB. Mỗi bước một giao dịch: lỗi giữa chừng thì DB ở phiên bản trước.
 * DB của bản game mới hơn (phiên bản lớn hơn) thì để nguyên. DB đã ở bản mới nhất thì không ghi gì (một lần ghi thừa sẽ
 * làm lớp DB tưởng có thay đổi cần lưu cả file).
 */
export async function migrate(db: Db): Promise<void> {
  const hasVersion = await db.get("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_version'");
  if (!hasVersion) await db.run('CREATE TABLE schema_version (version INTEGER NOT NULL)');
  for (let version = await schemaVersion(db); version < SCHEMA_VERSION; version++) {
    const step = MIGRATIONS[version]!;
    await db.transaction(async () => {
      for (const sql of step) await db.run(sql);
      await db.run('DELETE FROM schema_version');
      await db.run('INSERT INTO schema_version (version) VALUES (?)', [version + 1]);
    });
  }
}
