import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import {
  authIdentities,
  bankTransactions,
  entitlementGrants,
  orders,
  progressDocs,
  sessions,
  storePurchases,
  users,
} from './schema.js';

describe('lược đồ', () => {
  it('bảng con trỏ về users và xoá theo tài khoản (CC-16)', () => {
    for (const table of [authIdentities, sessions, progressDocs]) {
      const [fk] = getTableConfig(table).foreignKeys;
      expect(fk!.onDelete).toBe('cascade');
      expect(getTableConfig(fk!.reference().foreignTable).name).toBe(getTableConfig(users).name);
    }
  });

  it('bảng mua hàng không xoá dây chuyền theo tài khoản (giữ cho kế toán, hook đặt user_id = null)', () => {
    const targets = [orders, bankTransactions, storePurchases, entitlementGrants].flatMap((table) =>
      getTableConfig(table).foreignKeys.map((fk) => {
        expect(fk.onDelete ?? 'no action').toBe('no action');
        return getTableConfig(fk.reference().foreignTable).name;
      }),
    );
    expect(targets.sort()).toEqual(['orders', 'orders', 'store_purchases', 'users', 'users', 'users']);
  });
});
