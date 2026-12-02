import { describe, expect, it } from 'vitest';
import { migrate } from '../db/schema';
import { openSqlJs } from '../db/sqljs';
import {
  EMPTY_ACCOUNT,
  addOutbox,
  clearOutbox,
  copyAccountTables,
  readAccount,
  readOutbox,
  removeOutbox,
  writeAccount,
} from './state';

const NOW = new Date('2026-11-20T08:00:00Z');
const fresh = async () => {
  const db = await openSqlJs();
  await migrate(db);
  return db;
};

describe('account_state', () => {
  it('chưa có dòng thì là khách; ghi rồi đọc lại; lỗi lạ đọc thành null', async () => {
    const db = await fresh();
    expect(await readAccount(db)).toEqual(EMPTY_ACCOUNT);
    const row = { userId: 'u1', emailMasked: 'a***@b.vn', lastSyncAt: NOW.toISOString(), syncError: 'reauth' as const };
    await writeAccount(db, row, NOW);
    expect(await readAccount(db)).toEqual(row);
    await writeAccount(db, { ...row, syncError: 'newer' }, NOW);
    expect((await readAccount(db)).syncError).toBe('newer');
    await db.run("UPDATE account_state SET sync_error = 'lạ'");
    expect((await readAccount(db)).syncError).toBeNull();
  });
});

describe('sync_outbox', () => {
  it('thêm không trùng, đọc theo thứ tự, bỏ một, xoá hết', async () => {
    const db = await fresh();
    await addOutbox(db, 'p2', NOW);
    await addOutbox(db, 'p1', NOW);
    await addOutbox(db, 'p2', NOW);
    expect(await readOutbox(db)).toEqual(['p2', 'p1']);
    await removeOutbox(db, 'p2');
    expect(await readOutbox(db)).toEqual(['p1']);
    await clearOutbox(db);
    expect(await readOutbox(db)).toEqual([]);
  });
});

describe('copyAccountTables', () => {
  it('file thắng; giống nhau thì không ghi; file của bản cũ chưa có bảng thì giữ nguyên', async () => {
    const file = await fresh();
    const tab = await fresh();
    await writeAccount(file, { ...EMPTY_ACCOUNT, userId: 'u1' }, NOW);
    await addOutbox(file, 'p1', NOW);
    await addOutbox(tab, 'p9', NOW);
    await copyAccountTables(file, tab);
    expect((await readAccount(tab)).userId).toBe('u1');
    expect(await readOutbox(tab)).toEqual(['p1']);

    let writes = 0;
    const counted = {
      ...tab,
      run: (sql: string, params?: (string | number | null)[]) => (writes++, tab.run(sql, params)),
    };
    await copyAccountTables(file, counted);
    expect(writes).toBe(0);

    const old = await openSqlJs();
    await copyAccountTables(old, tab);
    expect((await readAccount(tab)).userId).toBe('u1');
  });
});
