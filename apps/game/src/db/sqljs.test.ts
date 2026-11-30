import { describe, expect, it, vi } from 'vitest';
import { openSqlJs } from './sqljs';

describe('openSqlJs', () => {
  it('ghi rồi đọc lại được, có số dòng đổi và mã dòng mới', async () => {
    const db = await openSqlJs();
    await db.run('CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT)');
    expect(await db.run('INSERT INTO t (name) VALUES (?)', ['a'])).toEqual({ changes: 1, lastId: 1 });
    await db.run('INSERT INTO t (name) VALUES (?)', ['b']);
    expect(await db.all('SELECT name FROM t ORDER BY id')).toEqual([{ name: 'a' }, { name: 'b' }]);
    expect(await db.get<{ name: string }>('SELECT name FROM t WHERE id = ?', [2])).toEqual({ name: 'b' });
    expect(await db.get('SELECT name FROM t WHERE id = ?', [9])).toBeNull();
    expect((await db.run('UPDATE t SET name = ?', ['c'])).changes).toBe(2);
  });

  it('câu SQL sai thì báo lỗi', async () => {
    const db = await openSqlJs();
    await expect(db.all('SELECT * FROM missing')).rejects.toThrow(/no such table/);
  });

  it('mở lại từ file đã xuất thì còn dữ liệu', async () => {
    let exportFile: (() => Uint8Array) | undefined;
    const db = await openSqlJs({ onChange: (fn) => (exportFile = fn) });
    await db.run('CREATE TABLE t (v TEXT)');
    await db.run("INSERT INTO t VALUES ('giữ')");
    const reopened = await openSqlJs({ data: exportFile!() });
    expect(await reopened.all('SELECT v FROM t')).toEqual([{ v: 'giữ' }]);
  });

  it('giao dịch: báo thay đổi một lần khi chốt, lồng nhau nhập vào giao dịch ngoài', async () => {
    const onChange = vi.fn();
    const db = await openSqlJs({ onChange });
    await db.run('CREATE TABLE t (v INTEGER)');
    onChange.mockClear();
    const result = await db.transaction(async () => {
      await db.run('INSERT INTO t VALUES (1)');
      await db.transaction(async () => db.run('INSERT INTO t VALUES (2)'));
      return 'xong';
    });
    expect(result).toBe('xong');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(await db.all('SELECT v FROM t')).toHaveLength(2);
  });

  it('giao dịch lỗi thì hoàn tác hết, không báo thay đổi', async () => {
    const onChange = vi.fn();
    const db = await openSqlJs({ onChange });
    await db.run('CREATE TABLE t (v INTEGER)');
    onChange.mockClear();
    await expect(
      db.transaction(async () => {
        await db.run('INSERT INTO t VALUES (1)');
        throw new Error('hỏng');
      }),
    ).rejects.toThrow('hỏng');
    expect(onChange).not.toHaveBeenCalled();
    expect(await db.all('SELECT v FROM t')).toEqual([]);
    // Sau khi hoàn tác vẫn mở giao dịch mới được
    await db.transaction(async () => db.run('INSERT INTO t VALUES (3)'));
    expect(await db.all('SELECT v FROM t')).toEqual([{ v: 3 }]);
  });

  it('close giải phóng DB: dùng tiếp thì báo lỗi', async () => {
    const db = await openSqlJs();
    await db.run('CREATE TABLE t (v INTEGER)');
    db.close();
    await expect(db.all('SELECT v FROM t')).rejects.toThrow();
  });

  it('có wasmUrl thì sql.js tải .wasm từ URL đó (trình duyệt dùng URL trong precache)', async () => {
    const real = await (await import('sql.js')).default();
    const init = vi.fn(async (config?: { locateFile?: (file: string) => string }) => {
      expect(config?.locateFile?.('sql-wasm.wasm')).toBe('/assets/sql-wasm-abc.wasm');
      return real;
    });
    vi.resetModules();
    vi.doMock('sql.js', () => ({ default: init }));
    const fresh = await import('./sqljs');
    const db = await fresh.openSqlJs({ wasmUrl: '/assets/sql-wasm-abc.wasm' });
    expect(await db.get('SELECT 1 AS one')).toEqual({ one: 1 });
    expect(init).toHaveBeenCalledTimes(1);
    vi.doUnmock('sql.js');
  });
});
