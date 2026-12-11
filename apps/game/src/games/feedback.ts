import { onBeforeUnmount, reactive } from 'vue';
import { playSfx } from '../audio/sfx';

/** Phản hồi trên một ô đáp án: đúng (✓, nảy) hoặc sai (✗, lắc). */
export type Feedback = 'right' | 'wrong';

/**
 * Thời gian giữ màu và dấu ✓ / ✗ trên ô vừa chọn (audit 2026-12-10 việc 6): đủ lâu để trẻ nhỏ kịp thấy (trước đây 400–450 ms
 * gần như không nhìn ra), vẫn ngắn để chơi tiếp ngay.
 */
export const FEEDBACK_MS = 900;

/**
 * Trạng thái phản hồi đúng / sai theo mã ô, dùng chung cho các trò có ô đáp án (Ghép Đôi, Nghe Chọn, Lật Thẻ Nhớ, Xếp Câu,
 * Viết Lại Từ). Ô nhận `classOf(id)` (hiệu ứng nảy / lắc ở style.css) và vẽ `<FeedbackMark :kind="of(id)" />`. Không có
 * chữ báo lỗi: nhóm Mầm chưa biết đọc, lời nhắc đã được Tomo đọc. Kèm tiếng đúng / sai (`playSfx`, UI-10).
 */
export function useFeedback() {
  const marks = reactive<Record<string, Feedback>>({});
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  function hide(id: string): void {
    clearTimeout(timers.get(id));
    timers.delete(id);
    delete marks[id];
  }

  /** Hiện phản hồi trên ô `id` trong `ms`; gọi lại khi đang hiện thì tính lại từ đầu. */
  function show(id: string, kind: Feedback, ms = FEEDBACK_MS): void {
    hide(id);
    marks[id] = kind;
    playSfx(kind === 'right' ? 'correct' : 'wrong');
    timers.set(
      id,
      setTimeout(() => hide(id), ms),
    );
  }

  function clear(): void {
    for (const id of Object.keys(marks)) hide(id);
  }

  const of = (id: string): Feedback | null => marks[id] ?? null;

  /** Lớp hiệu ứng của ô: `fb-bounce` khi đúng, `fb-shake` khi sai. */
  function classOf(id: string): string | undefined {
    const kind = marks[id];
    if (!kind) return undefined;
    return kind === 'right' ? 'fb-bounce' : 'fb-shake';
  }

  onBeforeUnmount(clear);
  return { show, hide, clear, of, classOf };
}
