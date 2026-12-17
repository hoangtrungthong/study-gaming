/** Loại mạng (CP-Q6): biết chắc là Wi-Fi thì tự tải gói; mạng khác hay không biết thì chờ bố mẹ bấm ở Góc phụ huynh. */
export type ConnectionKind = 'wifi' | 'other' | 'unknown';

/** Phần của `@capacitor/network` cần dùng: chỉ đọc loại mạng trên máy, không đọc SSID / BSSID / MAC, không gửi đi đâu. */
export interface NetworkPlugin {
  getStatus(): Promise<{ connected: boolean; connectionType: string }>;
}

/** `navigator.connection` (Network Information API): chỉ trình duyệt nhân Chromium trên điện thoại / ChromeOS có `type`. */
interface NavigatorConnection {
  connection?: { type?: string };
}

/**
 * Loại mạng hiện tại. Bản app đọc `@capacitor/network` (`connectionType === 'wifi'`); bản web đọc
 * `navigator.connection.type` khi trình duyệt có, không có thì `unknown`. Lỗi plugin cũng là `unknown`.
 */
export async function connectionKind(
  native: boolean,
  loadPlugin: () => Promise<NetworkPlugin>,
  nav: NavigatorConnection | undefined = globalThis.navigator as NavigatorConnection | undefined,
): Promise<ConnectionKind> {
  let type: string | undefined;
  if (native) {
    try {
      const status = await (await loadPlugin()).getStatus();
      type = status.connected ? status.connectionType : 'none';
    } catch {
      return 'unknown';
    }
  } else {
    type = nav?.connection?.type;
  }
  if (type === 'wifi') return 'wifi';
  return type === undefined || type === 'unknown' ? 'unknown' : 'other';
}
