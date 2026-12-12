/** Phím xoá của bàn phím QWERTY (không phải một chữ). */
export const BACKSPACE = 'backspace';

/**
 * Phím theo vị trí trên bàn phím thật (`KeyboardEvent.code`, P2-Q2): `KeyA`…`KeyZ` → 'a'…'z', `Backspace` → `BACKSPACE`,
 * phím khác → `null`. Đọc vị trí phím thay vì `key` nên bộ gõ Telex / tiếng Nhật đang bật không đổi chữ (Yêu cầu 2.4).
 */
export function keyFromCode(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  return code === 'Backspace' ? BACKSPACE : null;
}

/** Kiểu `<input>` để soạn chữ; ô chọn, ô trượt, nút… không giữ phím chữ. */
const TEXT_INPUTS = new Set([
  'text',
  'search',
  'email',
  'password',
  'tel',
  'url',
  'number',
  'date',
  'time',
  'datetime-local',
  'month',
  'week',
]);

/**
 * Ô người chơi đang soạn chữ thật hoặc ô chọn (`<select>` nhận chữ để nhảy tới lựa chọn): bàn phím QWERTY nhường phím.
 * Ô `readonly` của Mưa Chữ / Viết Lại Từ không tính.
 */
function isEditable(target: EventTarget | null | undefined): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLTextAreaElement) return !target.readOnly;
  return target instanceof HTMLInputElement && TEXT_INPUTS.has(target.type) && !target.readOnly;
}

/** Phím của một lần nhấn trên bàn phím thật; bỏ khi có Ctrl / Alt / Meta (phím tắt), giữ phím lặp, hoặc đang gõ vào ô khác (cả ô nằm trong shadow DOM). */
export function keyFromEvent(event: KeyboardEvent): string | null {
  if (
    event.ctrlKey ||
    event.altKey ||
    event.metaKey ||
    event.repeat ||
    isEditable(event.composedPath()[0] ?? event.target)
  )
    return null;
  return keyFromCode(event.code);
}
