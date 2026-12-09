import { Injectable } from '@nestjs/common';

/** Đồng hồ của máy chủ; test thay bằng đồng hồ giả để kiểm hết hạn, giới hạn theo giờ / ngày. */
@Injectable()
export class Clock {
  now(): Date {
    return new Date();
  }
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
/** Giờ Việt Nam (UTC+7, không đổi giờ mùa hè). */
const VN_OFFSET = 7 * HOUR;

/** Đầu ngày hôm nay theo giờ Việt Nam (trần gửi OTP mỗi ngày, CC-8). */
export function startOfDayVN(now: Date): Date {
  return new Date(Math.floor((now.getTime() + VN_OFFSET) / DAY) * DAY - VN_OFFSET);
}
