import { readFileSync } from 'node:fs';
import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { MIGRATIONS_DIR } from '../src/db/db.js';
import { testDbUrl } from './db-url.js';

const BILLING_TABLES = ['bank_transactions', 'entitlement_grants', 'orders', 'store_purchases', 'webhook_events'];

async function withClient<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: testDbUrl() });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

const tables = (client: pg.Client) =>
  client
    .query<{ table_name: string }>(
      `select table_name from information_schema.tables where table_schema = 'public' and table_name = any($1)
       order by table_name`,
      [BILLING_TABLES],
    )
    .then((r) => r.rows.map((row) => row.table_name));

describe('migration 0001_billing', () => {
  it('lên: đủ bảng, comment tiếng Việt, chỉ mục một phần; tomo_app không sửa / xoá được audit_logs', async () => {
    await withClient(async (client) => {
      expect(await tables(client)).toEqual(BILLING_TABLES);
      const comment = await client.query<{ c: string }>(`select obj_description('orders'::regclass) as c`);
      expect(comment.rows[0]!.c).toContain('Đơn chuyển khoản');
      const index = await client.query<{ indexdef: string }>(
        `select indexdef from pg_indexes where indexname = 'orders_one_open_per_user'`,
      );
      expect(index.rows[0]!.indexdef).toMatch(/UNIQUE.*WHERE/);
      const privileges = await client.query<{ u: boolean; d: boolean; i: boolean }>(
        `select has_table_privilege('tomo_app', 'audit_logs', 'UPDATE') as u,
                has_table_privilege('tomo_app', 'audit_logs', 'DELETE') as d,
                has_table_privilege('tomo_app', 'orders', 'INSERT') as i`,
      );
      expect(privileges.rows[0]).toEqual({ u: false, d: false, i: true });
    });
  });

  it('xuống: down/0001_billing.sql xoá hết bảng mua hàng (chạy trong giao dịch rồi hoàn tác)', async () => {
    const down = readFileSync(`${MIGRATIONS_DIR}/down/0001_billing.sql`, 'utf8');
    await withClient(async (client) => {
      await client.query('begin');
      try {
        for (const statement of down.split('--> statement-breakpoint')) await client.query(statement);
        expect(await tables(client)).toEqual([]);
      } finally {
        await client.query('rollback');
      }
      expect(await tables(client)).toEqual(BILLING_TABLES);
    });
  });
});
