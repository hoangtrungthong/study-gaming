import 'reflect-metadata';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { startOfDayVN } from './clock.js';
import { isValidEmail, maskEmail, normalizeEmail } from './email.js';
import { AllExceptionsFilter, AppError, toErrorBody } from './errors.js';
import { REDACT_PATHS } from './redact.js';
import { hmac, newToken, sameBytes, sha256 } from './secrets.js';
import { ZodValidationPipe } from './zod.pipe.js';

describe('email', () => {
  it('chuẩn hoá: bỏ khoảng trắng, NFC, chữ thường', () => {
    expect(normalizeEmail('  An.Nguyen@Gmail.COM ')).toBe('an.nguyen@gmail.com');
    expect(normalizeEmail('é@x.vn')).toBe('é@x.vn');
  });

  it('kiểm định dạng và độ dài ≤ 254', () => {
    expect(isValidEmail('a@b.vn')).toBe(true);
    expect(isValidEmail('a@b')).toBe(false);
    expect(isValidEmail('a b@c.vn')).toBe(false);
    expect(isValidEmail(`${'a'.repeat(250)}@b.vn`)).toBe(false);
  });

  it('che email để in', () => {
    expect(maskEmail('an@gmail.com')).toBe('a***@gmail.com');
    expect(maskEmail('khong-co-a-cong')).toBe('***');
  });
});

describe('startOfDayVN', () => {
  it('đầu ngày theo giờ Việt Nam (UTC+7)', () => {
    expect(startOfDayVN(new Date('2026-11-20T03:00:00Z')).toISOString()).toBe('2026-11-19T17:00:00.000Z');
    expect(startOfDayVN(new Date('2026-11-20T18:00:00Z')).toISOString()).toBe('2026-11-20T17:00:00.000Z');
  });
});

describe('secrets', () => {
  it('HMAC theo khoá; SHA-256; so sánh hằng thời gian; mã phiên 32 byte', () => {
    expect(hmac('k', 'a').equals(hmac('k', 'a'))).toBe(true);
    expect(hmac('k', 'a').equals(hmac('k2', 'a'))).toBe(false);
    expect(sha256('x')).toHaveLength(32);
    expect(sameBytes(Buffer.from('ab'), Buffer.from('ab'))).toBe(true);
    expect(sameBytes(Buffer.from('ab'), Buffer.from('abc'))).toBe(false);
    expect(newToken()).toMatch(/^[\w-]{43}$/);
    expect(newToken()).not.toBe(newToken());
  });
});

describe('lỗi', () => {
  it('AppError giữ mã, lời, trường thêm', () => {
    expect(toErrorBody(new AppError('x', 'Lời', 418, { n: 1 }))).toEqual({
      status: 418,
      body: { n: 1, code: 'x', message: 'Lời' },
    });
  });

  it('lỗi HTTP của Nest / Express có mã chung; lỗi lạ là 500 không lộ chi tiết', () => {
    expect(toErrorBody(new NotFoundException()).body.code).toBe('not_found');
    expect(toErrorBody(new BadRequestException()).status).toBe(400);
    expect(toErrorBody({ status: 413 }).body.code).toBe('payload_too_large');
    expect(toErrorBody({ status: 418 })).toEqual({
      status: 500,
      body: { code: 'internal_error', message: 'Máy chủ gặp lỗi. Thử lại sau.' },
    });
    expect(toErrorBody(null).status).toBe(500);
    expect(JSON.stringify(toErrorBody(new Error('bí mật')))).not.toContain('bí mật');
  });

  it('bộ lọc ghi log lỗi 500, trả JSON', () => {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const host = { switchToHttp: () => ({ getResponse: () => ({ status }) }) };
    const filter = new AllExceptionsFilter();
    const log = vi.spyOn((filter as unknown as { logger: { error: () => void } }).logger, 'error').mockReturnValue();
    filter.catch(new Error('hỏng'), host as never);
    filter.catch('chuỗi', host as never);
    filter.catch(new AppError('a', 'b', 400), host as never);
    expect(status).toHaveBeenCalledWith(500);
    expect(log).toHaveBeenCalledTimes(2);
    expect(json).toHaveBeenLastCalledWith({ code: 'a', message: 'b' });
  });
});

describe('ZodValidationPipe', () => {
  it('đúng thì trả dữ liệu đã kiểm; sai thì 400 kèm tên trường, không kèm giá trị', () => {
    const pipe = new ZodValidationPipe(z.object({ a: z.number(), b: z.object({ c: z.string() }) }));
    expect(pipe.transform({ a: 1, b: { c: 'x' } })).toEqual({ a: 1, b: { c: 'x' } });
    try {
      pipe.transform({ a: 'bi-mat', b: {} });
    } catch (error) {
      expect(error).toMatchObject({ code: 'validation_failed', status: 400, extra: { fields: ['a', 'b.c'] } });
      expect(JSON.stringify(error)).not.toContain('bi-mat');
    }
    expect(() => new ZodValidationPipe(z.string()).transform(1)).toThrow(
      expect.objectContaining({ extra: { fields: ['(body)'] } }),
    );
  });
});

describe('redact', () => {
  it('che header xác thực, cookie, email, mã, token, gói đồng bộ', () => {
    for (const path of ['req.headers.authorization', 'req.headers.cookie', '*.email', '*.code', '*.token', '*.docs']) {
      expect(REDACT_PATHS).toContain(path);
    }
  });
});
