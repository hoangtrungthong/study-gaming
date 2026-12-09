import { describe, expect, it } from 'vitest';
import { migrate } from '../db/schema';
import { openSqlJs } from '../db/sqljs';
import { copyAccountTables } from '../account/state';
import {
  EMPTY_ENTITLEMENT,
  copyEntitlementRow,
  parseEntitlement,
  readEntitlementRow,
  writeEntitlementRow,
} from './entitlementDb';
import { countdown, money, readSavedOrder, saveOrder, ORDER_KEY } from './order';

const fresh = async () => {
  const db = await openSqlJs();
  await migrate(db);
  return db;
};
const DOC = {
  account: { userId: 'u1', noAds: true, sources: ['google_play' as const], purchaseAccountId: 'p', checkedAt: 'c' },
  storeOwned: true,
  storeTokens: [{ productId: 'no_ads', purchaseToken: 't' }],
};

describe('entitlement_state (SQLite)', () => {
  it('đọc JSON hỏng / thiếu trường thì chưa có quyền; bỏ nguồn lạ, token hỏng', () => {
    expect(parseEntitlement(null)).toEqual(EMPTY_ENTITLEMENT);
    expect(parseEntitlement('{')).toEqual(EMPTY_ENTITLEMENT);
    expect(parseEntitlement('"x"')).toEqual(EMPTY_ENTITLEMENT);
    expect(
      parseEntitlement(
        JSON.stringify({
          account: { userId: 5, noAds: 'yes', sources: ['admin', 'lạ'], purchaseAccountId: 1 },
          storeOwned: 'true',
          storeTokens: [{ productId: 'a', purchaseToken: 'b' }, { productId: 1 }, null],
        }),
      ),
    ).toEqual({
      account: { userId: null, noAds: false, sources: ['admin'], purchaseAccountId: null, checkedAt: null },
      storeOwned: false,
      storeTokens: [{ productId: 'a', purchaseToken: 'b' }],
    });
    expect(parseEntitlement(JSON.stringify({ account: { sources: 'x' } })).account?.sources).toEqual([]);
  });

  it('ghi rồi đọc lại; DB bản cũ chưa có bảng thì null', async () => {
    const db = await fresh();
    expect(await readEntitlementRow(db)).toBeNull();
    await writeEntitlementRow(db, DOC, new Date());
    expect(await readEntitlementRow(db)).toEqual(DOC);
    expect(await readEntitlementRow(await openSqlJs())).toBeNull();
  });

  it('chép từ file mới nhất sang tab (cùng bảng tài khoản); giống nhau thì không ghi; file không có dòng thì giữ', async () => {
    const file = await fresh();
    const tab = await fresh();
    await writeEntitlementRow(tab, { ...EMPTY_ENTITLEMENT, storeOwned: true }, new Date());
    await copyEntitlementRow(file, tab);
    expect((await readEntitlementRow(tab))?.storeOwned).toBe(true);
    await writeEntitlementRow(file, DOC, new Date());
    await copyAccountTables(file, tab);
    expect(await readEntitlementRow(tab)).toEqual(DOC);
    let writes = 0;
    const counted = { ...tab, run: (sql: string, p?: (string | number | null)[]) => (writes++, tab.run(sql, p)) };
    await copyEntitlementRow(file, counted);
    expect(writes).toBe(0);
  });
});

describe('đơn lưu trên máy (design §6)', () => {
  const order = (status: string) => ({ code: 'TOMO123456', status, expiresAt: '2026-12-02T00:00:00Z' });

  it('chỉ lưu đơn còn mở; hỏng / không có kho thì null; lỗi ghi bỏ qua', () => {
    saveOrder(order('pending') as never);
    expect(readSavedOrder()?.code).toBe('TOMO123456');
    saveOrder(order('paid') as never);
    expect(localStorage.getItem(ORDER_KEY)).toBeNull();
    localStorage.setItem(ORDER_KEY, '{');
    expect(readSavedOrder()).toBeNull();
    localStorage.setItem(ORDER_KEY, JSON.stringify(order('expired')));
    expect(readSavedOrder()).toBeNull();
    expect(readSavedOrder(null)).toBeNull();
    const full = {
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    expect(() => saveOrder(order('pending') as never, full)).not.toThrow();
    saveOrder(order('pending') as never, null);
  });

  it('định dạng tiền và đồng hồ đếm hạn', () => {
    expect(money(59000)).toBe(`${(59000).toLocaleString('vi-VN')} đ`);
    const at = Date.parse('2026-12-01T00:00:00Z');
    expect(countdown('2026-12-02T00:00:00Z', at)).toBe('24:00:00');
    expect(countdown('2026-12-01T01:02:03Z', at)).toBe('01:02:03');
    expect(countdown('2026-11-30T00:00:00Z', at)).toBe('00:00:00');
  });
});
