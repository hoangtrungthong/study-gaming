import type { BillingConfig } from './config.js';

export interface WebPrice {
  /** Số tiền phải trả, đồng VND. */
  amount: number;
  /** Giá gốc (gạch ngang khi đang giá ra mắt). */
  listPrice: number;
  kind: 'standard' | 'launch';
  /** Hết giá ra mắt lúc nào (ISO); `null` khi không có giá ra mắt. */
  launchUntil: string | null;
}

/** Giá web lúc `now` (CC-6): trong khung `[from, until)` thì giá ra mắt. Giá chốt vào đơn lúc tạo, giữ suốt hạn đơn. */
export function webPrice(config: Pick<BillingConfig, 'priceWeb' | 'priceLaunch' | 'launch'>, now: Date): WebPrice {
  const { launch } = config;
  if (launch && now >= launch.from && now < launch.until && config.priceLaunch < config.priceWeb) {
    return {
      amount: config.priceLaunch,
      listPrice: config.priceWeb,
      kind: 'launch',
      launchUntil: launch.until.toISOString(),
    };
  }
  return { amount: config.priceWeb, listPrice: config.priceWeb, kind: 'standard', launchUntil: null };
}
