import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  acknowledge: vi.fn(),
  list: vi.fn(),
  options: null as unknown,
  authOptions: null as unknown,
}));

vi.mock('@googleapis/androidpublisher', () => ({
  androidpublisher: (options: unknown) => {
    api.options = options;
    return {
      purchases: {
        products: { get: api.get, acknowledge: api.acknowledge },
        voidedpurchases: { list: api.list },
      },
    };
  },
  auth: {
    GoogleAuth: class {
      constructor(options: unknown) {
        api.authOptions = options;
      }
    },
  },
}));

const { createGooglePlayClient } = await import('./google-play.client.js');

const config = {
  packageName: 'vn.tomo.game',
  productId: 'no_ads',
  credentials: { type: 'service_account' },
  hmacKey: 'k'.repeat(32),
};

describe('client Google Play thật (bọc @googleapis/androidpublisher)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('xác thực tài khoản dịch vụ với scope androidpublisher', () => {
    createGooglePlayClient(config);
    expect(api.options).toMatchObject({ version: 'v3' });
    expect(api.authOptions).toEqual({
      credentials: config.credentials,
      scopes: ['https://www.googleapis.com/auth/androidpublisher'],
    });
  });

  it('getProduct: trả data; 400/404/410 → null; lỗi khác ném ra', async () => {
    const client = createGooglePlayClient(config);
    api.get.mockResolvedValueOnce({ data: { purchaseState: 0 } });
    expect(await client.getProduct('no_ads', 't')).toEqual({ purchaseState: 0 });
    expect(api.get).toHaveBeenCalledWith({ packageName: 'vn.tomo.game', productId: 'no_ads', token: 't' });
    api.get.mockRejectedValueOnce({ status: 410 });
    expect(await client.getProduct('no_ads', 't')).toBeNull();
    api.get.mockRejectedValueOnce({ response: { status: 404 } });
    expect(await client.getProduct('no_ads', 't')).toBeNull();
    // Lỗi khác (mạng, 401 / 403 quyền tài khoản dịch vụ): 503 cho app, không chuyển mã của Google
    api.get.mockRejectedValueOnce(new Error('mạng'));
    await expect(client.getProduct('no_ads', 't')).rejects.toMatchObject({
      code: 'google_play_unavailable',
      status: 503,
    });
    api.get.mockRejectedValueOnce({ status: 401 });
    await expect(client.getProduct('no_ads', 't')).rejects.toMatchObject({ status: 503 });
  });

  it('acknowledge và danh sách giao dịch bị huỷ (có / không trang tiếp)', async () => {
    const client = createGooglePlayClient(config);
    await client.acknowledge('no_ads', 't');
    expect(api.acknowledge).toHaveBeenCalledWith({
      packageName: 'vn.tomo.game',
      productId: 'no_ads',
      token: 't',
      requestBody: {},
    });
    api.list.mockResolvedValueOnce({
      data: { voidedPurchases: [{ purchaseToken: 'a' }], tokenPagination: { nextPageToken: 'p2' } },
    });
    expect(await client.listVoided(5)).toEqual({ items: [{ purchaseToken: 'a' }], nextPageToken: 'p2' });
    expect(api.list).toHaveBeenLastCalledWith({
      packageName: 'vn.tomo.game',
      startTime: '5',
      type: 0,
      maxResults: 1000,
    });
    api.list.mockResolvedValueOnce({ data: {} });
    expect(await client.listVoided(5, 'p2')).toEqual({ items: [], nextPageToken: null });
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ token: 'p2' }));
  });
});
