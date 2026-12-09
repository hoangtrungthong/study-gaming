import { Catch, HttpException, Logger, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';

/** Lỗi nghiệp vụ trả cho máy khách dạng `{ code, message, ...extra }` (Yêu cầu 1.6). `message` tiếng Việt ngắn. */
export class AppError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/** Mã lỗi cho lỗi HTTP của Nest / Express (không phải `AppError`). */
const HTTP_CODES: Record<number, [string, string]> = {
  400: ['bad_request', 'Yêu cầu không hợp lệ.'],
  401: ['unauthenticated', 'Cần đăng nhập.'],
  403: ['forbidden', 'Không có quyền.'],
  404: ['not_found', 'Không tìm thấy.'],
  413: ['payload_too_large', 'Dữ liệu gửi lên quá lớn.'],
  429: ['rate_limited', 'Thử lại sau ít phút.'],
};

export interface ErrorBody {
  status: number;
  body: { code: string; message: string } & Record<string, unknown>;
}

function statusOf(error: unknown): number {
  if (error instanceof HttpException) return error.getStatus();
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : 500;
}

/** Đổi mọi lỗi thành thân `{ code, message }`; không bao giờ trả stack trace. Lỗi lạ là 500 `internal_error`. */
export function toErrorBody(error: unknown): ErrorBody {
  if (error instanceof AppError) {
    return { status: error.status, body: { ...error.extra, code: error.code, message: error.message } };
  }
  const known = HTTP_CODES[statusOf(error)];
  if (!known) return { status: 500, body: { code: 'internal_error', message: 'Máy chủ gặp lỗi. Thử lại sau.' } };
  return { status: statusOf(error), body: { code: known[0], message: known[1] } };
}

/**
 * Dòng log của lỗi 500. Lỗi câu lệnh của drizzle ghi cả tham số (`params: …`) vào message — có thể là nội dung chuyển khoản,
 * token, email (AGENTS.md 2.7): chỉ ghi mã lỗi PostgreSQL và câu lệnh, bỏ tham số.
 */
export function logLine(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  if (error.name === 'DrizzleQueryError' || /^Failed query:/.test(error.message)) {
    const code = (error.cause as { code?: unknown } | undefined)?.code;
    const query = (error as { query?: unknown }).query;
    return `Lỗi CSDL ${typeof code === 'string' ? code : 'không rõ mã'}: ${typeof query === 'string' ? query : '(câu lệnh)'}`;
  }
  return error.stack ?? error.message;
}

/** Bộ lọc lỗi toàn cục. Lỗi 500 ghi log stack (không có thân yêu cầu, không có dữ liệu người dùng). */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(error: unknown, host: ArgumentsHost): void {
    const { status, body } = toErrorBody(error);
    if (status >= 500) this.logger.error(logLine(error));
    host.switchToHttp().getResponse<Response>().status(status).json(body);
  }
}
