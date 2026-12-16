import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { mount } from '@vue/test-utils';
import { AD_HINT_REWARD } from '@study/content';
import { adActivity, currentAdScreen, pushAdScreen, resetAdActivity, useAdScreen } from './activity';
import { GRANTS_KEY, MAX_GRANT_IDS, createRewards, rewards } from './rewards';
import { ENTITLEMENT_KEY, entitlement, readStoredEntitlement } from '../billing/entitlement';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: vi.fn((k: string, v: string) => void data.set(k, v)),
  };
}

afterEach(() => resetAdActivity());

describe('rewards.grant', () => {
  it('+3 Đèn Pin vào kho của hồ sơ; hồi chậu hoa không cộng gì ở đây; nhân đôi ghi đồ thưởng của vùng', async () => {
    const addHints = vi.fn(async () => {});
    const addRegionBonus = vi.fn(async () => {});
    const r = createRewards({ storage: memoryStorage(), addHints, addRegionBonus });
    expect(await r.grant('hint', 'a')).toBe(true);
    expect(addHints).toHaveBeenCalledWith(AD_HINT_REWARD);
    expect(await r.grant('revive', 'b', 'm1')).toBe(true);
    expect(addRegionBonus).not.toHaveBeenCalled();
    expect(await r.grant('doubleDecor', 'c', 'en-r1')).toBe(true);
    expect(addRegionBonus).toHaveBeenCalledWith('en-r1');
    expect(addHints).toHaveBeenCalledTimes(1);
  });

  it('nhân đôi thiếu mã vùng hoặc ghi đồ lỗi: ném lỗi, mã lượt chưa bị dùng, thử lại cùng mã vẫn cộng', async () => {
    const storage = memoryStorage();
    const addRegionBonus = vi.fn(async () => {});
    addRegionBonus.mockRejectedValueOnce(new Error('db'));
    const r = createRewards({ storage, addHints: async () => {}, addRegionBonus });
    await expect(r.grant('doubleDecor', 'd')).rejects.toThrow('Thiếu mã vùng');
    await expect(r.grant('doubleDecor', 'd', 'en-r1')).rejects.toThrow('db');
    expect(storage.data.get(GRANTS_KEY)).toBeUndefined();
    expect(await r.grant('doubleDecor', 'd', 'en-r1')).toBe(true);
    expect(await r.grant('doubleDecor', 'd', 'en-r1')).toBe(false);
    expect(addRegionBonus).toHaveBeenCalledTimes(2);
  });

  it('cộng Đèn Pin lỗi thì mã lượt chưa bị dùng: thử lại cùng mã vẫn cộng; hai lần cùng lúc chỉ cộng một', async () => {
    const storage = memoryStorage();
    const addHints = vi.fn(async () => {});
    addHints.mockRejectedValueOnce(new Error('db'));
    const r = createRewards({ storage, addHints, addRegionBonus: async () => {} });
    await expect(r.grant('hint', 'x')).rejects.toThrow('db');
    expect(storage.data.get(GRANTS_KEY)).toBeUndefined();
    const [a, b] = await Promise.all([r.grant('hint', 'x'), r.grant('hint', 'x')]);
    expect([a, b]).toEqual([true, false]);
    expect(addHints).toHaveBeenCalledTimes(2);
    expect(JSON.parse(storage.data.get(GRANTS_KEY)!)).toEqual(['x']);
  });

  it('cùng mã lượt chỉ cộng một lần, kể cả sau khi mở lại app; chỉ giữ 50 mã gần nhất', async () => {
    const storage = memoryStorage();
    const addHints = vi.fn(async () => {});
    const r = createRewards({ storage, addHints, addRegionBonus: async () => {} });
    expect(await r.grant('hint', 'x')).toBe(true);
    expect(await r.grant('hint', 'x')).toBe(false);
    expect(await createRewards({ storage, addHints, addRegionBonus: async () => {} }).grant('hint', 'x')).toBe(false);
    for (let i = 0; i < MAX_GRANT_IDS; i++) await r.grant('revive', `n${i}`);
    const ids = JSON.parse(storage.data.get(GRANTS_KEY)!) as string[];
    expect(ids).toHaveLength(MAX_GRANT_IDS);
    expect(ids).not.toContain('x');
  });

  it('không đọc / ghi được kho thì vẫn chặn trùng trong phiên', async () => {
    const broken = {
      getItem: () => '{',
      setItem: () => {
        throw new Error('full');
      },
    };
    const r = createRewards({ storage: broken, addHints: async () => {}, addRegionBonus: async () => {} });
    expect(await r.grant('revive', 'a')).toBe(true);
    expect(await r.grant('revive', 'a')).toBe(false);
    const odd = createRewards({
      storage: memoryStorage({ [GRANTS_KEY]: '{"a":1}' }),
      addHints: async () => {},
      addRegionBonus: async () => {},
    });
    expect(await odd.grant('revive', 'a')).toBe(true);
    const none = createRewards({ storage: null, addHints: async () => {}, addRegionBonus: async () => {} });
    expect(await none.grant('revive', 'a')).toBe(true);
    expect(await none.grant('revive', 'a')).toBe(false);
  });

  it('bản mặc định cộng vào kho tiến độ (chưa có hồ sơ thì bỏ qua)', async () => {
    expect(await rewards.grant('hint', crypto.randomUUID())).toBe(true);
    // Chưa có hồ sơ: không ghi được đồ thưởng, lượt không bị tính
    await expect(rewards.grant('doubleDecor', crypto.randomUUID(), 'en-r1')).rejects.toThrow('Không ghi được');
  });
});

describe('activity', () => {
  it('lớp chồng lên màn nền, gỡ đúng lớp không theo thứ tự', () => {
    adActivity.base = 'island-map';
    const a = pushAdScreen('result');
    const b = pushAdScreen('parent');
    expect(currentAdScreen()).toBe('parent');
    a();
    expect(currentAdScreen()).toBe('parent');
    b();
    b();
    expect(currentAdScreen()).toBe('island-map');
  });

  it('useAdScreen trong component gỡ khi component bị gỡ; ngoài component trả hàm gỡ', () => {
    const C = defineComponent({
      setup() {
        useAdScreen('result');
        return () => h('div');
      },
    });
    const w = mount(C);
    expect(currentAdScreen()).toBe('result');
    w.unmount();
    expect(currentAdScreen()).toBe('home');
    const pop = useAdScreen('settings');
    expect(currentAdScreen()).toBe('settings');
    pop();
    expect(currentAdScreen()).toBe('home');
  });
});

describe('entitlement (chỗ nối của mvp-purchases)', () => {
  it('đọc noAds đã lưu; thiếu / hỏng / không có kho thì chưa có quyền', () => {
    const s = (v: string) => ({ getItem: (k: string) => (k === ENTITLEMENT_KEY ? v : null) });
    expect(readStoredEntitlement(s('{"noAds":true}'))).toEqual({ noAds: true });
    expect(readStoredEntitlement(s('{"noAds":"yes"}'))).toEqual({ noAds: false });
    expect(readStoredEntitlement(s('null'))).toEqual({ noAds: false });
    expect(readStoredEntitlement(s('{'))).toEqual({ noAds: false });
    expect(readStoredEntitlement(null)).toEqual({ noAds: false });
    expect(entitlement.value.noAds).toBe(false);
  });
});

describe('safeLocalStorage', () => {
  it('trả localStorage; trình duyệt chặn thì null', async () => {
    const { safeLocalStorage } = await import('./storage');
    expect(safeLocalStorage()).toBe(globalThis.localStorage);
    const spy = vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(safeLocalStorage()).toBeNull();
    spy.mockRestore();
  });
});
