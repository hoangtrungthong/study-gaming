import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { z } from 'zod';
import type { BillingConfig } from './config.js';

/** Một khoản tiền vào đã đọc từ webhook (chỉ tiền vào, đúng tài khoản nhận). */
export interface BankTxInput {
  provider: string;
  externalId: string;
  amount: number;
  /** Nội dung chuyển khoản cắt 140 ký tự (CC-23). */
  content: string | null;
  /** Mã thanh toán dịch vụ đã nhận diện (SePay `code`), có thể trống. */
  code: string | null;
  bankRef: string | null;
  transactionAt: Date;
}

/** Kết quả đọc thân webhook: danh sách tiền vào cần ghi, hoặc thân sai định dạng. */
export type ParsedFeed = { ok: true; items: BankTxInput[]; externalId: string | null } | { ok: false };

/** Một dịch vụ đọc biến động số dư (design §3.5). Thêm Casso sau chỉ cần một driver mới (CC-1). */
export interface BankFeedDriver {
  readonly key: string;
  enabled(): boolean;
  /** Xác thực trước khi đọc nội dung (Yêu cầu 3.1). */
  authorize(req: Request): boolean;
  parse(body: unknown): ParsedFeed;
  /** Phản hồi thành công theo định dạng dịch vụ mong đợi (Yêu cầu 3.6). */
  success(): { status: number; body: unknown };
}

const CONTENT_MAX = 140;

/** So sánh hằng thời gian: băm SHA-256 trước để hai chuỗi cùng độ dài (design §3.9). */
export function sameSecret(given: string, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();
  return timingSafeEqual(digest(given), digest(expected));
}

/** Giờ SePay gửi (`2026-12-01 14:02:37`) là giờ Việt Nam. */
export function parseSepayTime(value: string): Date | null {
  const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/.exec(value.trim());
  const date = match ? new Date(`${match[1]}T${match[2]}+07:00`) : new Date(Number.NaN);
  return Number.isNaN(date.getTime()) ? null : date;
}

const text = (max: number) =>
  z
    .string()
    .nullish()
    .transform((value) => (value ? value.slice(0, max) : null));

/** Thân webhook SePay (https://docs.sepay.vn/tich-hop-webhooks.html). Trường thừa bị bỏ, không lưu. */
const sepayBody = z.object({
  id: z.union([z.number().int(), z.string().regex(/^\d{1,30}$/)]).transform(String),
  transactionDate: z.string(),
  accountNumber: z.string().nullish(),
  code: text(32),
  content: text(CONTENT_MAX),
  transferType: z.string(),
  // Cột `amount` là integer: số quá lớn là thân sai (400), không để CSDL báo lỗi kèm tham số câu lệnh
  transferAmount: z.number().int().nonnegative().max(2_000_000_000),
  referenceCode: text(64),
});

/**
 * SePay (CC-1, CC-2): `Authorization: Apikey <khoá>`, danh sách IP tuỳ chọn. Chỉ nhận tiền vào (`transferType = in`), số tiền
 * > 0, vào đúng tài khoản cấu hình; khoản khác trả thành công nhưng bỏ qua (Yêu cầu 3.2).
 */
export class SepayDriver implements BankFeedDriver {
  readonly key = 'sepay';

  constructor(private readonly config: BillingConfig) {}

  enabled(): boolean {
    return this.config.sepay !== null;
  }

  authorize(req: Request): boolean {
    const sepay = this.config.sepay!;
    if (sepay.ipAllowlist.length > 0 && !sepay.ipAllowlist.includes(req.ip ?? '')) return false;
    return sameSecret(req.headers.authorization ?? '', `Apikey ${sepay.apiKey}`);
  }

  parse(body: unknown): ParsedFeed {
    const parsed = sepayBody.safeParse(body);
    if (!parsed.success) return { ok: false };
    const tx = parsed.data;
    const at = parseSepayTime(tx.transactionDate);
    if (!at) return { ok: false };
    const ours = tx.accountNumber === this.config.bank!.accountNo;
    if (tx.transferType !== 'in' || tx.transferAmount <= 0 || !ours) {
      return { ok: true, items: [], externalId: tx.id };
    }
    return {
      ok: true,
      externalId: tx.id,
      items: [
        {
          provider: this.key,
          externalId: tx.id,
          amount: tx.transferAmount,
          content: tx.content,
          code: tx.code,
          bankRef: tx.referenceCode,
          transactionAt: at,
        },
      ],
    };
  }

  success() {
    return { status: 200, body: { success: true } };
  }
}
