import type { Env } from '../../config/env.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Cách gửi thư (CC-9): Resend khi chạy thật, Mailpit khi phát triển / E2E, bộ nhớ trong unit / API test. */
export interface MailDriver {
  /** `false` khi thiếu cấu hình (vd. chưa có `RESEND_API_KEY`): đăng nhập email trả 503 `email_login_unavailable`. */
  readonly available: boolean;
  send(message: MailMessage): Promise<void>;
}

/** Gửi thư lỗi. Thông báo không chứa địa chỉ người nhận hay nội dung thư. */
export class MailError extends Error {
  constructor(status: number) {
    super(`Gửi thư lỗi (HTTP ${status})`);
    this.name = 'MailError';
  }
}

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{
  ok: boolean;
  status: number;
}>;

/** `Tomo <no-reply@x.vn>` → tên và địa chỉ. */
export function parseFrom(from: string): { name: string; email: string } {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  return match ? { name: match[1]!, email: match[2]! } : { name: '', email: from.trim() };
}

/** HTTP API của Resend (`POST /emails`), không dùng SDK. */
export class ResendDriver implements MailDriver {
  readonly available: boolean;

  constructor(
    private readonly apiKey: string | undefined,
    private readonly from: string,
    private readonly fetcher: FetchLike = fetch,
  ) {
    this.available = !!apiKey;
  }

  async send(message: MailMessage): Promise<void> {
    const res = await this.fetcher('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: this.from, to: [message.to], ...pick(message) }),
    });
    if (!res.ok) throw new MailError(res.status);
  }
}

const pick = ({ subject, text, html }: MailMessage) => ({ subject, text, html });

/** Hộp thư thử Mailpit (`POST /api/v1/send`): xem thư ở giao diện web của Mailpit, Playwright đọc mã qua API. */
export class MailpitDriver implements MailDriver {
  readonly available = true;

  constructor(
    private readonly url: string,
    private readonly from: string,
    private readonly fetcher: FetchLike = fetch,
  ) {}

  async send(message: MailMessage): Promise<void> {
    const from = parseFrom(this.from);
    const res = await this.fetcher(`${this.url.replace(/\/$/, '')}/api/v1/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        From: { Email: from.email, Name: from.name },
        To: [{ Email: message.to }],
        Subject: message.subject,
        Text: message.text,
        HTML: message.html,
      }),
    });
    if (!res.ok) throw new MailError(res.status);
  }
}

/** Giữ thư trong bộ nhớ (test). `fail` bật thì lần gửi sau báo lỗi. */
export class MemoryMailDriver implements MailDriver {
  readonly available = true;
  readonly sent: MailMessage[] = [];
  fail = false;

  async send(message: MailMessage): Promise<void> {
    if (this.fail) throw new MailError(500);
    this.sent.push(message);
  }

  /** Mã 6 số trong thư gần nhất gửi tới `to`. */
  lastCode(to: string): string | undefined {
    const message = this.sent.filter((m) => m.to === to).at(-1);
    return message ? /\b(\d{4,8})\b/.exec(message.text)?.[1] : undefined;
  }
}

/** Chọn cách gửi theo `MAIL_DRIVER` (bản `mailpit` / `memory` đã bị chặn ở production, `config/env.ts`). */
export function createMailDriver(env: Env, fetcher: FetchLike = fetch): MailDriver {
  if (env.MAIL_DRIVER === 'memory') return new MemoryMailDriver();
  if (env.MAIL_DRIVER === 'mailpit')
    return new MailpitDriver(env.MAILPIT_URL ?? 'http://localhost:8025', env.MAIL_FROM, fetcher);
  return new ResendDriver(env.RESEND_API_KEY, env.MAIL_FROM, fetcher);
}

/** Thư mã OTP tiếng Việt, ngắn (CC-9): không có liên kết, không có ảnh theo dõi; mã không nằm trong tiêu đề. */
export function otpMessage(to: string, code: string, minutes: number): MailMessage {
  const lines = [
    `Mã đăng nhập Tomo của bạn là: ${code}`,
    `Mã có hiệu lực trong ${minutes} phút.`,
    'Nếu không phải bạn, hãy bỏ qua thư này.',
  ];
  return {
    to,
    subject: 'Mã đăng nhập Tomo',
    text: lines.join('\n'),
    html: `<p>${lines[0]!.replace(code, `<strong style="font-size:24px;letter-spacing:4px">${code}</strong>`)}</p><p>${lines[1]}</p><p>${lines[2]}</p>`,
  };
}
