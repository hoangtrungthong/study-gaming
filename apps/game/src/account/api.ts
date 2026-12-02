import { isNativeApp } from '../platform';
import { tokenStore } from './tokenStore';

/** Hết giờ chờ máy chủ (design §10.1). */
export const API_TIMEOUT_MS = 10_000;

/** Thân tối đa (ký tự JSON, chừa chỗ cho chữ nhiều byte) còn gửi bằng `keepalive` (giới hạn 64 KB của trình duyệt). */
export const KEEPALIVE_MAX_CHARS = 60_000;

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; kind: 'offline' }
  | { ok: false; kind: 'http'; status: number; code: string; body: Record<string, unknown> };

export interface ApiOptions {
  method?: 'GET' | 'POST' | 'DELETE';
  body?: unknown;
  /** Gửi được cả khi trang đang đóng / chuyển nền (thân ≤ 64 KB). */
  keepalive?: boolean;
}

/** Gốc API: web gọi `/api` cùng origin (cookie phiên); app gọi `${VITE_WEB_ORIGIN}/api` (Bearer, mvp-android §4). */
export function apiBase(native = isNativeApp(), webOrigin: string = import.meta.env.VITE_WEB_ORIGIN ?? ''): string {
  return native ? `${webOrigin.replace(/\/$/, '')}/api` : '/api';
}

const expiredListeners = new Set<() => void>();

/** Nghe máy chủ trả 401 (phiên hết hạn / bị thu hồi). Trả hàm bỏ nghe. */
export function onSessionExpired(listener: () => void): () => void {
  expiredListeners.add(listener);
  return () => expiredListeners.delete(listener);
}

/**
 * Gọi API. Lỗi mạng / hết giờ → `{ kind: 'offline' }` (không ném lỗi, không log). 401 báo `onSessionExpired`. Web gửi cookie
 * cùng origin; app gửi `Authorization: Bearer` từ `tokenStore` (không bao giờ ghi mã ra log).
 */
export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<ApiResult<T>> {
  const native = isNativeApp();
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (native) {
    const token = await tokenStore().get();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const json = options.body === undefined ? undefined : JSON.stringify(options.body);
  const controller = new AbortController();
  // Hết giờ tính cả lúc đọc thân: mạng yếu gửi đầu rồi treo thân thì vẫn dừng được (lượt đồng bộ không kẹt mãi)
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  let res: Response;
  let text: string;
  try {
    res = await fetch(`${apiBase(native)}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: json,
      credentials: native ? 'omit' : 'same-origin',
      // Trình duyệt từ chối yêu cầu keepalive có thân quá 64 KB: thân lớn thì gửi thường
      keepalive: options.keepalive === true && (json?.length ?? 0) <= KEEPALIVE_MAX_CHARS,
      signal: controller.signal,
    });
    text = await res.text();
  } catch {
    return { ok: false, kind: 'offline' };
  } finally {
    clearTimeout(timer);
  }
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // Không phải JSON (vd. trang lỗi của proxy)
  }
  if (res.ok) return { ok: true, status: res.status, data: body as T };
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  if (res.status === 401) for (const listener of expiredListeners) listener();
  const code = typeof record.code === 'string' ? record.code : `http_${res.status}`;
  return { ok: false, kind: 'http', status: res.status, code, body: record };
}
